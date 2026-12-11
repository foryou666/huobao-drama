/** S通道8 · 橙星梦工厂（mgc.funshion.com / ai.fun.tv）Bearer Token 网页通道 */

export const FUNSHION_SITE_URL = 'https://mgc.funshion.com'
export const FUNSHION_ALT_SITE_URL = 'https://ai.fun.tv'

export const FUNSHION_VIDEO_MODELS = {
  SEEDANCE_2_0_FAST: 'funshion-video-seedance-2.0-fast',
  SEEDANCE_2_0: 'funshion-video-seedance-2.0',
  SEEDANCE_2_5: 'funshion-video-seedance-2.5',
  SEEDANCE_2_5_PUHUI: 'funshion-video-seedance-2.5-puhui',
} as const

export const FUNSHION_DEFAULT_VIDEO_MODEL = FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST

/** 原 S 2.5 仅保留历史成片与对账，新提交不再可选 */
export const FUNSHION_ENABLED_VIDEO_MODELS = [
  FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST,
  FUNSHION_VIDEO_MODELS.SEEDANCE_2_0,
  FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI,
] as const

/** 上游模型 value（与网页 VideoOptionsForm 一致） */
export const FUNSHION_UPSTREAM_MODELS: Record<string, string> = {
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST]: 'doubao-2.0-fast',
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_0]: 'doubao-2.0',
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_5]: 'doubao-2.5',
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI]: 'doubao-2.5-puhui',
}

export const FUNSHION_TAB_APP_CODE = 'n-image2video' as const
export const FUNSHION_TEXT2VIDEO_TAB = 'text2video' as const
export const FUNSHION_IMAGE2VIDEO_TAB = '2-image2video' as const

export function resolveFunshionTabAppCode(refCount: number): string {
  if (refCount <= 0) return FUNSHION_TEXT2VIDEO_TAB
  if (refCount === 1) return FUNSHION_IMAGE2VIDEO_TAB
  return FUNSHION_TAB_APP_CODE
}

export const FUNSHION_DURATION_BOUNDS = {
  min: 4,
  max: 15,
  defaultSec: 5,
} as const

/** Seedance 2.5：最长 30 秒 */
export const FUNSHION_DURATION_BOUNDS_2_5 = {
  min: 4,
  max: 30,
  defaultSec: 5,
} as const

export const FUNSHION_ASPECT_RATIOS = ['16:9', '9:16', '1:1'] as const
export const FUNSHION_DEFAULT_ASPECT_RATIO = '9:16'
/**
 * 上游清晰度。
 * Seedance 2.0 Fast / 2.5 最高 720p；满血 2.0 可到 1080p。
 * S 2.5 Plus（上游普惠）只开放更便宜的 480p。
 */
export const FUNSHION_RESOLUTIONS = ['480p', '720p', '1080p'] as const
export const FUNSHION_FAST_RESOLUTIONS = ['480p', '720p'] as const
export const FUNSHION_PUHUI_RESOLUTIONS = ['480p'] as const
export const FUNSHION_DEFAULT_CLARITY = '480p'

/** 后处理超分（video-enhance）：默认 1080p；上游可选 1080p/2k/4k */
export const FUNSHION_ENHANCE_CLARITY = '1080p' as const
export const FUNSHION_ENHANCE_INSTANCE_TYPE = 'funshion_2k' as const
/** 上游 1080p 更省；本站按次扣费默认值（沿用原 2K 档计价键，管理端可改） */
export const FUNSHION_ENHANCE_2K_CREDIT_COST = 40

/** 后处理去字幕（video-subtitle-erase）：上游 24h 内免费 */
export const FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE = 'funshion_subtitle_erase' as const
export const FUNSHION_SUBTITLE_ERASE_FREE_WINDOW_MS = 24 * 60 * 60 * 1000
export const FUNSHION_SUBTITLE_ERASE_TIP = '24小时内可免费使用，请尽快擦除'
export const FUNSHION_REF_LIMITS = {
  images: 9,
  audios: 3,
  videos: 3,
} as const

/** Seedance 2.5 参考上限（与通道4 / 通道10 2.5 对齐） */
export const FUNSHION_SEEDANCE_2_5_REF_LIMITS = {
  images: 30,
  audios: 10,
  videos: 10,
  max_total: 50,
} as const

export function isFunshionSeedance25(model?: string | null): boolean {
  const id = String(model || '').trim()
  return id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5
    || id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI
}

export function funshionDurationBounds(model?: string | null) {
  return isFunshionSeedance25(model) ? FUNSHION_DURATION_BOUNDS_2_5 : FUNSHION_DURATION_BOUNDS
}

