/**
 * 特价通道上游：灵鹿（linglulink.com）
 * - Seedance 按条（*-per-video）：本站售价 = 上游单价 × 2
 * - Magi / minimax-h3 / wan-3 按秒等：本站售价 = 上游单价 × 1.1
 * - HappyWan 特价版：本站售价 = 上游 discount × 1.2（独立频道，不进活动通道）
 * - minimax-h3按条：本站一口价 ¥2/条
 * - minimax-h3 wudou：本站一口价 150 积分/条（上游 discount ¥0.55/条）
 * 1 元 = 100 积分。活动套餐须在请求体带 preset=discount。
 */
import { resolveEffectiveUpstreamYuan } from '../utils/linglu-cost-overrides.js'

export const LINGLU_DEFAULT_BASE_URL = 'https://linglulink.com'
export const LINGLU_PROVIDER = 'linglu'

/** 活动通道统一走特价套餐；须写入 JSON body（仅 query 不够） */
export const LINGLU_DISCOUNT_PRESET = 'discount'

/**
 * 活动 SKU（与上游文档 / 公开目录一致）
 */
export const LINGLU_VIDEO_MODELS = {
  SEEDANCE_2_0_FAST: 'seedance-2.0-fast-per-video',
  SEEDANCE_2_0: 'seedance-2.0-per-video',
  SEEDANCE_2_5_FLASH: 'seedance-2.5-flash-per-video',
  SEEDANCE_2_5: 'seedance-2.5-per-video',
  /** Magi-2 按条（展示名 Magi-2 按条） */
  MAGI_2_PER_VIDEO: 'magi-2-per-video',
  /** Magi-2 按秒计费（展示名 Magi-2） */
  MAGI_2: 'magi-2',
  /** MiniMax H3 按条（展示名 minimax-h3按条） */
  MINIMAX_H3_PER_VIDEO: 'minimax-h3-per-video',
  /** MiniMax H3 按秒（展示名 minimax-h3） */
  MINIMAX_H3: 'minimax-h3',
  /** MiniMax H3 无豆按条（展示名 minimax-h3 wudou），上游 id minimax-h3-wudou */
  MINIMAX_H3_WUDOU: 'minimax-h3-wudou',
  /** Wan 3.0 按秒（展示名 wan-3） */
  WAN_3: 'wan-3.0',
  /** HappyWan 特价版（按秒；独立「限时特价」频道，preset=discount） */
  HAPPYWAN: 'happywan',
} as const

export type LingluVideoModel = (typeof LINGLU_VIDEO_MODELS)[keyof typeof LINGLU_VIDEO_MODELS]

/**
 * 兼容：无后缀名 / 历史别名 → 活动 id
 */
export const LINGLU_VIDEO_MODEL_ALIASES: Record<string, LingluVideoModel> = {
  'seedance-2.0-fast': LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST,
  'seedance-2.0': LINGLU_VIDEO_MODELS.SEEDANCE_2_0,
  'seedance-2.5-flash': LINGLU_VIDEO_MODELS.SEEDANCE_2_5_FLASH,
  'seedance-2.5': LINGLU_VIDEO_MODELS.SEEDANCE_2_5,
  'magi-2.0-per-video': LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO,
  'magi-2-per-request': LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO,
  'magi2-per-video': LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO,
  'magi2': LINGLU_VIDEO_MODELS.MAGI_2,
  'minimax-h3-per-request': LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO,
  'minimax-hailuo-3-per-video': LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO,
  'minimax-h3 wudou': LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU,
  'wan-3': LINGLU_VIDEO_MODELS.WAN_3,
  'wan3': LINGLU_VIDEO_MODELS.WAN_3,
  'wan-3.0-per-second': LINGLU_VIDEO_MODELS.WAN_3,
  'HappyWan': LINGLU_VIDEO_MODELS.HAPPYWAN,
  'happy-wan': LINGLU_VIDEO_MODELS.HAPPYWAN,
}

/** 本站在售活动 SKU（上游已下线的型号勿再列入） */
export const LINGLU_ENABLED_VIDEO_MODELS: readonly LingluVideoModel[] = [
  LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST,
  LINGLU_VIDEO_MODELS.SEEDANCE_2_0,
  LINGLU_VIDEO_MODELS.SEEDANCE_2_5_FLASH,
  // S 2.5 按条：上游价过高，暂停售卖（规格保留，仅价格异动提醒）
  // Magi-2 / Magi-2 按条：2026-12 上游公开价目已下线
  LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO,
  LINGLU_VIDEO_MODELS.MINIMAX_H3,
  LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU,
  LINGLU_VIDEO_MODELS.WAN_3,
]

