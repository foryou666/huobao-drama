/** 用户通道可见范围：public=仅「生成视频(新)」；full=站内完整通道导航 */

export type AccessTier = 'public' | 'full'

export function normalizeAccessTier(raw: unknown): AccessTier {
  const v = String(raw || '').trim().toLowerCase()
  return v === 'public' ? 'public' : 'full'
}

export function isPublicAccessTier(raw: unknown): boolean {
  return normalizeAccessTier(raw) === 'public'
}

/** 公开用户仅允许「生成视频(新)」+ 限时特价页面路径 */
export const PUBLIC_VIDEO_PATHS = new Set([
  '/videos/studio',
  '/videos/happywan',
])

export function isPublicVideoPathAllowed(path: string): boolean {
  const p = String(path || '').split('?')[0]
  return PUBLIC_VIDEO_PATHS.has(p)
}
