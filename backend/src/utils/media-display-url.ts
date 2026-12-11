/**
 * 页面展示用媒体 URL — 默认 OSS；LOCAL_MEDIA_PREFER_DAYS>0 时近 N 天本地优先
 */
import fs from 'fs'
import {
  isOssConfigured,
  lookupOssObjectKey,
  lookupOssObjectKeysBatch,
  resignOssPublicUrl,
  signOssObjectKey,
} from './oss-upload.js'
import { getAbsolutePath } from './storage.js'
import { isTrustedUserFacingMediaUrl } from './user-facing-media-url.js'

/** 本地热数据保留天数（0 = 始终 OSS，适合线上部署） */
const LOCAL_MEDIA_PREFER_DAYS = Number(process.env.LOCAL_MEDIA_PREFER_DAYS ?? 0)
const LOCAL_MEDIA_PREFER_MS = LOCAL_MEDIA_PREFER_DAYS * 24 * 3600 * 1000

function normalizeStaticPath(raw: string): string {
  return String(raw || '').trim().replace(/^\/+/, '')
}

/** 本地文件存在且在热数据窗口内 → 预览/播放走本地，避免 OSS 流量 */
export function shouldPreferLocalStaticPath(staticPath: string): boolean {
  if (LOCAL_MEDIA_PREFER_DAYS <= 0) return false
  const normalized = normalizeStaticPath(staticPath)
  if (!normalized.startsWith('static/')) return false
  try {
    const absPath = getAbsolutePath(normalized)
    if (!fs.existsSync(absPath)) return false
    const stat = fs.statSync(absPath)
    const mtime = stat.mtimeMs || stat.mtime.getTime()
    return Date.now() - mtime <= LOCAL_MEDIA_PREFER_MS
  } catch {
    return false
  }
}

type ResolveDisplayOpts = {
  /** 预加载的 localPath → objectKey；命中则跳过逐条查库 */
  ossKeyByPath?: Map<string, string>
  /** 列表场景：有 OSS 映射时不再 fs.existsSync，加快翻页 */
  skipLocalStat?: boolean
}

/** 解析单条 static/ 或 https 为页面可展示的 URL */
export function resolveDisplayMediaUrl(
  raw: string | null | undefined,
  opts?: ResolveDisplayOpts,
): string | null {
  const path = normalizeStaticPath(String(raw || ''))
  if (!path) return null
  if (path.startsWith('http://') || path.startsWith('https://')) {
    const resigned = resignOssPublicUrl(path)
    if (resigned) return resigned
    // 禁止把上游临时链（linglulink 等）原样回给浏览器
    return isTrustedUserFacingMediaUrl(path) ? path : null
  }

  if (path.startsWith('static/')) {
    if (shouldPreferLocalStaticPath(path)) {
      return `/${path}`
    }

    const mapped = opts?.ossKeyByPath?.get(path) || lookupOssObjectKey(path)
    if (isOssConfigured() && mapped) {
      const isUnknownFallback = mapped.includes('unknown/asset/')
      if (!isUnknownFallback) {
        return signOssObjectKey(mapped)
      }
      if (!opts?.skipLocalStat) {
        let localExists = false
        try {
          localExists = fs.existsSync(getAbsolutePath(path))
        } catch {
          localExists = false
        }
        if (!localExists) return signOssObjectKey(mapped)
      } else {
        return signOssObjectKey(mapped)
      }
    }

    if (opts?.skipLocalStat && isOssConfigured() && !mapped) {
      return null
    }

    let localExists = false
    try {
      localExists = fs.existsSync(getAbsolutePath(path))
    } catch {
      localExists = false
    }

    if (isOssConfigured()) {
      // 本地有文件 → 同源 static，避免对未上传 OSS 的路径签发无效 URL
      if (localExists) {
        return `/${path}`
      }
      // 无 OSS 映射且本地也不存在（常见于早期未生成的 thumbs）→ 不返回假路径
      return null
    }
    if (localExists) {
      return `/${path}`
    }
    return null
  }

  return `/${path}`
}

export function resolveDisplayMediaUrls(
  paths: string[],
  opts?: { skipLocalStat?: boolean },
): Record<string, string> {
  const normalized: string[] = []
  const seen = new Set<string>()
  for (const raw of paths) {
    const path = normalizeStaticPath(String(raw || ''))
    if (!path || seen.has(path)) continue
    seen.add(path)
    normalized.push(path)
  }
  const ossKeyByPath = lookupOssObjectKeysBatch(normalized)
  const result: Record<string, string> = {}
  for (const path of normalized) {
    const url = resolveDisplayMediaUrl(path, {
      ossKeyByPath,
      skipLocalStat: opts?.skipLocalStat,
    })
    if (url) result[path] = url
  }
  return result
}
