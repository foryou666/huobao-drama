/**
 * 用户可见媒体 URL 白名单：只允许本站 static、OSS/CDN。
 * 上游临时链（如 media.linglulink.com）不得下发给浏览器。
 */

function publicBaseOrigins(): string[] {
  const candidates = [
    (process.env.OSS_PUBLIC_BASE_URL || '').trim(),
    String(process.env.PUBLIC_BASE_URL || process.env.APP_PUBLIC_URL || 'https://ai.weikuaiche.cn').trim(),
  ]
  const out: string[] = []
  for (const raw of candidates) {
    if (!raw) continue
    try {
      const origin = new URL(raw).origin
      if (origin && !out.includes(origin)) out.push(origin)
    } catch {
      /* ignore */
    }
  }
  return out
}

function isTrustedMediaHostname(hostname: string): boolean {
  const host = String(hostname || '').trim().toLowerCase()
  if (!host) return false
  if (/aliyuncs\.com$/i.test(host)) return true
  if (/oss-cn-/i.test(host)) return true
  if (/maihuamei\.com$/i.test(host)) return true
  for (const origin of publicBaseOrigins()) {
    try {
      if (new URL(origin).hostname.toLowerCase() === host) return true
    } catch {
      /* ignore */
    }
  }
  return false
}

/** 是否为可对用户暴露的 http(s) 媒体地址 */
export function isTrustedUserFacingMediaUrl(raw?: string | null): boolean {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return false
  if (!/^https?:\/\//i.test(trimmed)) return false
  try {
    const u = new URL(trimmed)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    if (u.searchParams.has('OSSAccessKeyId')) return true
    if (u.searchParams.has('Signature') && /aliyuncs\.com$/i.test(u.hostname)) return true
    return isTrustedMediaHostname(u.hostname)
  } catch {
    return false
  }
}

/**
 * 清洗用户侧媒体字段：
 * - static/ 相对路径保留
 * - 可信 OSS/CDN https 保留
 * - 上游临时链 → null
 */
export function sanitizeUserFacingMediaUrl(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return null
  if (/^(data:|asset:)/i.test(trimmed)) return null
  if (/^https?:\/\//i.test(trimmed)) {
    return isTrustedUserFacingMediaUrl(trimmed) ? trimmed : null
  }
  const path = trimmed.replace(/^\/+/, '')
  if (path.startsWith('static/')) return path
  if (trimmed.startsWith('/static/')) return trimmed.slice(1)
  return null
}

/** 仅保留 static/ 本地成品路径 */
export function sanitizeUserFacingLocalPath(raw?: string | null): string | null {
  const local = String(raw || '').trim().replace(/^\/+/, '')
  return local.startsWith('static/') ? local : null
}

/** 生成记录对外字段：去掉上游 video_url / 非法 local_path */
export function sanitizeVideoGenerationMediaFields<T extends {
  videoUrl?: string | null
  localPath?: string | null
}>(row: T): T {
  return {
    ...row,
    videoUrl: sanitizeUserFacingMediaUrl(row.videoUrl),
    localPath: sanitizeUserFacingLocalPath(row.localPath),
  }
}

/**
 * 上游已成功、本站成片还没落地时，页面仍显示生成中。
 * 上游临时链不会下发给浏览器，若这时就报已完成，列表只会剩一块空白。
 * 只改接口展示，不写数据库。补拉窗口约 8 分钟（15s + 60s + 180s 再加下载）。
 */
const CLIENT_MEDIA_PENDING_MS = 8 * 60 * 1000

export function clientFacingVideoStatus(row: {
  status?: string | null
  localPath?: string | null
  videoUrl?: string | null
  completedAt?: string | null
  updatedAt?: string | null
}): string {
  const status = String(row.status || '')
  if (status !== 'completed') return status
  if (sanitizeUserFacingLocalPath(row.localPath) || sanitizeUserFacingMediaUrl(row.videoUrl)) {
    return 'completed'
  }
  const stamp = Date.parse(String(row.completedAt || row.updatedAt || ''))
  if (Number.isFinite(stamp) && Date.now() - stamp < CLIENT_MEDIA_PENDING_MS) return 'processing'
  return 'completed'
}
