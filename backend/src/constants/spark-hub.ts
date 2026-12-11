/** 通道10 · 星火社区（operation.spark-hub.cn /task-api） */

export const SPARK_HUB_DEFAULT_BASE_URL = 'https://operation.spark-hub.cn/task-api'
export const SPARK_HUB_CREATE_PATH = '/task/create_task'
export const SPARK_HUB_QUERY_PATH = '/task/query_task'
export const SPARK_HUB_ASSET_SUBMIT_PATH = '/task/seedance_asset_audit/submit'
export const SPARK_HUB_ASSET_STATUS_PATH = '/task/seedance_asset_audit/status'

/** 上游 api_name */
export const SPARK_HUB_VIDEO_MODELS = {
  SEEDANCE_2_0: 'doubao_seedance_2',
  SEEDANCE_2_0_FAST: 'doubao_seedance_2_fast',
  SEEDANCE_2_0_MINI: 'doubao_seedance_2_mini',
  SEEDANCE_2_5: 'doubao_seedance_2_5',
} as const

export type SparkHubVideoModel =
  (typeof SPARK_HUB_VIDEO_MODELS)[keyof typeof SPARK_HUB_VIDEO_MODELS]

export const SPARK_HUB_DEFAULT_VIDEO_MODEL = SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST

/** WorkBuddy / Agent-IM 会话默认（与前台工作室默认可不同） */
export const SPARK_HUB_AGENT_DEFAULT_VIDEO_MODEL = SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0
export const SPARK_HUB_AGENT_DEFAULT_RESOLUTION = '480p'
/** Agent / MCP 画幅仅开放竖屏 / 横屏 */
export const SPARK_HUB_AGENT_ASPECT_RATIOS = ['9:16', '16:9'] as const

/** 前台可选：已下架 Mini，仅 Fast / 2.0 / 2.5 */
export const SPARK_HUB_ENABLED_VIDEO_MODELS: readonly SparkHubVideoModel[] = [
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0,
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5,
]

export const SPARK_HUB_DURATION_BOUNDS = {
  min: 4,
  max: 15,
  defaultSec: 5,
} as const

/** Seedance 2.5：最长 30 秒 */
export const SPARK_HUB_DURATION_BOUNDS_2_5 = {
  min: 4,
  max: 30,
  defaultSec: 5,
} as const

export const SPARK_HUB_ASPECT_RATIOS = [
  'adaptive',
  '21:9',
  '16:9',
  '9:16',
  '4:3',
  '3:4',
  '1:1',
] as const

export const SPARK_HUB_DEFAULT_ASPECT_RATIO = '9:16'

export const SPARK_HUB_RESOLUTIONS = ['480p', '720p', '1080p'] as const
export const SPARK_HUB_DEFAULT_RESOLUTION = '720p'

/** Seedance 2.0 族参考上限 */
export const SPARK_HUB_REF_LIMITS = {
  images: 9,
  videos: 3,
  audios: 3,
} as const

/** Seedance 2.5 参考上限（与方舟/即梦 2.5 对齐） */
export const SPARK_HUB_REF_LIMITS_2_5 = {
  images: 30,
  videos: 10,
  audios: 10,
  max_total: 50,
} as const

export function isSparkHubSeedance25(model?: string | null): boolean {
  return normalizeSparkHubVideoModel(model) === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5
}

export function sparkHubDurationBounds(model?: string | null) {
  return isSparkHubSeedance25(model) ? SPARK_HUB_DURATION_BOUNDS_2_5 : SPARK_HUB_DURATION_BOUNDS
}

export function sparkHubRefLimits(model?: string | null) {
  return isSparkHubSeedance25(model) ? SPARK_HUB_REF_LIMITS_2_5 : SPARK_HUB_REF_LIMITS
}

/** 内部模型 → 价表键（通道10 独立价表，不再直接复用通道9 刊例） */
const SPARK_HUB_PRICING_MODEL_MAP: Record<string, string> = {
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5]: SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5,
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI]: SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI,
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST]: SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0]: SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0,
}

