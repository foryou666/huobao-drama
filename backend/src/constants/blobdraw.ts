/**
 * 通道11 · BlobDraw（www.iblob.cc）
 * 文档: https://www.iblob.cc/#/api-docs
 * Header: X-API-Key
 */

export const BLOBDRAW_DEFAULT_BASE_URL = 'https://www.iblob.cc/api/v1'
export const BLOBDRAW_MODELS_PATH = '/models'
export const BLOBDRAW_GENERATIONS_PATH = '/generations'
export const BLOBDRAW_TASKS_PATH = '/generation-tasks'
export const BLOBDRAW_ASSETS_PATH = '/assets'

export const BLOBDRAW_VIDEO_MODELS = {
  /** 当前启用 */
  DD_2_5_3010: 'DD-2.5-3010',
  MINIMAX_H3: 'MiniMax-H3',
  WAN_3_0_VIDEO: 'wan3.0-video',
  /** 特价通道2 先接入这一档，不进通道11 货架 */
  SD25_BB_A: 'Seedance2.5-BB渠道A',
  /** 以下仅历史任务对账 */
  MM_2_5_900: 'mm-2.5-900',
  MM_2_5_301010: 'mm-2.5-301010',
  HSS_SD_2_0_933: 'hss-seedance-2.0-933',
  HSS_SD_2_5_301010: 'hss-seedance-2.5-301010',
  PP_2_5_900: 'PP-2.5-900',
  MJ_2_5_900: 'mj-2.5-900',
  WW_2_5_301010: 'ww-2.5-301010',
  MW_SD_2_5_3010: 'mw-sd-2.5-3010',
  SD_2_5_10: 'mx-sd-2.5-101010',
  SD_2_5_30: 'mx-sd-2.5-301010',
} as const

export type BlobdrawVideoModel =
  (typeof BLOBDRAW_VIDEO_MODELS)[keyof typeof BLOBDRAW_VIDEO_MODELS]

export const BLOBDRAW_DEFAULT_VIDEO_MODEL = BLOBDRAW_VIDEO_MODELS.DD_2_5_3010

export const BLOBDRAW_ENABLED_VIDEO_MODELS: readonly BlobdrawVideoModel[] = [
  BLOBDRAW_VIDEO_MODELS.DD_2_5_3010,
  BLOBDRAW_VIDEO_MODELS.MINIMAX_H3,
]

/** 上游 GET /models 返回的平台数字 ID */
export const BLOBDRAW_UPSTREAM_MODEL_IDS: Record<BlobdrawVideoModel, number> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: 289,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: 73,
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: 266,
  /** 上游已下架；保留历史对账，新提交勿再用 */
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: 71,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 41,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 40,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: 0,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: 0,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: 25,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: 36,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: 34,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 1,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: 7,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: 8,
}

/**
 * 上游积分成本（盈亏估算用）。
 * MiniMax-H3 为按秒 20 积分，表内写「每秒」单价；其它为按条。
 */
export const BLOBDRAW_UPSTREAM_CREDIT_COST: Record<BlobdrawVideoModel, number> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: 450,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: 20,
  /** Seedance2.5-BB渠道A：按条 690 积分 */
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: 690,
  /** wan3.0-video 刊例：720p 280 / 480p 210（按条）；本站固定走 480p */
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: 210,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 58,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 63,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: 0,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: 0,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: 60,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: 58,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: 55,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 25,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: 38,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: 55,
}

/** 上游按秒计费的型号（盈亏 = 单价 × 时长） */
export const BLOBDRAW_UPSTREAM_PER_SECOND_MODELS: ReadonlySet<BlobdrawVideoModel> = new Set([
  BLOBDRAW_VIDEO_MODELS.MINIMAX_H3,
])

export type BlobdrawDurationSpec = {
  min: number
  max: number
  defaultSec: number
  options: readonly number[]
}

export const BLOBDRAW_DURATION_BOUNDS: BlobdrawDurationSpec = {
  min: 4,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 27 }, (_, i) => 4 + i),
}

const MM900_DURATION: BlobdrawDurationSpec = { min: 15, max: 30, defaultSec: 15, options: [15, 30] }
const MM30_DURATION: BlobdrawDurationSpec = BLOBDRAW_DURATION_BOUNDS
const PP_DURATION: BlobdrawDurationSpec = { min: 5, max: 30, defaultSec: 5, options: [5, 10, 15, 30] }
const MJ_DURATION: BlobdrawDurationSpec = { min: 15, max: 30, defaultSec: 15, options: [15, 30] }
const WW_DURATION: BlobdrawDurationSpec = { min: 30, max: 30, defaultSec: 30, options: [30] }
const MINIMAX_H3_DURATION: BlobdrawDurationSpec = {
  min: 4,
  max: 15,
  defaultSec: 5,
  options: Array.from({ length: 12 }, (_, i) => 4 + i),
}
const BB_A_DURATION: BlobdrawDurationSpec = {
  min: 5,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 26 }, (_, i) => 5 + i),
}
const WAN_3_0_DURATION: BlobdrawDurationSpec = {
  min: 2,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 29 }, (_, i) => 2 + i),
}

