import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import crypto from 'crypto'
import { getAbsolutePath } from './storage.js'
import {
  findExistingOssObjectKey,
  getOssReadStream,
  isOssConfigured,
} from './oss-upload.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function normalizeStaticPath(raw: string): string {
  return String(raw || '').trim().replace(/^\/+/, '')
}

/** 纯路径推导：不检查文件是否存在（删除/写目标路径等场景继续用这个） */
export function resolveMediaFilePath(relativePath: string): string {
  const normalized = String(relativePath || '').trim().replace(/^\/+/, '')
  if (!normalized) return ''
  if (path.isAbsolute(normalized)) return normalized
  if (normalized.startsWith('static/')) return getAbsolutePath(normalized)
  return getAbsolutePath(`static/${normalized}`)
}

/** OSS 回退下载的本地缓存目录（data/.oss-cache），按需拉取、按容量淘汰 */
const OSS_CACHE_ROOT = process.env.MEDIA_OSS_CACHE_DIR
  || path.join(path.resolve(__dirname, '../../../data'), '.oss-cache')
const OSS_CACHE_MAX_BYTES = Number(process.env.MEDIA_OSS_CACHE_MAX_BYTES || 8 * 1024 * 1024 * 1024)

const inFlight = new Map<string, Promise<string>>()
let cachePruning = false

function cachePathFor(objectKey: string): string {
  const ext = path.extname(objectKey).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin'
  const hash = crypto.createHash('sha1').update(objectKey).digest('hex').slice(0, 24)
  return path.join(OSS_CACHE_ROOT, `${hash}${ext}`)
}

/** 容量上限外的旧缓存按 mtime 清理，避免无限占盘 */
async function pruneOssCache(): Promise<void> {
  if (cachePruning) return
  cachePruning = true
  try {
    const entries = await fs.promises.readdir(OSS_CACHE_ROOT).catch(() => [] as string[])
    const stats: Array<{ p: string; size: number; mtime: number }> = []
    for (const name of entries) {
      const p = path.join(OSS_CACHE_ROOT, name)
      try {
        const st = await fs.promises.stat(p)
        if (st.isFile()) stats.push({ p, size: st.size, mtime: st.mtimeMs })
      } catch { /* ignore */ }
    }
    let total = stats.reduce((a, b) => a + b.size, 0)
    if (total <= OSS_CACHE_MAX_BYTES) return
    stats.sort((a, b) => a.mtime - b.mtime)
    for (const item of stats) {
      if (total <= OSS_CACHE_MAX_BYTES) break
      try {
        await fs.promises.unlink(item.p)
        total -= item.size
      } catch { /* ignore */ }
    }
  } finally {
    cachePruning = false
  }
}

async function downloadFromOss(objectKey: string): Promise<string> {
  const target = cachePathFor(objectKey)
  try {
    const st = await fs.promises.stat(target)
    if (st.size > 0) {
      const now = Date.now()
      fs.promises.utimes(target, now / 1000, now / 1000).catch(() => {})
      return target
    }
  } catch { /* 缓存未命中 */ }

  await fs.promises.mkdir(OSS_CACHE_ROOT, { recursive: true })
  const tmp = `${target}.${process.pid}.${Date.now()}.part`
  const stream = await getOssReadStream(objectKey)
  try {
    await new Promise<void>((resolve, reject) => {
      const out = fs.createWriteStream(tmp)
      stream.on('error', reject)
      out.on('error', reject)
      out.on('finish', () => resolve())
      stream.pipe(out)
    })
    const st = await fs.promises.stat(tmp)
    if (!st.size) throw new Error('OSS 回退下载为空文件')
    await fs.promises.rename(tmp, target)
  } catch (err) {
    fs.promises.unlink(tmp).catch(() => {})
    throw err
  }
  void pruneOssCache()
  return target
}

/**
 * 取可用于 ffmpeg / 上传的本地路径：
 * 本地存在直接用；否则按 OSS 映射拉取到本地缓存后返回；都不可用返回 ''。
 */
export async function ensureLocalMediaPath(relativePath: string): Promise<string> {
  const abs = resolveMediaFilePath(relativePath)
  if (!abs) return ''
  try {
    if (fs.existsSync(abs)) return abs
  } catch { /* ignore */ }

  const normalized = normalizeStaticPath(relativePath)
  if (!normalized || path.isAbsolute(normalized) || /^[a-z]+:\/\//i.test(normalized)) return ''
  // 与 resolveMediaFilePath 保持一致：允许传入 'videos/x.mp4' 这类省略 static/ 的写法
  const staticPath = normalized.startsWith('static/') ? normalized : `static/${normalized}`
  if (!isOssConfigured()) return ''

  const cached = inFlight.get(staticPath)
  if (cached) return cached

  const task = (async () => {
    const objectKey = await findExistingOssObjectKey(staticPath)
    if (!objectKey) return ''
    try {
      return await downloadFromOss(objectKey)
    } catch {
      return ''
    }
  })()
  inFlight.set(staticPath, task)
  try {
    return await task
  } finally {
    inFlight.delete(staticPath)
  }
}
