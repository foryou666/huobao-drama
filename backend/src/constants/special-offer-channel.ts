/**
 * 特价通道：复用通道10（spark_hub）上游能力，统一按 0.19 元/秒计费。
 * 对本站：1 元 = 100 积分 → 19 积分/秒 × 时长。
 */
import {
  normalizeSparkHubDuration,
  sparkHubDurationBounds,
  sparkHubResolutionsForModel,
  SPARK_HUB_DEFAULT_VIDEO_MODEL,
} from './spark-hub.js'

export const SPECIAL_OFFER_CHANNEL_PATH = '/videos/special'
export const SPECIAL_OFFER_CHANNEL_LABEL = '特价通道'

/** 对外标价：0.19 元/秒 */
export const SPECIAL_OFFER_YUAN_PER_SECOND = 0.19
/** 本站积分/秒（1 元 = 100 积分；避免与 credit-actions 循环依赖故写死） */
export const SPECIAL_OFFER_CREDITS_PER_SECOND = 19

export const SPECIAL_OFFER_CREDIT_ACTION = 'video.generate.special' as const

/** 仅此时间（北京时间）及之后注册的用户可见 */
export const SPECIAL_OFFER_VISIBLE_FROM_ISO = '2026-10-16T00:00:00+08:00'
/** 默认值；实际限额与文案在后台「特价限量」里改 */
export const SPECIAL_OFFER_DAILY_LIMIT = 8
export const SPECIAL_OFFER_DAILY_LIMIT_MESSAGE = '通道资源紧张，明天再试'

/** 历史口径：2026-10-16 起注册即可见特价。现已改为专用注册链接，不要再拿这个函数放行。 */
export function canSeeSpecialOfferByCreatedAt(createdAt?: string | null): boolean {
  const ms = Date.parse(String(createdAt || ''))
  if (!Number.isFinite(ms)) return false
  return ms >= Date.parse(SPECIAL_OFFER_VISIBLE_FROM_ISO)
}

/** 北京时间自然日的 UTC 起止（ISO） */
export function shanghaiDayRangeIso(now = new Date()): { startIso: string; endIso: string } {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
  const start = new Date(`${day}T00:00:00+08:00`)
  return {
    startIso: start.toISOString(),
    endIso: new Date(start.getTime() + 86_400_000).toISOString(),
  }
}

function isTruthyFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true'
}

export function isSpecialOfferVideoRequest(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false
  if (isSpecialOffer2VideoRequest(body)) return false
  const flag = body.special_offer ?? body.teijia ?? body.specialOffer
  return isTruthyFlag(flag)
}

export function isSpecialOffer2VideoRequest(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false
  const flag = body.special_offer_2 ?? body.teijia2 ?? body.specialOffer2
  return isTruthyFlag(flag)
}

/** 特价通道一口扣费：积分 = 秒数 × 19（与模型/分辨率无关） */
export function resolveSpecialOfferUserCreditCost(
  duration?: number | null,
  model?: string | null,
): number {
  const sec = normalizeSparkHubDuration(duration, model || SPARK_HUB_DEFAULT_VIDEO_MODEL)
  return Math.max(1, Math.round(sec * SPECIAL_OFFER_CREDITS_PER_SECOND))
}

/** 构建展示用矩阵：各分辨率同价（按秒 × 时长） */
export function buildSpecialOfferCreditCostMatrix(
  model?: string | null,
): Record<string, Record<number, number>> {
  const id = model || SPARK_HUB_DEFAULT_VIDEO_MODEL
  const bounds = sparkHubDurationBounds(id)
  const matrix: Record<string, Record<number, number>> = {}
  for (const res of sparkHubResolutionsForModel(id)) {
    const byDuration: Record<number, number> = {}
    for (let sec = bounds.min; sec <= bounds.max; sec++) {
      byDuration[sec] = resolveSpecialOfferUserCreditCost(sec, id)
    }
    matrix[res] = byDuration
  }
  return matrix
}
