/**
 * 阿里云 OSS 上传 — 将本地 static/ 文件转为公网 URL，供橙盟等第三方视频接口拉取
 */
import fs from 'fs'
import path from 'path'
import OSS from 'ali-oss'
import { eq, inArray, or } from 'drizzle-orm'
import {
  CHENGMENT_REF_IMAGE_MAX_BYTES,
  CHENGMENT_REF_IMAGE_MAX_HEIGHT,
  CHENGMENT_REF_IMAGE_MAX_WIDTH,
  CHENGMENT_REF_IMAGE_QUALITY,
  CHENGMENT_REF_IMAGE_REUPLOAD_BYTES,
} from '../constants/chengmeng.js'
import { compressLocalImageFile, getAbsolutePath, isLocalImageFile } from './storage.js'
import { isImageStaticPath } from './thumbnail.js'
import { withHeavyMediaTask } from './heavy-media-queue.js'
import { logTaskProgress, logTaskWarn } from './task-logger.js'
import { now } from './response.js'
import { db, schema } from '../db/index.js'
import {
  ossKeyPrefix,
  projectAssetObjectKey,
  referenceUploadObjectKey,
  resolveProjectObjectKeyForStaticPath,
  subtitleRemovedObjectKey,
} from './oss-path.js'

let client: OSS | null = null

/** 签名 URL 有效期（秒），橙盟异步任务需足够长 */
const SIGNED_URL_EXPIRES_SEC = 7 * 24 * 3600

export function ossBucket(): string {
  const fromEnv = (process.env.OSS_BUCKET || '').trim()
  if (fromEnv) return fromEnv
  const endpoint = (process.env.OSS_ENDPOINT || process.env.OSS_PUBLIC_BASE_URL || '').trim()
  const match = endpoint.match(/^https?:\/\/([^.]+)\./i)
  return match?.[1] || 'llingjingmanju'
}

function ossRegion(): string {
  return (process.env.OSS_REGION || 'oss-cn-qingdao').trim()
}

export { ossKeyPrefix } from './oss-path.js'

export function isOssConfigured(): boolean {
  return !!(process.env.OSS_ACCESS_KEY_ID?.trim() && process.env.OSS_ACCESS_KEY_SECRET?.trim())
}

function getClient(): OSS {
  if (!client) {
    if (!isOssConfigured()) {
      throw new Error('OSS 未配置：请设置 OSS_ACCESS_KEY_ID 与 OSS_ACCESS_KEY_SECRET')
    }
    client = new OSS({
      region: ossRegion(),
      accessKeyId: process.env.OSS_ACCESS_KEY_ID!.trim(),
      accessKeySecret: process.env.OSS_ACCESS_KEY_SECRET!.trim(),
      bucket: ossBucket(),
      // 大视频 PUT 默认 60s 易超时，拖慢同机下载带宽
      timeout: 10 * 60 * 1000,
    })
  }
  return client
}

function mimeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  const map: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
  }
  return map[ext] || 'application/octet-stream'
}

function buildFallbackObjectKey(relativeStaticPath: string): string {
  const normalized = relativeStaticPath.replace(/^\/+/, '')
  const projectKey = resolveProjectObjectKeyForStaticPath(normalized)
  if (projectKey) return projectKey
  const prefix = ossKeyPrefix()
  const fallback = `unknown/asset/${normalized.replace(/^static\//, '')}`
  return prefix ? `${prefix}/${fallback}` : fallback
}

function upsertPathMapping(localPath: string, objectKey: string) {
  const normalized = localPath.replace(/^\/+/, '')
  const ts = now()
  db.insert(schema.ossStaticMappings)
    .values({ localPath: normalized, objectKey, updatedAt: ts })
    .onConflictDoUpdate({
      target: schema.ossStaticMappings.localPath,
      set: { objectKey, updatedAt: ts },
    })
    .run()
}

export function lookupLocalPathByOssObjectKey(objectKey: string): string | null {
  const key = String(objectKey || '').trim().replace(/^\/+/, '')
  if (!key) return null

  const tryLookup = (candidate: string): string | null => {
    const [row] = db.select({ localPath: schema.ossStaticMappings.localPath })
      .from(schema.ossStaticMappings)
      .where(eq(schema.ossStaticMappings.objectKey, candidate))
      .all()
    return row?.localPath ? String(row.localPath).replace(/^\/+/, '') : null
  }

  const direct = tryLookup(key)
  if (direct) return direct

  const prefix = ossKeyPrefix()
  if (!prefix) return null
  if (key.startsWith(`${prefix}/`)) {
    return tryLookup(key.slice(prefix.length + 1))
  }
  return tryLookup(`${prefix}/${key}`)
}