export function funshionRefLimits(model?: string | null) {
  return isFunshionSeedance25(model) ? FUNSHION_SEEDANCE_2_5_REF_LIMITS : FUNSHION_REF_LIMITS
}

export const FUNSHION_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND = 60
export const FUNSHION_SEEDANCE_2_0_CREDITS_PER_SECOND = 80
/** 480p 参考单价；720p 按官方档位倍率上浮 */
export const FUNSHION_SEEDANCE_2_5_CREDITS_PER_SECOND = 90
/**
 * S 2.5 Plus 只卖 480p。上游 8 梦想值/秒，按原 S 2.5（10 梦想值 → 90 积分）同比例折成 72 积分/秒。
 */
export const FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND = 72

/**
 * 相对 480p 的分辨率倍率（对齐通道9 5s 官方价比：Fast 49/23、2.0 61/28、2.5 92/43；
 * 满血 1080p 按 720p × 2，与通道10 一致）。无独立单价时作为回退。
 */
export const FUNSHION_RESOLUTION_MULTIPLIER: Record<string, Record<string, number>> = {
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST]: { '480p': 1, '720p': 49 / 23 },
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_0]: { '480p': 1, '720p': 61 / 28, '1080p': (61 / 28) * 2 },
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_5]: { '480p': 1, '720p': 92 / 43 },
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI]: { '480p': 1 },
}

/** 通道8 默认积分/秒（管理端可改）；720p/1080p 已按倍率取整 */
export const FUNSHION_DEFAULT_RESOLUTION_RATES: Record<string, Record<string, number>> = {
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST]: { '480p': 60, '720p': 128 },
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_0]: { '480p': 80, '720p': 174, '1080p': 349 },
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_5]: { '480p': 90, '720p': 193 },
  [FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI]: { '480p': FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND },
}

const FUNSHION_KNOWN_VIDEO_MODELS = [
  ...FUNSHION_ENABLED_VIDEO_MODELS,
  FUNSHION_VIDEO_MODELS.SEEDANCE_2_5,
] as const

export function isFunshionVideoModel(model?: string | null): boolean {
  return (FUNSHION_KNOWN_VIDEO_MODELS as readonly string[]).includes(String(model || '').trim())
}

export function isFunshionEnabledVideoModel(model?: string | null): boolean {
  return (FUNSHION_ENABLED_VIDEO_MODELS as readonly string[]).includes(String(model || '').trim())
}

export function resolveFunshionUpstreamModel(model?: string | null): string {
  const id = String(model || FUNSHION_DEFAULT_VIDEO_MODEL).trim()
  return FUNSHION_UPSTREAM_MODELS[id] || FUNSHION_UPSTREAM_MODELS[FUNSHION_DEFAULT_VIDEO_MODEL]
}

export function resolveFunshionVideoCreditAction(model?: string | null): string {
  const id = String(model || '').trim()
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI) return 'video.generate.funshion.seedance2_5_puhui'
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5) return 'video.generate.funshion.seedance2_5'
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_0) return 'video.generate.funshion.seedance2'
  return 'video.generate.funshion.seedance2_fast'
}

export function resolveFunshionCreditCostDefault(model?: string | null): number {
  const id = String(model || '').trim()
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI) return FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5) return FUNSHION_SEEDANCE_2_5_CREDITS_PER_SECOND
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_0) return FUNSHION_SEEDANCE_2_0_CREDITS_PER_SECOND
  return FUNSHION_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND
}

export function funshionResolutionMultiplier(model?: string | null, resolution?: string | null): number {
  const id = String(model || FUNSHION_DEFAULT_VIDEO_MODEL).trim()
  const res = normalizeFunshionClarity(resolution, FUNSHION_DEFAULT_CLARITY, id)
  const table = FUNSHION_RESOLUTION_MULTIPLIER[id]
    || FUNSHION_RESOLUTION_MULTIPLIER[FUNSHION_DEFAULT_VIDEO_MODEL]!
  return table[res] || table['480p'] || 1
}

