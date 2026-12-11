/**
 * 特价限量 / 特价通道2 的纯规则。
 * 落库在 services/special-offer-settings.ts，用户端不返回这套阶梯。
 */
import {
  BLOBDRAW_UPSTREAM_CREDIT_COST,
  BLOBDRAW_UPSTREAM_PER_SECOND_MODELS,
  BLOBDRAW_VIDEO_MODELS,
  blobdrawDurationSpec,
  blobdrawVideoModelLabel,
  matchStoredBlobdrawModel,
  normalizeBlobdrawDuration,
  normalizeBlobdrawVideoModel,
  type BlobdrawVideoModel,
} from './blobdraw.js'
import {
  LINGLU_ENABLED_VIDEO_MODELS,
  LINGLU_RETIRED_VIDEO_MODELS,
  LINGLU_VIDEO_MODELS,
  isLingluVideoModel,
  lingluVideoModelLabel,
  normalizeLingluVideoModel,
  type LingluVideoModel,
} from './linglu.js'

export const SPECIAL_OFFER_2_CREDIT_ACTION = 'video.generate.special2' as const
export const SPECIAL_OFFER_2_STYLE = 'offer:special2'
export const SPECIAL_OFFER_2_CHANNEL_PATH = '/videos/special-2'
export const SPECIAL_OFFER_2_CHANNEL_LABEL = '特价通道2'

export const SPECIAL_OFFER_HOLD_MAX_MINUTES = 180
export const SPECIAL_OFFER_DAILY_LIMIT_MAX = 100

export const SPECIAL_OFFER_MODEL_CHOICES: ReadonlyArray<{ id: LingluVideoModel, label: string }> = [
  { id: LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST, label: 'S 2.0 Fast 按条' },
  { id: LINGLU_VIDEO_MODELS.SEEDANCE_2_0, label: 'S 2.0 按条' },
  { id: LINGLU_VIDEO_MODELS.SEEDANCE_2_5_FLASH, label: 'S 2.5 F 按条' },
  { id: LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO, label: 'minimax-h3按条' },
  { id: LINGLU_VIDEO_MODELS.MINIMAX_H3, label: 'minimax-h3' },
  { id: LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU, label: 'minimax-h3 wudou' },
  { id: LINGLU_VIDEO_MODELS.WAN_3, label: 'wan-3' },
]

/** 存量策略里自动补上的新型号（避免已保存名单挡住新 SKU；已下线型号勿再 append） */
const SPECIAL_OFFER_AUTO_APPEND_MODELS: readonly LingluVideoModel[] = [
  LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO,
  LINGLU_VIDEO_MODELS.MINIMAX_H3,
  LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU,
  LINGLU_VIDEO_MODELS.WAN_3,
]

/** 清晰度由型号决定，这里只留给旧接口字段 */
export const SPECIAL_OFFER_RESOLUTION_CHOICES = ['480p', '720p', '768p', '1080p', '2k', '4k'] as const

/** 通道11 仍在售、且上游成本已知的型号 */
export const SPECIAL_OFFER_2_MODEL_CHOICES: ReadonlyArray<{
  id: BlobdrawVideoModel
  label: string
  perSecond: boolean
}> = [
  {
    id: BLOBDRAW_VIDEO_MODELS.SD25_BB_A,
    label: 'Seedance2.5-BB渠道A',
    perSecond: false,
  },
  {
    id: BLOBDRAW_VIDEO_MODELS.DD_2_5_3010,
    label: blobdrawVideoModelLabel(BLOBDRAW_VIDEO_MODELS.DD_2_5_3010),
    perSecond: false,
  },
  {
    id: BLOBDRAW_VIDEO_MODELS.MINIMAX_H3,
    label: blobdrawVideoModelLabel(BLOBDRAW_VIDEO_MODELS.MINIMAX_H3),
    perSecond: true,
  },
]

const SPECIAL_MODEL_IDS = new Set<string>(SPECIAL_OFFER_MODEL_CHOICES.map(item => item.id))
const SPECIAL2_MODEL_IDS = new Set<string>(SPECIAL_OFFER_2_MODEL_CHOICES.map(item => item.id))

export type SpecialOfferPolicy = {
  enabled: boolean
  daily_limit: number
  exhausted_message: string
  /** 第 1 条、第 2 条、第 3 条及以后：提交上游前额外等待的分钟数 */
  hold_minutes: number[]
  models: LingluVideoModel[]
  resolutions: string[]
  special2_enabled: boolean
  /** 相对上游成本的加价百分比，10 = 成本 × 1.10 */
  special2_markup_percent: number
  special2_models: BlobdrawVideoModel[]
}

export const DEFAULT_SPECIAL_OFFER_POLICY: SpecialOfferPolicy = {
  enabled: true,
  daily_limit: 8,
  exhausted_message: '通道资源紧张，明天再试',
  hold_minutes: [0, 10, 20],
  models: [
    LINGLU_VIDEO_MODELS.SEEDANCE_2_0_FAST,
    LINGLU_VIDEO_MODELS.SEEDANCE_2_0,
    LINGLU_VIDEO_MODELS.SEEDANCE_2_5_FLASH,
    LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO,
    LINGLU_VIDEO_MODELS.MINIMAX_H3,
    LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU,
    LINGLU_VIDEO_MODELS.WAN_3,
  ],
  resolutions: ['480p', '720p', '768p', '1080p', '2k', '4k'],
  special2_enabled: true,
  special2_markup_percent: 10,
  special2_models: [
    BLOBDRAW_VIDEO_MODELS.SD25_BB_A,
  ],
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(raw))
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function sanitizeMessage(raw: unknown, fallback: string): string {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return fallback
  return text.slice(0, 40)
}