export const BLOBDRAW_DURATION_BY_MODEL: Record<BlobdrawVideoModel, BlobdrawDurationSpec> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: BLOBDRAW_DURATION_BOUNDS,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: MINIMAX_H3_DURATION,
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: BB_A_DURATION,
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: WAN_3_0_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: MM900_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: MM30_DURATION,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: MM900_DURATION,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: MM30_DURATION,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: PP_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: MJ_DURATION,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: WW_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: BLOBDRAW_DURATION_BOUNDS,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: BLOBDRAW_DURATION_BOUNDS,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: BLOBDRAW_DURATION_BOUNDS,
}

export const BLOBDRAW_DURATION_OPTIONS = [...BLOBDRAW_DURATION_BOUNDS.options]

export const BLOBDRAW_ASPECT_RATIOS = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9', 'adaptive'] as const
export const BLOBDRAW_DEFAULT_ASPECT_RATIO = '9:16'
/** 默认清晰度（按型号见 BLOBDRAW_RESOLUTIONS_BY_MODEL） */
export const BLOBDRAW_RESOLUTIONS = ['480p', '768p'] as const
export const BLOBDRAW_DEFAULT_RESOLUTION = '480p'

export const BLOBDRAW_RESOLUTIONS_BY_MODEL: Record<BlobdrawVideoModel, readonly string[]> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: ['480p'],
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: ['768p'],
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: ['480p'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: ['720p'],
}