export function resolveFunshionCreditsPerSecond(
  model?: string | null,
  resolution?: string | null,
  base480?: number | null,
  rates?: Record<string, Record<string, number>> | null,
): number {
  const id = String(model || FUNSHION_DEFAULT_VIDEO_MODEL).trim()
  const res = normalizeFunshionClarity(resolution, FUNSHION_DEFAULT_CLARITY, id)
  const stored = Number(rates?.[id]?.[res])
  if (Number.isFinite(stored) && stored > 0) return Math.max(1, Math.round(stored))
  const listed = Number(FUNSHION_DEFAULT_RESOLUTION_RATES[id]?.[res])
  if (Number.isFinite(listed) && listed > 0) return Math.max(1, Math.round(listed))
  const fallback = resolveFunshionCreditCostDefault(model)
  const unit = Number(base480)
  const base = Number.isFinite(unit) && unit > 0 ? unit : fallback
  return Math.max(1, Math.round(base * funshionResolutionMultiplier(model, resolution)))
}

export function resolveFunshionUserCreditCost(
  model?: string | null,
  duration?: number | null,
  resolution?: string | null,
  base480?: number | null,
  rates?: Record<string, Record<string, number>> | null,
): number {
  const sec = normalizeFunshionDuration(duration, model)
  return Math.max(1, resolveFunshionCreditsPerSecond(model, resolution, base480, rates) * sec)
}

export function buildFunshionCreditCostMatrix(
  model?: string | null,
  base480?: number | null,
  rates?: Record<string, Record<string, number>> | null,
): Record<string, Record<number, number>> {
  const resolutions = funshionResolutionsForModel(model)
  const bounds = funshionDurationBounds(model)
  const matrix: Record<string, Record<number, number>> = {}
  for (const res of resolutions) {
    const byDuration: Record<number, number> = {}
    for (let sec = bounds.min; sec <= bounds.max; sec++) {
      byDuration[sec] = resolveFunshionUserCreditCost(model, sec, res, base480, rates)
    }
    matrix[res] = byDuration
  }
  return matrix
}

export function funshionVideoModelLabel(model?: string | null): string {
  const id = String(model || '').trim()
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI) return 'S 2.5 Plus'
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5) return 'S 2.5'
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_0) return 'S 2.0'
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST) return 'S 2.0 Fast'
  return id || 'S 2.0 Fast'
}

export function normalizeFunshionDuration(duration?: number | null, model?: string | null): number {
  const bounds = funshionDurationBounds(model)
  const n = Math.round(Number(duration ?? bounds.defaultSec))
  if (!Number.isFinite(n)) return bounds.defaultSec
  return Math.min(bounds.max, Math.max(bounds.min, n))
}

export function normalizeFunshionAspectRatio(
  ratio?: string | null,
  fallback = FUNSHION_DEFAULT_ASPECT_RATIO,
): string {
  const r = String(ratio || '').trim()
  if ((FUNSHION_ASPECT_RATIOS as readonly string[]).includes(r)) return r
  return fallback
}

export function normalizeFunshionClarity(
  resolution?: string | null,
  fallback = FUNSHION_DEFAULT_CLARITY,
  model?: string | null,
): string {
  const raw = String(resolution || '').trim().toLowerCase()
  let clarity = fallback
  if ((FUNSHION_RESOLUTIONS as readonly string[]).includes(raw as any)) clarity = raw
  else if (raw === '1080' || raw === '1920x1080') clarity = '1080p'
  else if (raw === '720' || raw === '1280x720') clarity = '720p'
  else if (raw === '480' || raw === '854x480' || raw === '640x480') clarity = '480p'

  const id = String(model || '').trim()
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI) return '480p'
  const limited = id !== FUNSHION_VIDEO_MODELS.SEEDANCE_2_0
  if (limited && !(FUNSHION_FAST_RESOLUTIONS as readonly string[]).includes(clarity as any)) {
    return FUNSHION_DEFAULT_CLARITY
  }
  return clarity
}

export function funshionResolutionsForModel(model?: string | null): string[] {
  const id = String(model || '').trim()
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI) return [...FUNSHION_PUHUI_RESOLUTIONS]
  if (id === FUNSHION_VIDEO_MODELS.SEEDANCE_2_0) return [...FUNSHION_RESOLUTIONS]
  return [...FUNSHION_FAST_RESOLUTIONS]
}

export function resolveFunshionApiBaseUrl(baseUrl?: string | null): string {
  const raw = String(baseUrl || '').trim().replace(/\/+$/, '')
  return raw || FUNSHION_SITE_URL
}

export function normalizeFunshionAuthHeader(raw?: string | null): string {
  let value = String(raw || '').trim()
  if (!value) return ''
  // 网页把 localStorage.token 原样写入 Authorization；允许用户只粘贴纯 token
  if (!/^bearer\s+/i.test(value) && !/\s/.test(value) && value.length > 20) {
    // 保持纯 token 也可；部分环境响应头自带 Bearer
    return value
  }
  return value
}
