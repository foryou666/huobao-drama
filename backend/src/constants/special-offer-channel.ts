/**
 * 特价通道：灵鹿视频。
 * Seedance 按条 = 上游 × 2；Magi 特价 = 上游 × 1.1。
 */
import {
  isLingluPerSecondModel,
  lingluBillingUnit,
  resolveLingluUserCreditCost,
} from './linglu.js'

export const SPECIAL_OFFER_CHANNEL_PATH = '/videos/special'
export const SPECIAL_OFFER_CHANNEL_LABEL = '活动通道'

/** 价目占位：最便宜的一条（S 2.0 Fast 按条，上游 1.5 元 × 2） */
export const SPECIAL_OFFER_CREDIT_PLACEHOLDER = 300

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

/** 活动通道扣费：按条一口价；Magi 按秒 = 秒价 × 时长。 */
export function resolveSpecialOfferUserCreditCost(
  model?: string | null,
  resolution?: string | null,
  duration?: number | null,
): number {
  return resolveLingluUserCreditCost(model, resolution, duration)
}

export function specialOfferBillingUnit(model?: string | null): 'second' | 'flat' {
  return isLingluPerSecondModel(model) || lingluBillingUnit(model) === 'per_second'
    ? 'second'
    : 'flat'
}