/**
 * 通道10 价表：对齐即梦官网实付（本站 1:100，积分/秒 × 时长）。
 * Fast VIP 720p=60；VIP 720p=140；S 2.5：480p=120 / 720p=200 / 1080p=640。
 * Fast 仅官网 720p：本站 480p 同价 60；VIP 非 720p 按 2.5 分辨率比同比换算。
 */
function buildSparkHubRateTable(ratePerSec: number, maxSec: number): Record<number, number> {
  const out: Record<number, number> = {}
  const rate = Math.max(1, Math.round(Number(ratePerSec) || 1))
  for (let sec = 4; sec <= maxSec; sec++) {
    out[sec] = rate * sec
  }
  return out
}

const SPARK_HUB_RATE_FAST = 60
const SPARK_HUB_RATE_VIP_720 = 140
const SPARK_HUB_RATE_25_480 = 120
const SPARK_HUB_RATE_25_720 = 200
const SPARK_HUB_RATE_25_1080 = 640
/** VIP 非 720p：按 2.5 分辨率比同比 */
const SPARK_HUB_RATE_VIP_480 = Math.max(
  1,
  Math.round(SPARK_HUB_RATE_VIP_720 * (SPARK_HUB_RATE_25_480 / SPARK_HUB_RATE_25_720)),
)
const SPARK_HUB_RATE_VIP_1080 = Math.max(
  1,
  Math.round(SPARK_HUB_RATE_VIP_720 * (SPARK_HUB_RATE_25_1080 / SPARK_HUB_RATE_25_720)),
)

export const SPARK_HUB_OFFICIAL_CREDITS: Record<string, Record<string, Record<number, number>>> = {
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5]: {
    '480p': buildSparkHubRateTable(SPARK_HUB_RATE_25_480, SPARK_HUB_DURATION_BOUNDS_2_5.max),
    '720p': buildSparkHubRateTable(SPARK_HUB_RATE_25_720, SPARK_HUB_DURATION_BOUNDS_2_5.max),
    '1080p': buildSparkHubRateTable(SPARK_HUB_RATE_25_1080, SPARK_HUB_DURATION_BOUNDS_2_5.max),
  },
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI]: {
    // Mini 已下架；保留旧按秒近似以免历史对账报错
    '480p': buildSparkHubRateTable(30, SPARK_HUB_DURATION_BOUNDS.max),
    '720p': buildSparkHubRateTable(60, SPARK_HUB_DURATION_BOUNDS.max),
    '1080p': buildSparkHubRateTable(120, SPARK_HUB_DURATION_BOUNDS.max),
  },
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST]: {
    '480p': buildSparkHubRateTable(SPARK_HUB_RATE_FAST, SPARK_HUB_DURATION_BOUNDS.max),
    '720p': buildSparkHubRateTable(SPARK_HUB_RATE_FAST, SPARK_HUB_DURATION_BOUNDS.max),
    '1080p': buildSparkHubRateTable(SPARK_HUB_RATE_FAST * 2, SPARK_HUB_DURATION_BOUNDS.max),
  },
  [SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0]: {
    '480p': buildSparkHubRateTable(SPARK_HUB_RATE_VIP_480, SPARK_HUB_DURATION_BOUNDS.max),
    '720p': buildSparkHubRateTable(SPARK_HUB_RATE_VIP_720, SPARK_HUB_DURATION_BOUNDS.max),
    '1080p': buildSparkHubRateTable(SPARK_HUB_RATE_VIP_1080, SPARK_HUB_DURATION_BOUNDS.max),
  },
}

export function isSparkHubProvider(provider?: string | null): boolean {
  const raw = String(provider || '').trim().toLowerCase()
  return raw === 'spark_hub' || raw === 'spark-hub' || raw === 'shanghaiopc'
}