export const BLOBDRAW_REF_LIMITS: Record<BlobdrawVideoModel, { images: number; videos: number; audios: number }> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: { images: 30, videos: 0, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: { images: 9, videos: 3, audios: 3 },
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: { images: 10, videos: 3, audios: 3 },
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: { images: 9, videos: 0, audios: 0 },
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: { images: 9, videos: 3, audios: 3 },
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: { images: 9, videos: 0, audios: 0 },
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: { images: 9, videos: 0, audios: 0 },
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: { images: 10, videos: 0, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: { images: 10, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: { images: 30, videos: 10, audios: 10 },
}

export const BLOBDRAW_VIDEO_MODES: Record<BlobdrawVideoModel, readonly string[]> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: ['文生视频', '图生视频', '多模态', '首帧', '首尾帧'],
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: ['文生视频', '图生视频', '多模态', '首帧', '尾帧', '首尾帧'],
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: ['文生视频', '图生视频', '多模态', '首帧', '首尾帧'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: ['文生视频', '图生视频'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: ['文生视频', '图生视频'],
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: ['文生视频', '图生视频', '多模态'],
}

/** 上游 100 积分 = 1 元（盈亏估算用；与本站 1:100 同量级） */
export const BLOBDRAW_UPSTREAM_CREDITS_PER_YUAN = 100

/**
 * 本站按条一口价（积分）。
 * Seedance2.5-DD / MiniMax-H3 / wan3.0-video 均为 980 积分 = 9.8 元。
 */
export const BLOBDRAW_USER_CREDIT_COST: Record<BlobdrawVideoModel, number> = {
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: 980,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: 759,
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: 980,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 980,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 1480,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: 980,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: 1480,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: 980,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: 980,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: 1480,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: 1480,
}

export function isBlobdrawProvider(provider?: string | null): boolean {
  const raw = String(provider || '').trim().toLowerCase()
  return raw === 'blobdraw' || raw === 'iblob' || raw === 'blob_draw'
}

export function matchStoredBlobdrawModel(raw: string): BlobdrawVideoModel | null {
  const lower = raw.trim().toLowerCase()
  if (!lower) return null
  if (
    lower === 'minimax-h3'
    || lower.includes('minimax-h3')
    || lower.includes('minimax_h3')
    || (lower.includes('minimax') && lower.includes('h3'))
  ) {
    return BLOBDRAW_VIDEO_MODELS.MINIMAX_H3
  }
  if (
    lower === 'wan3.0-video'
    || lower === 'wan3.0'
    || lower === 'wan-3.0-video'
    || lower.includes('wan3.0-video')
    || lower.includes('wan3.0')
  ) {
    return BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO
  }
  if (
    lower.includes('seedance2.5-bb')
    || lower.includes('seedance-2.5-bb')
    || lower.includes('2.5-bb')
  ) {
    return BLOBDRAW_VIDEO_MODELS.SD25_BB_A
  }
  if (
    lower === 'dd-2.5-3010'
    || lower.includes('dd-2.5-3010')
    || lower.includes('seedance2.5-dd')
    || lower.includes('seedance-2.5-dd')
    || lower.includes('2.5-dd')
  ) {
    return BLOBDRAW_VIDEO_MODELS.DD_2_5_3010
  }
  if (lower === 'hss-seedance-2.5-301010' || lower.includes('hss-seedance-2.5-301010')) {
    return BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010
  }
  if (lower === 'hss-seedance-2.0-933' || lower.includes('hss-seedance-2.0-933')) {
    return BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933
  }
  // 先匹配更长的 301010，避免被 900 误伤
  if (lower === 'mm-2.5-301010' || lower.includes('mm-2.5-301010')) {
    return BLOBDRAW_VIDEO_MODELS.MM_2_5_301010
  }
  if (lower === 'mm-2.5-900' || lower.includes('mm-2.5-900')) {
    return BLOBDRAW_VIDEO_MODELS.MM_2_5_900
  }
  if (lower === 'mj-2.5-900' || lower.includes('mj-2.5-900') || lower.includes('mj25')) {
    return BLOBDRAW_VIDEO_MODELS.MJ_2_5_900
  }
  if (lower === 'pp-2.5-900' || lower === 'pp-2.5' || lower.includes('pp-2.5-900') || lower.includes('pp25')) {
    return BLOBDRAW_VIDEO_MODELS.PP_2_5_900
  }
  if (lower === 'ww-2.5-301010' || lower.includes('ww-2.5-301010') || lower.includes('ww-2.5')) {
    return BLOBDRAW_VIDEO_MODELS.WW_2_5_301010
  }
  if (lower === BLOBDRAW_VIDEO_MODELS.SD_2_5_30 || lower.includes('mx-sd-2.5-301010') || lower.includes('30图')) {
    return BLOBDRAW_VIDEO_MODELS.SD_2_5_30
  }
  if (lower === BLOBDRAW_VIDEO_MODELS.SD_2_5_10 || lower.includes('101010') || lower.includes('10图')) {
    return BLOBDRAW_VIDEO_MODELS.SD_2_5_10
  }
  if (
    lower === BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010
    || lower.includes('mw-sd-2.5-3010')
    || lower.includes('mw-sd-2.5')
    || lower.includes('mwp-sd-2.5-3010')
  ) {
    return BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010
  }
  return null
}

function isEnabledBlobdrawModel(id: BlobdrawVideoModel): boolean {
  return (BLOBDRAW_ENABLED_VIDEO_MODELS as readonly string[]).includes(id)
}

/** 库内历史任务用：旧档保持原价，便于对账 */
export function resolveStoredBlobdrawVideoModel(model?: string | null): BlobdrawVideoModel {
  return matchStoredBlobdrawModel(String(model || '')) || BLOBDRAW_DEFAULT_VIDEO_MODEL
}

/** 新提交：仅落到当前启用档 */
export function normalizeBlobdrawVideoModel(model?: string | null): BlobdrawVideoModel {
  const matched = matchStoredBlobdrawModel(String(model || ''))
  if (matched && (isEnabledBlobdrawModel(matched) || matched === BLOBDRAW_VIDEO_MODELS.SD25_BB_A)) return matched
  return BLOBDRAW_DEFAULT_VIDEO_MODEL
}

export function isBlobdrawVideoModel(model?: string | null): boolean {
  const raw = String(model || '').trim()
  if (!raw) return false
  if (matchStoredBlobdrawModel(raw)) return true
  return (BLOBDRAW_ENABLED_VIDEO_MODELS as readonly string[]).some(id => id.toLowerCase() === raw.toLowerCase())
}

/** 对用户可见文案：不暴露上游型号（如 wan3.0-video、MiniMax） */
export function publicizeUpstreamModelCopy(text: string | null | undefined): string {
  let s = String(text || '')
  if (!s) return ''
  const rules: Array<[RegExp, string]> = [
    [/wan3\.0-video/gi, 's2.5 ww'],
    [/wan-?3\.0(?:-video)?/gi, 's2.5 ww'],
    [/\bwan3\b/gi, 's2.5 ww'],
    [/video\.generate\.blobdraw\.wan30/gi, 's2.5 ww（通道11）'],
    [/video\.generate\.blobdraw\.minimax_h3/gi, 'H3（通道11）'],
    [/\bdd-2\.5-3010\b/gi, 'Seedance2.5-DD'],
    [/MiniMax[\s_-]*H3/gi, 'H3'],
    [/\bminimax-hailuo-0?2\b/gi, 'H3'],
    [/Hailuo[\s_-]*3/gi, 'H3'],
    [/MiniMax/gi, ''],
  ]
  for (const [re, rep] of rules) s = s.replace(re, rep)
  return s
    .replace(/[（(]\s*[）)]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[·\s，。；:：/-]+|[·\s，。；:：/-]+$/g, '')
    .trim()
}

export function blobdrawVideoModelLabel(model?: string | null): string {
  const id = resolveStoredBlobdrawVideoModel(model)
  if (id === BLOBDRAW_VIDEO_MODELS.DD_2_5_3010) return 'Seedance2.5-DD'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_BB_A) return 'Seedance2.5-BB渠道A'
  if (id === BLOBDRAW_VIDEO_MODELS.MINIMAX_H3) return 'MiniMax-H3'
  /** 对用户展示名：不暴露上游 wan3.0；分辨率由前端拼成「s2.5 ww 720p」 */
  if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return 's2.5 ww'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933) return 'hss · 2.0 · 933（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010) return 'hss · 2.5 · 301010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_900) return 'mm-2.5-900（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_301010) return 'mm-2.5-301010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_30) return 'S 2.5 · 30图（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_10) return 'S 2.5 · 10图（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010) return 'mw-sd-2.5-3010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MJ_2_5_900) return 'mj-2.5-900（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.WW_2_5_301010) return 'ww-2.5-301010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.PP_2_5_900) return 'PP-2.5-900（已下线）'
  return 'Seedance2.5-DD'
}