/**
 * 暂停售卖、仍盯上游价格的型号。
 * 不进在售名单，也不算「已下线」（下线名单会从价格监控里摘掉，并在重新出现时再报一次）。
 * 现价与基线一致时不提醒；相对基线变价才提醒。
 */
export const LINGLU_SHELVED_VIDEO_MODELS: readonly LingluVideoModel[] = [
  LINGLU_VIDEO_MODELS.SEEDANCE_2_5,
]

/** 历史上架过、规格仍保留（兼容旧任务），但默认不上架，且不再做价格提醒 */
export const LINGLU_RETIRED_VIDEO_MODELS: readonly LingluVideoModel[] = [
  LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO,
  LINGLU_VIDEO_MODELS.MAGI_2,
]

export const LINGLU_DEFAULT_VIDEO_MODEL = LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST

/** Seedance 按条：用户价 = 上游 × 2 */
export const LINGLU_USER_PRICE_MULTIPLIER = 2
/** 活动通道加价 10%（Magi / minimax-h3 / wan-3 按秒等） */
export const LINGLU_MAGI_USER_PRICE_MULTIPLIER = 1.1
export const LINGLU_PLUS10_MULTIPLIER = LINGLU_MAGI_USER_PRICE_MULTIPLIER
/** HappyWan 刊例：上游 discount × 2（超级会员限时专属折见 happywan-channel） */
export const LINGLU_HAPPYWAN_USER_PRICE_MULTIPLIER = 2
/** minimax-h3按条：本站一口价（元/条） */
export const LINGLU_MINIMAX_H3_PER_VIDEO_USER_YUAN = 2
/** minimax-h3 wudou：本站一口价（积分/条）。上游 discount 约 ¥0.55/条，不跟加价倍率走 */
export const LINGLU_MINIMAX_H3_WUDOU_USER_CREDITS = 150
/** 监控用真实上游单价（元/条），不作为用户售价 */
export const LINGLU_MINIMAX_H3_WUDOU_UPSTREAM_YUAN = 0.55
const CREDITS_PER_YUAN = 100

function userCredits(upstreamYuan: number, multiplier: number): number {
  return Math.max(1, Math.round(upstreamYuan * multiplier * CREDITS_PER_YUAN))
}

export type LingluBillingUnit = 'flat' | 'per_second'
export type LingluApiSurface = 'videos' | 'media_tasks'

export interface LingluModelSpec {
  id: LingluVideoModel
  label: string
  billing: LingluBillingUnit
  /** 相对上游人民币的加价倍率 */
  markup: number
  api: LingluApiSurface
  /**
   * 上游人民币：
   * - flat：按分辨率的条价
   * - per_second：按分辨率的秒价
   */
  upstreamYuanByResolution: Record<string, number>
  resolutions: string[]
  defaultResolution: string
  seconds: number[]
  defaultSeconds: number
  aspects: string[]
  defaultAspect: string
  imageRequired: boolean
  refLimits: { images: number; videos: number; audios: number }
}

const H3_SECONDS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const
/** 上游 live_parameters：1–60 秒，另加 120 / 180 / 300 / 600 */
const WUDOU_SECONDS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60,
  120, 180, 300, 600,
] as const
const H3_ASPECTS = ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9', '3:2', '2:3'] as const
const WAN3_SECONDS = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
] as const
const WAN3_ASPECTS = ['9:16', '16:9', '1:1', '4:3', '3:4', '21:9', 'adaptive'] as const

const HAPPYWAN_SECONDS = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
  41, 42, 43, 44, 45,
] as const
const HAPPYWAN_ASPECTS = ['1:1', '16:9', '21:9', '4:3', '3:4', '9:16'] as const

const MAGI_SECONDS = [
  4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
] as const

const MAGI_ASPECTS = ['9:16', '16:9', '1:1', '4:3', '3:4'] as const