/** OSS/CDN 公网 URL 或 objectKey → static/ 逻辑路径（供服务端读本地/OSS） */
export function resolveStaticPathFromMediaUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim().replace(/^\/+/, '')
  if (!trimmed) return null
  if (trimmed.startsWith('static/')) return trimmed

  let pathname = trimmed
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      pathname = new URL(trimmed).pathname.replace(/^\/+/, '')
    } catch {
      return null
    }
  }

  const fromDb = lookupLocalPathByOssObjectKey(pathname)
  if (fromDb) return fromDb

  const refMatch = pathname.match(/(?:^|\/)reference\/([^/?#]+)$/i)
  if (refMatch?.[1]) return `static/uploads/${refMatch[1]}`

  const subMatch = pathname.match(/(?:^|\/)tool\/subtitle-removed\/([^/?#]+)$/i)
  if (subMatch?.[1]) return `static/videos/subtitle-removed/${subMatch[1]}`

  return null
}

export function lookupOssObjectKey(localPath: string): string | null {
  const normalized = String(localPath || '').trim().replace(/^\/+/, '')
  if (!normalized) return null

  const mapped = db.select()
    .from(schema.ossStaticMappings)
    .where(eq(schema.ossStaticMappings.localPath, normalized))
    .all()[0]
  if (mapped?.objectKey) return mapped.objectKey

  const [char] = db.select()
    .from(schema.characters)
    .where(or(
      eq(schema.characters.imageUrl, normalized),
      eq(schema.characters.localPath, normalized),
    ))
    .all()
  if (char?.ossObjectKey) return char.ossObjectKey

  const [scene] = db.select()
    .from(schema.scenes)
    .where(or(
      eq(schema.scenes.imageUrl, normalized),
      eq(schema.scenes.localPath, normalized),
    ))
    .all()
  if (scene?.ossObjectKey) return scene.ossObjectKey

  return null
}

/** 批量查 OSS 映射，供列表页避免逐条查库 */
export function lookupOssObjectKeysBatch(localPaths: string[]): Map<string, string> {
  const map = new Map<string, string>()
  const normalized = [...new Set(
    localPaths
      .map(p => String(p || '').trim().replace(/^\/+/, ''))
      .filter(Boolean),
  )]
  const chunkSize = 400
  for (let i = 0; i < normalized.length; i += chunkSize) {
    const part = normalized.slice(i, i + chunkSize)
    const rows = db.select({
      localPath: schema.ossStaticMappings.localPath,
      objectKey: schema.ossStaticMappings.objectKey,
    }).from(schema.ossStaticMappings)
      .where(inArray(schema.ossStaticMappings.localPath, part))
      .all()
    for (const row of rows) {
      if (row.objectKey) map.set(row.localPath, row.objectKey)
    }
  }
  return map
}

/** 按 static 逻辑路径列出可能存在的 OSS objectKey（线上无本地文件时依次尝试） */
export function resolveOssObjectKeyCandidates(localPath: string): string[] {
  const normalized = String(localPath || '').trim().replace(/^\/+/, '')
  if (!normalized.startsWith('static/')) return []

  const keys: string[] = []
  const seen = new Set<string>()
  const push = (key: string | null | undefined) => {
    const k = String(key || '').trim()
    if (!k || seen.has(k)) return
    seen.add(k)
    keys.push(k)
  }

  push(lookupOssObjectKey(normalized))

  const [vg] = db.select({ dramaId: schema.videoGenerations.dramaId })
    .from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.localPath, normalized))
    .all()
  if (vg?.dramaId) push(projectAssetObjectKey(vg.dramaId, normalized))

  const [ig] = db.select({ dramaId: schema.imageGenerations.dramaId })
    .from(schema.imageGenerations)
    .where(eq(schema.imageGenerations.localPath, normalized))
    .all()
  if (ig?.dramaId) push(projectAssetObjectKey(ig.dramaId, normalized))

  push(resolveProjectObjectKeyForStaticPath(normalized))

  if (normalized.startsWith('static/uploads/')) {
    push(referenceUploadObjectKey(normalized))
  }

  if (normalized.startsWith('static/videos/subtitle-removed/')) {
    push(subtitleRemovedObjectKey(normalized))
  }

  push(buildFallbackObjectKey(normalized))

  return keys
}

function applyPublicBase(signedUrl: string): string {
  const publicBase = (process.env.OSS_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '')
  if (!publicBase) return signedUrl
  try {
    const origin = new URL(signedUrl).origin
    return signedUrl.replace(origin, publicBase)
  } catch {
    return signedUrl
  }
}

function publicBaseOrigin(): string {
  const publicBase = (process.env.OSS_PUBLIC_BASE_URL || '').trim()
  if (!publicBase) return ''
  try {
    return new URL(publicBase).origin
  } catch {
    return ''
  }
}

/** 公网签名 URL → OSS objectKey（无限画布过期链可据此重签） */
export function extractOssObjectKeyFromUrl(raw: string): string | null {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return null
  try {
    const u = new URL(trimmed)
    const baseOrigin = publicBaseOrigin()
    const isOssHost = u.searchParams.has('OSSAccessKeyId')
      || u.searchParams.has('Signature')
      || /aliyuncs\.com$/i.test(u.hostname)
      || /oss-cn-/i.test(u.hostname)
      || /maihuamei\.com$/i.test(u.hostname)
      || (baseOrigin && u.origin === baseOrigin)
    if (!isOssHost) return null
    const key = u.pathname.replace(/^\/+/, '')
    return key || null
  } catch {
    return null
  }
}

/** 过期/将过期的 OSS 签名 URL 重新签发 */
export function resignOssPublicUrl(raw: string): string | null {
  if (!isOssConfigured()) return null
  const key = extractOssObjectKeyFromUrl(raw)
  if (!key) return null
  try {
    return signOssObjectKey(key)
  } catch {
    return null
  }
}

export function signOssObjectKey(objectKey: string): string {
  return applyPublicBase(getClient().signatureUrl(objectKey, {
    expires: SIGNED_URL_EXPIRES_SEC,
    method: 'GET',
  }))
}

/** 下载用签名 URL：强制浏览器另存为（带文件名） */
export function signOssObjectKeyForDownload(objectKey: string, filename: string): string {
  const safe = String(filename || 'download.bin').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 180)
  const ascii = safe.replace(/[^\x20-\x7E]+/g, '_') || 'download.bin'
  const disposition = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`
  return applyPublicBase(getClient().signatureUrl(objectKey, {
    expires: Math.min(SIGNED_URL_EXPIRES_SEC, 2 * 3600),
    method: 'GET',
    response: {
      'content-disposition': disposition,
    },
  }))
}

/** 探测 objectKey 是否存在（用于下载直链，避免签无效 URL） */
export async function headOssObjectKey(objectKey: string): Promise<boolean> {
  try {
    await getClient().head(objectKey)
    return true
  } catch {
    return false
  }
}

export async function findExistingOssObjectKey(staticPath: string): Promise<string | null> {
  if (!isOssConfigured()) return null
  // 优先信任 DB 映射（与播放器 resolve 一致），避免多次 HEAD 拖慢下载按钮
  const mapped = lookupOssObjectKey(staticPath)
  const mappedIsFallback = !!mapped && mapped.includes('unknown/asset/')
  if (mapped && !mappedIsFallback) return mapped

  // 兜底键（unknown/asset/...）不可直接信任，需要 HEAD 确认，因此不跳过
  for (const key of resolveOssObjectKeyCandidates(staticPath)) {
    if (mapped && key === mapped && !mappedIsFallback) continue
    if (await headOssObjectKey(key)) return key
  }
  return null
}

async function compressImageForOss(absPath: string) {
  return compressLocalImageFile(absPath, {
    maxWidth: CHENGMENT_REF_IMAGE_MAX_WIDTH,
    maxHeight: CHENGMENT_REF_IMAGE_MAX_HEIGHT,
    quality: CHENGMENT_REF_IMAGE_QUALITY,
    maxBytes: CHENGMENT_REF_IMAGE_MAX_BYTES,
  })
}

const HEAVY_OSS_BYTES = 8 * 1024 * 1024

function isHeavyOssUpload(absPath: string): boolean {
  if (/\.(mp4|webm|mov|mkv|m4v)$/i.test(absPath)) return true
  try {
    return fs.statSync(absPath).size >= HEAVY_OSS_BYTES
  } catch {
    return false
  }
}

/** 上传本地文件到指定 OSS objectKey（覆盖写入）；图片尽量压缩为 JPEG，失败则原样上传 */
export async function putLocalFileToOss(absPath: string, objectKey: string): Promise<void> {
  const run = async () => {
    let compressed: { buffer: Buffer; contentType: string } | null = null
    try {
      compressed = await compressImageForOss(absPath)
    } catch (err: any) {
      logTaskWarn('OSS', 'compress-failed-fallback-raw', {
        objectKey,
        path: absPath,
        error: err?.message || String(err),
      })
    }
    if (compressed) {
      const originalBytes = fs.statSync(absPath).size
      await getClient().put(objectKey, compressed.buffer, {
        headers: {
          'Content-Type': compressed.contentType,
        },
      })
      logTaskProgress('OSS', 'uploaded-compressed-image', {
        objectKey,
        originalBytes,
        compressedBytes: compressed.buffer.length,
      })
      return
    }

    await getClient().put(objectKey, absPath, {
      headers: {
        'Content-Type': mimeFromPath(absPath),
      },
    })
  }

  if (!isHeavyOssUpload(absPath)) {
    await run()
    return
  }

  await withHeavyMediaTask('oss_upload', objectKey, run, {
    path: absPath,
    bytes: (() => {
      try { return fs.statSync(absPath).size } catch { return null }
    })(),
  })
}

async function ensureCompressedOssImage(staticPath: string, objectKey: string): Promise<void> {
  const absPath = getAbsolutePath(staticPath)
  if (!fs.existsSync(absPath) || !isLocalImageFile(absPath)) return
  const originalBytes = fs.statSync(absPath).size
  if (originalBytes <= CHENGMENT_REF_IMAGE_REUPLOAD_BYTES) return
  await putLocalFileToOss(absPath, objectKey)
}

/**
 * 兜底：按 static 路径上传 OSS（镜头帧等非角色/场景资源）
 * 角色/场景图应在生成/上传时已同步，此处仅处理未映射资源
 */
export async function uploadStaticToOss(relativeStaticPath: string, dramaId?: number | null): Promise<string> {
  const normalized = relativeStaticPath.replace(/^\/+/, '')
  if (!normalized.startsWith('static/')) {
    throw new Error(`仅支持 static/ 路径上传 OSS: ${relativeStaticPath}`)
  }

  const existingKey = lookupOssObjectKey(normalized)
  if (existingKey) {
    return signOssObjectKey(existingKey)
  }

  const absPath = getAbsolutePath(normalized)
  if (!fs.existsSync(absPath)) {
    throw new Error(`本地文件不存在: ${normalized}`)
  }

  const objectKey = (Number.isFinite(Number(dramaId)) && Number(dramaId) > 0
    ? projectAssetObjectKey(Number(dramaId), normalized)
    : null)
    ?? resolveProjectObjectKeyForStaticPath(normalized)
    ?? buildFallbackObjectKey(normalized)
  await putLocalFileToOss(absPath, objectKey)
  upsertPathMapping(normalized, objectKey)
  logTaskProgress('OSS', 'uploaded-fallback', { path: normalized, objectKey, dramaId: dramaId ?? null })
  return signOssObjectKey(objectKey)
}

/** 解析媒体 URL：已是 http(s) 则原样返回；本地 static/ 优先读 OSS 映射签名 */
export async function resolveMediaUrlForExternalApi(
  value: string | null | undefined,
  dramaId?: number | null,
): Promise<string | null> {
  const raw = String(value || '').trim()
  if (!raw) return null
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw

  let staticPath: string | null = null
  if (raw.startsWith('/static/')) staticPath = raw.slice(1)
  else if (raw.startsWith('static/')) staticPath = raw

  if (staticPath && isOssConfigured()) {
    try {
      const mappedKey = lookupOssObjectKey(staticPath)
      if (mappedKey) {
        const dramaIdNum = Number(dramaId)
        if (mappedKey.startsWith('unknown/') && Number.isFinite(dramaIdNum) && dramaIdNum > 0) {
          const absPath = getAbsolutePath(staticPath)
          if (fs.existsSync(absPath)) {
            const objectKey = projectAssetObjectKey(dramaIdNum, staticPath)
            await putLocalFileToOss(absPath, objectKey)
            upsertPathMapping(staticPath, objectKey)
            logTaskProgress('OSS', 'remapped-unknown-key', { path: staticPath, objectKey, dramaId: dramaIdNum })
            return signOssObjectKey(objectKey)
          }
        }
        if (isImageStaticPath(staticPath)) {
          await ensureCompressedOssImage(staticPath, mappedKey)
        }
        return signOssObjectKey(mappedKey)
      }
      return await uploadStaticToOss(staticPath, dramaId)
    } catch (err: any) {
      logTaskWarn('OSS', 'upload-failed', { path: staticPath, error: err?.message || String(err) })
      throw err
    }
  }

  return null
}

export async function getOssReadStream(objectKey: string) {
  const result = await getClient().getStream(objectKey)
  return result.stream
}