export function blobdrawVideoCreditAction(model?: string | null): string {
  const id = resolveStoredBlobdrawVideoModel(model)
  if (id === BLOBDRAW_VIDEO_MODELS.DD_2_5_3010) return 'video.generate.blobdraw.dd25_3010'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_BB_A) return 'video.generate.blobdraw.sd25_bb_a'
  if (id === BLOBDRAW_VIDEO_MODELS.MINIMAX_H3) return 'video.generate.blobdraw.minimax_h3'
  if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return 'video.generate.blobdraw.wan30'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933) return 'video.generate.blobdraw.hss20_933'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010) return 'video.generate.blobdraw.hss25_301010'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_900) return 'video.generate.blobdraw.mm25_900'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_301010) return 'video.generate.blobdraw.mm25_301010'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_30) return 'video.generate.blobdraw.sd25_30'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_10) return 'video.generate.blobdraw.sd25_10'
  if (id === BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010) return 'video.generate.blobdraw.mw25_3010'
  if (id === BLOBDRAW_VIDEO_MODELS.MJ_2_5_900) return 'video.generate.blobdraw.mj25_900'
  if (id === BLOBDRAW_VIDEO_MODELS.WW_2_5_301010) return 'video.generate.blobdraw.ww25_301010'
  return 'video.generate.blobdraw.dd25_3010'
}

export function blobdrawDurationSpec(model?: string | null): BlobdrawDurationSpec {
  return BLOBDRAW_DURATION_BY_MODEL[normalizeBlobdrawVideoModel(model)]
}

const liveUpstreamModelIds = new Map<string, number>()

/** 用上游 GET /models 的 name→id 覆盖静态表（即将上新的型号静态 id 为 0） */
export function noteBlobdrawLiveModelId(name: string, id: number, overwrite = true) {
  const key = String(name || '').trim().toLowerCase()
  const n = Math.floor(Number(id))
  if (!key || !Number.isFinite(n) || n <= 0) return
  if (!overwrite && liveUpstreamModelIds.has(key)) return
  liveUpstreamModelIds.set(key, n)
}

export function blobdrawUpstreamModelId(model?: string | null): number {
  const id = normalizeBlobdrawVideoModel(model)
  const live = liveUpstreamModelIds.get(String(id).toLowerCase())
  if (live && live > 0) return live
  const staticId = BLOBDRAW_UPSTREAM_MODEL_IDS[id]
  if (staticId > 0) return staticId
  throw new Error(`上游尚未返回模型 ${id} 的编号，请等开通后再提交`)
}

export function blobdrawRefLimits(model?: string | null) {
  return BLOBDRAW_REF_LIMITS[normalizeBlobdrawVideoModel(model)]
}

export function blobdrawVideoModes(model?: string | null): readonly string[] {
  return BLOBDRAW_VIDEO_MODES[normalizeBlobdrawVideoModel(model)]
}