export function normalizeSparkHubVideoModel(model?: string | null): SparkHubVideoModel {
  const raw = String(model || '').trim().toLowerCase()
  if ((SPARK_HUB_ENABLED_VIDEO_MODELS as readonly string[]).includes(raw)) {
    return raw as SparkHubVideoModel
  }
  if (raw.includes('2.5') || raw.includes('2_5') || raw.includes('seedance25')) {
    return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5
  }
  if (raw.includes('mini')) return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI
  if (raw.includes('fast')) return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST
  if (raw.includes('seedance') || raw.includes('pro') || raw === 'doubao_seedance_2') {
    return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0
  }
  return SPARK_HUB_DEFAULT_VIDEO_MODEL
}

export function isSparkHubVideoModel(model?: string | null): boolean {
  const raw = String(model || '').trim()
  if (!raw) return false
  if ((SPARK_HUB_ENABLED_VIDEO_MODELS as readonly string[]).includes(raw)) return true
  return /^doubao_seedance_/i.test(raw) || /^spark[_-]?hub/i.test(raw)
}

export function sparkHubVideoModelLabel(model?: string | null): string {
  const id = normalizeSparkHubVideoModel(model)
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5) return 'S 2.5'
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI) return 'S 2.0 Mini'
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST) return 'S 2.0 Fast'
  return 'S 2.0'
}

export function sparkHubVideoCreditAction(model?: string | null): string {
  const id = normalizeSparkHubVideoModel(model)
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5) return 'video.generate.spark_hub.seedance2_5'
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI) return 'video.generate.spark_hub.seedance2_mini'
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST) return 'video.generate.spark_hub.seedance2_fast'
  return 'video.generate.spark_hub.seedance2'
}

export function normalizeSparkHubAspectRatio(value?: string | null): string {
  const raw = String(value || '').trim()
  if ((SPARK_HUB_ASPECT_RATIOS as readonly string[]).includes(raw)) return raw
  return SPARK_HUB_DEFAULT_ASPECT_RATIO
}

export function normalizeSparkHubDuration(value?: number | null, model?: string | null): number {
  const bounds = sparkHubDurationBounds(model)
  const n = Math.round(Number(value ?? bounds.defaultSec))
  if (!Number.isFinite(n)) return bounds.defaultSec
  return Math.min(bounds.max, Math.max(bounds.min, n))
}

export function sparkHubResolutionsForModel(model?: string | null): readonly string[] {
  const id = normalizeSparkHubVideoModel(model)
  // Fast / Mini 上游通常最高 720p；2.0 / 2.5 开放 1080p 独立计价
  if (id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST || id === SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI) {
    return ['480p', '720p']
  }
  return SPARK_HUB_RESOLUTIONS
}

export function normalizeSparkHubResolution(value?: string | null, model?: string | null): string {
  const raw = String(value || '').trim().toLowerCase()
  const allowed = sparkHubResolutionsForModel(model)
  let normalized = raw
  if (raw === '1080' || raw === '1920x1080' || raw === 'fhd') normalized = '1080p'
  if (raw === '720' || raw === '1280x720' || raw === 'hd') normalized = '720p'
  if (raw === '480' || raw === '854x480' || raw === 'sd') normalized = '480p'
  if (raw === '2160p' || raw === '4k') normalized = '1080p'
  if (allowed.includes(normalized)) return normalized
  if (allowed.includes(SPARK_HUB_DEFAULT_RESOLUTION)) return SPARK_HUB_DEFAULT_RESOLUTION
  return allowed[0] || SPARK_HUB_DEFAULT_RESOLUTION
}

/**
 * SPARK_HUB_OFFICIAL_CREDITS 已是本站积分（1 元 = 100），不是上游积分。
 * 勿再乘 XINGYUEMENG_UPSTREAM_TO_USER_CREDIT_RATIO，否则会 ×10 多扣。
 */
export const SPARK_HUB_SITE_CREDITS_PER_YUAN = 100

export function lookupSparkHubUpstreamPoints(
  model?: string | null,
  resolution?: string | null,
  durationSec?: number | null,
): number {
  const id = normalizeSparkHubVideoModel(model)
  return lookupSiteCredits(
    id,
    normalizeSparkHubResolution(resolution, id),
    normalizeSparkHubDuration(durationSec, id),
  )
}