export const LINGLU_MODEL_SPECS: Record<LingluVideoModel, LingluModelSpec> = {
  [LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST]: {
    id: LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST,
    label: 'S 2.0 Fast 按条',
    billing: 'flat',
    markup: LINGLU_USER_PRICE_MULTIPLIER,
    api: 'videos',
    upstreamYuanByResolution: { '720p': 1.5 },
    resolutions: ['720p'],
    defaultResolution: '720p',
    seconds: [5, 10, 15],
    defaultSeconds: 5,
    aspects: ['9:16', '16:9', '4:3', '3:4', '1:1'],
    defaultAspect: '9:16',
    imageRequired: false,
    refLimits: { images: 9, videos: 3, audios: 3 },
  },
  [LINGLU_VIDEO_MODELS.SEEDANCE_2_0]: {
    id: LINGLU_VIDEO_MODELS.SEEDANCE_2_0,
    label: 'S 2.0 按条',
    billing: 'flat',
    markup: LINGLU_USER_PRICE_MULTIPLIER,
    api: 'videos',
    upstreamYuanByResolution: { '720p': 2 },
    resolutions: ['720p'],
    defaultResolution: '720p',
    seconds: [5, 10, 15],
    defaultSeconds: 5,
    aspects: ['9:16', '16:9', '4:3', '1:1', '21:9'],
    defaultAspect: '9:16',
    imageRequired: false,
    refLimits: { images: 9, videos: 3, audios: 3 },
  },
  [LINGLU_VIDEO_MODELS.SEEDANCE_2_5_FLASH]: {
    id: LINGLU_VIDEO_MODELS.SEEDANCE_2_5_FLASH,
    label: 'S 2.5 F 按条',
    billing: 'flat',
    markup: LINGLU_USER_PRICE_MULTIPLIER,
    api: 'videos',
    upstreamYuanByResolution: { '480p': 4.5, '720p': 6 },
    resolutions: ['480p', '720p'],
    defaultResolution: '480p',
    seconds: [5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30],
    defaultSeconds: 5,
    aspects: ['9:16', '16:9', '4:3', '3:4', '1:1', '21:9'],
    defaultAspect: '9:16',
    imageRequired: true,
    refLimits: { images: 10, videos: 5, audios: 5 },
  },
  [LINGLU_VIDEO_MODELS.SEEDANCE_2_5]: {
    id: LINGLU_VIDEO_MODELS.SEEDANCE_2_5,
    label: 'S 2.5 按条',
    billing: 'flat',
    markup: LINGLU_USER_PRICE_MULTIPLIER,
    api: 'videos',
    // 2026-12-07 上游 discount 仅 720p ¥7.5/条（480p 档已不在价目）。暂停售卖，此价作监控基线。
    upstreamYuanByResolution: { '720p': 7.5 },
    resolutions: ['720p'],
    defaultResolution: '720p',
    seconds: [5, 8, 10, 12, 15, 18, 20, 25, 30],
    defaultSeconds: 5,
    aspects: ['16:9'],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 30, videos: 10, audios: 10 },
  },
  [LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO]: {
    id: LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO,
    label: 'Magi-2 按条',
    billing: 'flat',
    markup: LINGLU_MAGI_USER_PRICE_MULTIPLIER,
    api: 'media_tasks',
    // 上游特价 ¥4.2/条
    upstreamYuanByResolution: { '1080p': 4.2 },
    resolutions: ['1080p'],
    defaultResolution: '1080p',
    seconds: [...MAGI_SECONDS],
    defaultSeconds: 5,
    aspects: [...MAGI_ASPECTS],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 9, videos: 0, audios: 0 },
  },
  [LINGLU_VIDEO_MODELS.MAGI_2]: {
    id: LINGLU_VIDEO_MODELS.MAGI_2,
    label: 'Magi-2',
    billing: 'per_second',
    markup: LINGLU_MAGI_USER_PRICE_MULTIPLIER,
    api: 'media_tasks',
    // 上游特价 ¥0.39/秒
    upstreamYuanByResolution: { '1080p': 0.39 },
    resolutions: ['1080p'],
    defaultResolution: '1080p',
    seconds: [...MAGI_SECONDS],
    defaultSeconds: 5,
    aspects: [...MAGI_ASPECTS],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 30, videos: 10, audios: 10 },
  },
  [LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO]: {
    id: LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO,
    label: 'minimax-h3按条',
    billing: 'flat',
    markup: 1,
    api: 'media_tasks',
    // 本站一口价 ¥2/条（上游约 ¥1.5）
    upstreamYuanByResolution: {
      '480p': LINGLU_MINIMAX_H3_PER_VIDEO_USER_YUAN,
      '768p': LINGLU_MINIMAX_H3_PER_VIDEO_USER_YUAN,
      '1080p': LINGLU_MINIMAX_H3_PER_VIDEO_USER_YUAN,
    },
    resolutions: ['480p', '768p', '1080p'],
    defaultResolution: '480p',
    seconds: [...H3_SECONDS],
    defaultSeconds: 5,
    aspects: [...H3_ASPECTS],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 9, videos: 0, audios: 0 },
  },
  [LINGLU_VIDEO_MODELS.MINIMAX_H3]: {
    id: LINGLU_VIDEO_MODELS.MINIMAX_H3,
    label: 'minimax-h3',
    billing: 'per_second',
    markup: LINGLU_PLUS10_MULTIPLIER,
    api: 'media_tasks',
    // 上游特价：480p 0.08 / 768p 0.12 / 1080p 0.16 / 2k 0.25 / 4k 0.4 元/秒
    upstreamYuanByResolution: {
      '480p': 0.08,
      '768p': 0.12,
      '1080p': 0.16,
      '2k': 0.25,
      '4k': 0.4,
    },
    resolutions: ['480p', '768p', '1080p', '2k', '4k'],
    defaultResolution: '480p',
    seconds: [...H3_SECONDS],
    defaultSeconds: 5,
    aspects: [...H3_ASPECTS],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 30, videos: 10, audios: 10 },
  },
  [LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU]: {
    id: LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU,
    label: 'minimax-h3 wudou',
    billing: 'flat',
    markup: 1,
    api: 'videos',
    // 上游 discount ¥0.55/条（无分辨率档）。用户价在 resolveLingluUserCreditCost 里锁 150 积分
    upstreamYuanByResolution: { '480p': LINGLU_MINIMAX_H3_WUDOU_UPSTREAM_YUAN },
    resolutions: ['480p'],
    defaultResolution: '480p',
    seconds: [...WUDOU_SECONDS],
    defaultSeconds: 5,
    aspects: [...H3_ASPECTS],
    defaultAspect: '9:16',
    imageRequired: false,
    refLimits: { images: 9, videos: 0, audios: 0 },
  },
  [LINGLU_VIDEO_MODELS.WAN_3]: {
    id: LINGLU_VIDEO_MODELS.WAN_3,
    label: 'wan-3',
    billing: 'per_second',
    markup: LINGLU_PLUS10_MULTIPLIER,
    api: 'media_tasks',
    // 上游特价：480p 0.16 / 720p 0.31 / 1080p 0.62 元/秒
    upstreamYuanByResolution: {
      '480p': 0.16,
      '720p': 0.31,
      '1080p': 0.62,
    },
    resolutions: ['480p', '720p', '1080p'],
    defaultResolution: '480p',
    seconds: [...WAN3_SECONDS],
    defaultSeconds: 5,
    aspects: [...WAN3_ASPECTS],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 30, videos: 10, audios: 10 },
  },
  [LINGLU_VIDEO_MODELS.HAPPYWAN]: {
    id: LINGLU_VIDEO_MODELS.HAPPYWAN,
    label: 'HappyWan',
    billing: 'per_second',
    markup: LINGLU_HAPPYWAN_USER_PRICE_MULTIPLIER,
    api: 'videos',
    // 灵鹿 discount 特价版（无参考视频）：480p 0.12 / 720p 0.26 / 1080p 0.48 元/秒；有参考视频按 2 倍
    upstreamYuanByResolution: {
      '480p': 0.12,
      '720p': 0.26,
      '1080p': 0.48,
    },
    resolutions: ['480p', '720p', '1080p'],
    defaultResolution: '480p',
    seconds: [...HAPPYWAN_SECONDS],
    defaultSeconds: 5,
    aspects: [...HAPPYWAN_ASPECTS],
    defaultAspect: '16:9',
    imageRequired: false,
    refLimits: { images: 9, videos: 3, audios: 3 },
  },
}