export function normalizeBlobdrawAspectRatio(value?: string | null): string {
  const raw = String(value || '').trim()
  if ((BLOBDRAW_ASPECT_RATIOS as readonly string[]).includes(raw)) return raw
  if (raw === 'adaptive') return 'adaptive'
  if (raw === '9:16') return '9:16'
  if (raw === '4:3') return '4:3'
  if (raw === '3:4') return '3:4'
  if (raw === '1:1' || raw === 'square') return '1:1'
  if (raw === '21:9') return '21:9'
  if (raw === '16:9' || raw === '3:2') return '16:9'
  return BLOBDRAW_DEFAULT_ASPECT_RATIO
}

export function blobdrawResolutions(model?: string | null): readonly string[] {
  return BLOBDRAW_RESOLUTIONS_BY_MODEL[normalizeBlobdrawVideoModel(model)]
}

export function blobdrawDefaultResolution(model?: string | null): string {
  return blobdrawResolutions(model)[0] || BLOBDRAW_DEFAULT_RESOLUTION
}

export function normalizeBlobdrawDuration(value?: number | null, model?: string | null): number {
  const spec = blobdrawDurationSpec(model)
  const n = Math.round(Number(value ?? spec.defaultSec))
  if (!Number.isFinite(n)) return spec.defaultSec
  if (spec.options.includes(n)) return n
  let best = spec.options[0]
  let bestDist = Math.abs(n - best)
  for (const opt of spec.options) {
    const d = Math.abs(n - opt)
    if (d < bestDist) {
      best = opt
      bestDist = d
    }
  }
  return best
}

export function normalizeBlobdrawResolution(value?: string | null, model?: string | null): string {
  const id = normalizeBlobdrawVideoModel(model)
  // wan3.0 / s2.5 ww：固定 480p（不再走 720p）
  if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return '480p'
  const allowed = blobdrawResolutions(model)
  const fallback = allowed[0] || BLOBDRAW_DEFAULT_RESOLUTION
  const raw = String(value || '').trim().toLowerCase()
  if (allowed.includes(raw)) return raw
  if (raw === '720p' && allowed.includes('768p')) return '768p'
  if (raw === '768p' && allowed.includes('720p')) return '720p'
  return fallback
}

export function resolveBlobdrawUpstreamYuan(model?: string | null, durationSec?: number | null): number {
  const id = resolveStoredBlobdrawVideoModel(model)
  const unit = BLOBDRAW_UPSTREAM_CREDIT_COST[id]
  if (!Number.isFinite(unit) || unit <= 0) return 0
  const credits = BLOBDRAW_UPSTREAM_PER_SECOND_MODELS.has(id)
    ? unit * Math.max(1, Math.round(Number(durationSec) || blobdrawDurationSpec(id).defaultSec))
    : unit
  const yuan = credits / BLOBDRAW_UPSTREAM_CREDITS_PER_YUAN
  if (!Number.isFinite(yuan) || yuan <= 0) return 0
  return Math.round(yuan * 10000) / 10000
}

export function resolveBlobdrawUserCreditCost(model?: string | null): number {
  return BLOBDRAW_USER_CREDIT_COST[resolveStoredBlobdrawVideoModel(model)]
}

export function resolveBlobdrawLiveUserCreditCost(): number {
  return BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_DEFAULT_VIDEO_MODEL]
}

export function buildBlobdrawCreditCostMatrix(model?: string | null): Record<string, Record<number, number>> {
  const cost = resolveBlobdrawUserCreditCost(model)
  const spec = blobdrawDurationSpec(model)
  const byDuration: Record<number, number> = {}
  for (const sec of spec.options) {
    byDuration[sec] = cost
  }
  const matrix: Record<string, Record<number, number>> = {}
  for (const res of blobdrawResolutions(model)) {
    matrix[res] = { ...byDuration }
  }
  return matrix
}

export const BLOBDRAW_DD25_3010_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]
export const BLOBDRAW_MINIMAX_H3_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]
export const BLOBDRAW_WAN30_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]
export const BLOBDRAW_MM25_900_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MM_2_5_900]
export const BLOBDRAW_MM25_301010_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]
export const BLOBDRAW_HSS20_933_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]
export const BLOBDRAW_HSS25_301010_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]
export const BLOBDRAW_PP25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.PP_2_5_900]
export const BLOBDRAW_MJ25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]
export const BLOBDRAW_WW25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]
export const BLOBDRAW_MW25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]
export const BLOBDRAW_SD25_10_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD_2_5_10]
export const BLOBDRAW_SD25_30_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD_2_5_30]