/** 通道10 估算用户应付成本（元）= 本站积分 / 100 */
export function resolveSparkHubUpstreamYuan(
  model?: string | null,
  duration?: number | null,
  resolution?: string | null,
): number {
  const credits = lookupSparkHubUpstreamPoints(model, resolution, duration)
  return Math.round((credits / SPARK_HUB_SITE_CREDITS_PER_YUAN) * 10000) / 10000
}

function lookupSiteCredits(modelId: string, resolution: string, durationSec: number): number {
  const pricingKey = SPARK_HUB_PRICING_MODEL_MAP[modelId]
    || SPARK_HUB_PRICING_MODEL_MAP[SPARK_HUB_DEFAULT_VIDEO_MODEL]!
  const byModel = SPARK_HUB_OFFICIAL_CREDITS[pricingKey]
    || SPARK_HUB_OFFICIAL_CREDITS[SPARK_HUB_DEFAULT_VIDEO_MODEL]!
  const byRes = byModel[resolution] || byModel['720p'] || byModel['480p']!
  const tableMax = SPARK_HUB_DURATION_BOUNDS.max
  if (durationSec <= tableMax && byRes[durationSec] != null) {
    return byRes[durationSec]!
  }
  if (durationSec > tableMax) {
    const atMax = byRes[tableMax]
    const atPrev = byRes[tableMax - 1]
    if (atMax != null && atPrev != null) {
      const delta = Math.max(1, atMax - atPrev)
      return atMax + delta * (durationSec - tableMax)
    }
  }
  return byRes[durationSec]
    ?? byRes[SPARK_HUB_DURATION_BOUNDS.defaultSec]
    ?? byRes[4]
    ?? 1
}

export function buildSparkHubCreditCostMatrix(model?: string | null): Record<string, Record<number, number>> {
  const id = normalizeSparkHubVideoModel(model)
  const bounds = sparkHubDurationBounds(id)
  const matrix: Record<string, Record<number, number>> = {}
  for (const res of sparkHubResolutionsForModel(id)) {
    const byDuration: Record<number, number> = {}
    for (let sec = bounds.min; sec <= bounds.max; sec++) {
      byDuration[sec] = Math.max(1, Math.round(lookupSiteCredits(id, res, sec)))
    }
    matrix[res] = byDuration
  }
  return matrix
}

export function resolveSparkHubUserCreditCost(
  model?: string | null,
  duration?: number | null,
  resolution?: string | null,
): number {
  const id = normalizeSparkHubVideoModel(model)
  const sec = normalizeSparkHubDuration(duration, id)
  const res = normalizeSparkHubResolution(resolution, id)
  return Math.max(1, Math.round(lookupSiteCredits(id, res, sec)))
}

/** 管理端展示用参考值（默认 5s / 480p） */
export const SPARK_HUB_SEEDANCE_2_5_CREDIT_REF = resolveSparkHubUserCreditCost(
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5,
  5,
  '480p',
)
export const SPARK_HUB_SEEDANCE_2_0_CREDIT_REF = resolveSparkHubUserCreditCost(
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0,
  5,
  '480p',
)
export const SPARK_HUB_SEEDANCE_2_0_FAST_CREDIT_REF = resolveSparkHubUserCreditCost(
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
  5,
  '480p',
)
export const SPARK_HUB_SEEDANCE_2_0_MINI_CREDIT_REF = resolveSparkHubUserCreditCost(
  SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_MINI,
  5,
  '480p',
)

/**
 * 参考样片常带版权配乐。这些业务关 generate_audio，
 * 避免上游 OutputAudioSensitiveContentDetected.PolicyViolation。
 */
export const SPARK_HUB_MUTE_AUDIO_STYLES = new Set(['wedding_film', 'viral_remake', 'long_repaint'])

export function sparkHubShouldGenerateAudio(style?: string | null): boolean {
  return !SPARK_HUB_MUTE_AUDIO_STYLES.has(String(style || '').trim())
}