export function sanitizeSpecialOfferPolicy(raw: unknown): SpecialOfferPolicy {
  const src = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const base = DEFAULT_SPECIAL_OFFER_POLICY
  const holdSrc = Array.isArray(src.hold_minutes) ? src.hold_minutes : base.hold_minutes
  const hold = holdSrc
    .slice(0, 6)
    .map(item => clampInt(item, 0, SPECIAL_OFFER_HOLD_MAX_MINUTES, 0))
  const retired = new Set<string>(LINGLU_RETIRED_VIDEO_MODELS)
  const enabledSet = new Set<string>(LINGLU_ENABLED_VIDEO_MODELS)
  const models = (Array.isArray(src.models) ? src.models : base.models)
    .map(item => {
      const raw = String(item || '').trim()
      if (!raw || !isLingluVideoModel(raw)) return ''
      return normalizeLingluVideoModel(raw)
    })
    .filter((id, index, arr): id is LingluVideoModel =>
      !!id
      && SPECIAL_MODEL_IDS.has(id)
      && enabledSet.has(id)
      && !retired.has(id)
      && arr.indexOf(id) === index)
  for (const id of SPECIAL_OFFER_AUTO_APPEND_MODELS) {
    if (SPECIAL_MODEL_IDS.has(id) && enabledSet.has(id) && !retired.has(id) && !models.includes(id)) {
      models.push(id)
    }
  }
  const resolutions = [...SPECIAL_OFFER_RESOLUTION_CHOICES]
  const special2Models = (Array.isArray(src.special2_models) ? src.special2_models : base.special2_models)
    .map(item => String(item || '').trim())
    .filter((id, index, arr): id is BlobdrawVideoModel => SPECIAL2_MODEL_IDS.has(id) && arr.indexOf(id) === index)
  return {
    enabled: src.enabled == null ? base.enabled : Boolean(src.enabled),
    daily_limit: clampInt(src.daily_limit, 1, SPECIAL_OFFER_DAILY_LIMIT_MAX, base.daily_limit),
    exhausted_message: sanitizeMessage(src.exhausted_message, base.exhausted_message),
    hold_minutes: hold.length ? hold : [...base.hold_minutes],
    models: models.length ? models : [...base.models],
    resolutions: resolutions.length ? resolutions : [...base.resolutions],
    special2_enabled: src.special2_enabled == null ? base.special2_enabled : Boolean(src.special2_enabled),
    special2_markup_percent: clampInt(src.special2_markup_percent, 0, 300, base.special2_markup_percent),
    special2_models: special2Models.length ? special2Models : [...base.special2_models],
  }
}

/** 今日已用条数（0 起）对应的提交前等待秒数 */
export function holdSecondsForUsageIndex(index: number, holdMinutes: readonly number[]): number {
  const steps = holdMinutes.length ? holdMinutes : DEFAULT_SPECIAL_OFFER_POLICY.hold_minutes
  const i = Math.max(0, Math.floor(Number(index) || 0))
  const minutes = i >= steps.length ? steps[steps.length - 1] : steps[i]
  const m = Number(minutes)
  if (!Number.isFinite(m) || m <= 0) return 0
  return Math.min(SPECIAL_OFFER_HOLD_MAX_MINUTES * 60, Math.round(m * 60))
}

export function isSpecialOfferModelAllowed(model: string | null | undefined, policy: SpecialOfferPolicy): boolean {
  const raw = String(model || '').trim()
  if (!isLingluVideoModel(raw)) return false
  return policy.models.includes(normalizeLingluVideoModel(raw))
}

export function isSpecialOffer2ModelAllowed(model: string | null | undefined, policy: SpecialOfferPolicy): boolean {
  const matched = matchStoredBlobdrawModel(String(model || ''))
  if (!matched) return false
  return policy.special2_models.includes(matched)
}

/**
 * 特价通道2：上游积分与本站积分同为 100 = 1 元。
 * 按条型号一口价；按秒型号 = 每秒上游积分 × 秒数。再乘 (1 + 加价%)。
 */
export function resolveSpecialOffer2UserCreditCost(
  model: string | null | undefined,
  duration: number | null | undefined,
  markupPercent: number,
): number {
  const id = normalizeBlobdrawVideoModel(model)
  const unit = BLOBDRAW_UPSTREAM_CREDIT_COST[id]
  if (!Number.isFinite(unit) || unit <= 0) return 0
  const sec = normalizeBlobdrawDuration(duration, id)
  const upstream = BLOBDRAW_UPSTREAM_PER_SECOND_MODELS.has(id) ? unit * sec : unit
  const ratio = 1 + (Number(markupPercent) || 0) / 100
  return Math.max(1, Math.round(upstream * ratio))
}

export function specialOffer2BillingUnit(model: string | null | undefined): 'second' | 'flat' {
  const id = normalizeBlobdrawVideoModel(model)
  return BLOBDRAW_UPSTREAM_PER_SECOND_MODELS.has(id) ? 'second' : 'flat'
}

export function specialOffer2PerSecondRate(model: string | null | undefined, markupPercent: number): number | null {
  const id = normalizeBlobdrawVideoModel(model)
  if (!BLOBDRAW_UPSTREAM_PER_SECOND_MODELS.has(id)) return null
  const unit = BLOBDRAW_UPSTREAM_CREDIT_COST[id]
  if (!Number.isFinite(unit) || unit <= 0) return null
  const ratio = 1 + (Number(markupPercent) || 0) / 100
  return Math.max(1, Math.round(unit * ratio))
}

export function specialOfferModelLabel(model: string): string {
  return lingluVideoModelLabel(model)
}

export function specialOffer2DurationSpec(model: string) {
  return blobdrawDurationSpec(normalizeBlobdrawVideoModel(model))
}