export function isLingluProvider(provider?: string | null): boolean {
  return String(provider || '').trim().toLowerCase() === LINGLU_PROVIDER
}

export function isLingluVideoModel(model?: string | null): model is LingluVideoModel {
  const id = String(model || '').trim()
  if (id in LINGLU_MODEL_SPECS) return true
  if ((LINGLU_ENABLED_VIDEO_MODELS as readonly string[]).includes(id)) return true
  if ((LINGLU_RETIRED_VIDEO_MODELS as readonly string[]).includes(id)) return true
  return id in LINGLU_VIDEO_MODEL_ALIASES
}

export function normalizeLingluVideoModel(model?: string | null): LingluVideoModel {
  const id = String(model || '').trim()
  if (id in LINGLU_MODEL_SPECS) return id as LingluVideoModel
  if ((LINGLU_ENABLED_VIDEO_MODELS as readonly string[]).includes(id)) return id as LingluVideoModel
  if ((LINGLU_RETIRED_VIDEO_MODELS as readonly string[]).includes(id)) return id as LingluVideoModel
  if (LINGLU_VIDEO_MODEL_ALIASES[id]) return LINGLU_VIDEO_MODEL_ALIASES[id]
  return LINGLU_DEFAULT_VIDEO_MODEL
}

export function lingluModelSpec(model?: string | null): LingluModelSpec {
  return LINGLU_MODEL_SPECS[normalizeLingluVideoModel(model)]
}

export function lingluVideoModelLabel(model?: string | null): string {
  return lingluModelSpec(model).label
}

export function isLingluMagiModel(model?: string | null): boolean {
  const id = normalizeLingluVideoModel(model)
  return id === LINGLU_VIDEO_MODELS.MAGI_2 || id === LINGLU_VIDEO_MODELS.MAGI_2_PER_VIDEO
}

export function isLingluPerSecondModel(model?: string | null): boolean {
  return lingluModelSpec(model).billing === 'per_second'
}

export function lingluBillingUnit(model?: string | null): LingluBillingUnit {
  return lingluModelSpec(model).billing
}

export function normalizeLingluResolution(model: string | null | undefined, resolution?: string | null): string {
  const spec = lingluModelSpec(model)
  const raw = String(resolution || '').trim().toLowerCase()
  if (spec.resolutions.includes(raw)) return raw
  return spec.defaultResolution
}

export function normalizeLingluAspect(model: string | null | undefined, aspect?: string | null): string {
  const spec = lingluModelSpec(model)
  const raw = String(aspect || '').trim()
  if (spec.aspects.includes(raw)) return raw
  return spec.defaultAspect
}

export function isLingluDurationAllowed(model: string | null | undefined, duration?: number | null): boolean {
  const sec = Math.round(Number(duration))
  return lingluModelSpec(model).seconds.includes(sec)
}

export function normalizeLingluDuration(model: string | null | undefined, duration?: number | null): number {
  const spec = lingluModelSpec(model)
  const sec = Math.round(Number(duration))
  if (spec.seconds.includes(sec)) return sec
  return spec.defaultSeconds
}

function effectiveUpstreamYuan(model: string | null | undefined, resolution: string): number | null {
  const spec = lingluModelSpec(model)
  const id = normalizeLingluVideoModel(model)
  const fallback = spec.upstreamYuanByResolution[resolution]
  // 一口价型号：售价不跟扫价覆盖走（覆盖只影响监控基线）
  if (id === LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO || id === LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU) {
    return Number.isFinite(fallback) && fallback > 0 ? fallback : null
  }
  return resolveEffectiveUpstreamYuan(id, resolution, fallback)
}

export type LingluCreditCostOpts = {
  /** 覆盖型号默认加价（如 API 用户强制上游 ×1.1） */
  markup?: number
}

/** 本站积分。按条与时长无关；按秒 = 秒价 × 秒数。 */
export function resolveLingluUserCreditCost(
  model?: string | null,
  resolution?: string | null,
  duration?: number | null,
  opts?: LingluCreditCostOpts,
): number {
  const id = normalizeLingluVideoModel(model)
  const markupOverride = opts?.markup
  // wudou 默认锁 150 积分；有加价覆盖时改走真实上游 × markup
  if (id === LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU && markupOverride == null) {
    return LINGLU_MINIMAX_H3_WUDOU_USER_CREDITS
  }
  const spec = lingluModelSpec(model)
  const res = normalizeLingluResolution(model, resolution)
  const yuan = id === LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU && markupOverride != null
    ? LINGLU_MINIMAX_H3_WUDOU_UPSTREAM_YUAN
    : effectiveUpstreamYuan(model, res)
  if (yuan == null || !(yuan > 0)) return 0
  const markup = markupOverride != null && Number.isFinite(markupOverride) && markupOverride > 0
    ? markupOverride
    : spec.markup
  if (spec.billing === 'per_second') {
    return userCredits(yuan * normalizeLingluDuration(model, duration), markup)
  }
  return userCredits(yuan, markup)
}

/** 按秒型号的每秒积分（用户价）；按条返回 null */
export function resolveLingluUserCreditCostPerSecond(
  model?: string | null,
  resolution?: string | null,
  opts?: LingluCreditCostOpts,
): number | null {
  const spec = lingluModelSpec(model)
  if (spec.billing !== 'per_second') return null
  const res = normalizeLingluResolution(model, resolution)
  const yuan = effectiveUpstreamYuan(model, res)
  if (yuan == null || !(yuan > 0)) return null
  const markup = opts?.markup != null && Number.isFinite(opts.markup) && opts.markup > 0
    ? opts.markup
    : spec.markup
  return userCredits(yuan, markup)
}

export function lingluUserYuan(
  model?: string | null,
  resolution?: string | null,
  duration?: number | null,
): number {
  return resolveLingluUserCreditCost(model, resolution, duration) / CREDITS_PER_YUAN
}
