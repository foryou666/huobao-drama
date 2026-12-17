/**
 * HappyWan 频道：灵鹿 happywan + preset=discount。
 * 刊例 = 上游 × 2；活动窗内：
 * - 基础/标准/高级：刊例再 ×0.8（限时八折）
 * - 超级：刊例再 ×0.375（约 0.09 元/秒起）
 * 提交门槛：基础会员及以上（管理员可越权提交，折扣仍按真实会员档，无档则刊例）。
 */
import {
  LINGLU_VIDEO_MODELS,
  lingluModelSpec,
  normalizeLingluDuration,
  normalizeLingluResolution,
  resolveLingluUserCreditCost,
  resolveLingluUserCreditCostPerSecond,
} from './linglu.js'
import type { Channel10MemberTier } from './channel10-membership.js'

export const HAPPYWAN_CHANNEL_PATH = '/videos/happywan'
export const HAPPYWAN_CHANNEL_LABEL = 'HappyWan'
export const HAPPYWAN_CHANNEL_ID = 'happywan' as const
export const HAPPYWAN_MODEL_ID = LINGLU_VIDEO_MODELS.HAPPYWAN
export const HAPPYWAN_CREDIT_ACTION = 'video.generate.happywan' as const
export const HAPPYWAN_PROMO_BADGE = '限时优惠'
export const HAPPYWAN_MIN_MEMBER_TIER: Channel10MemberTier = 'basic'

export const HAPPYWAN_TIER_RANK: Record<Channel10MemberTier, number> = {
  basic: 1,
  standard: 2,
  advanced: 3,
  super: 4,
}

/** 活动窗内分档限时折：相对刊例；对外只展示到账价 */
export const HAPPYWAN_PROMO = {
  enabled: true,
  /** 基础/标准/高级：刊例 ×0.8 → 480p 约 0.19 元/秒 */
  member_multiplier: 0.8,
  /** 超级：刊例 ×0.375 → 480p 约 0.09 元/秒 */
  super_multiplier: 0.375,
  starts_at: '2026-12-11T00:00:00.000Z',
  ends_at: '2027-01-15T15:59:59.000Z',
  member_tag: '会员限时再八折',
  super_tag: '超级版限时专享',
}

/** @deprecated 兼容旧引用；请用 HAPPYWAN_PROMO */
export const HAPPYWAN_SUPER_PROMO = {
  enabled: HAPPYWAN_PROMO.enabled,
  multiplier: HAPPYWAN_PROMO.super_multiplier,
  min_tier: 'super' as Channel10MemberTier,
  starts_at: HAPPYWAN_PROMO.starts_at,
  ends_at: HAPPYWAN_PROMO.ends_at,
  marketing_tag: HAPPYWAN_PROMO.super_tag,
}

export type HappyWanPromoKind = 'none' | 'member' | 'super'

/**
 * 对外营销文案（禁止写入内部定价策略 / 官网对标口径）。
 */
export const HAPPYWAN_MARKETING = {
  title: 'HappyWan 价格说明',
  badge: HAPPYWAN_PROMO_BADGE,
  banner: 'HappyWan 全新上线 · 会员最低约 0.09 元/秒 · 点击查看价格说明',
  highlight: '会员最低约 0.09 元/秒（超级版限时）；基础/标准/高级限时约 0.19 元/秒起',
  sections: [
    {
      heading: '适用对象',
      body: '本频道面向基础版及以上会员开放。未开通或已过期请先开通／续费，开通后即可按当前展示积分扣费生成。',
    },
    {
      heading: '限时秒价',
      body: '按秒计费，支持 480p / 720p / 1080p，时长 2–45 秒。活动期内基础/标准/高级在刊例上再享八折；超级版另有更低专属价。100 积分 = 1 元，提交前以页面显示积分为准。',
    },
    {
      heading: '超级版限时专享',
      body: '活动期内，超级版会员可享更低秒价：480p 约 0.09 元/秒，720p / 1080p 同步优惠。活动结束后各档恢复刊例价；具体截止时间以本页活动提示为准。',
    },
    {
      heading: '参考视频与其它说明',
      body: '若提交含参考视频，将按频道规则提高扣费（通常为对应秒价的 2 倍）。本频道优惠与其它通道活动相互独立，以本页与提交时扣费明细为准。',
    },
  ],
  price_table: {
    title: '各档会员秒价一览（无参考视频 · 限时）',
    note: '下表为活动期内提交时实扣参考价；有参考视频通常按对应秒价 ×2。活动结束后恢复刊例价。',
    columns: ['会员档位', '480p', '720p', '1080p', '说明'],
    rows: [
      ['基础版（限时）', '约 ¥0.19/秒', '约 ¥0.42/秒', '约 ¥0.77/秒', '刊例再八折'],
      ['标准版（限时）', '约 ¥0.19/秒', '约 ¥0.42/秒', '约 ¥0.77/秒', '刊例再八折'],
      ['高级版（限时）', '约 ¥0.19/秒', '约 ¥0.42/秒', '约 ¥0.77/秒', '刊例再八折'],
      ['超级版（限时）', '约 ¥0.09/秒', '约 ¥0.20/秒', '约 ¥0.36/秒', '限时专享'],
    ],
  },
}

function isTruthyFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true'
}

export function isHappyWanVideoRequest(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false
  const flag = body.happywan_offer ?? body.happywanOffer ?? body.happywan
  if (isTruthyFlag(flag)) return true
  return String(body.channel || '').trim().toLowerCase() === HAPPYWAN_CHANNEL_ID
    && String(body.model || '').trim().toLowerCase() === HAPPYWAN_MODEL_ID
}

export function requestHasReferenceVideo(body: Record<string, unknown> | null | undefined): boolean {
  if (!body || typeof body !== 'object') return false
  const contentRefs = Array.isArray(body.content_refs) ? body.content_refs : []
  if (contentRefs.some((ref: any) => String(ref?.type || '').toLowerCase() === 'video' && String(ref?.url || '').trim())) {
    return true
  }
  const urls = Array.isArray(body.reference_video_urls) ? body.reference_video_urls : []
  if (urls.some((u: unknown) => String(u || '').trim())) return true
  return !!String(body.video_url || body.reference_video_url || '').trim()
}

export function isHappyWanPromoActive(at = new Date()): boolean {
  if (!HAPPYWAN_PROMO.enabled) return false
  const t = at.getTime()
  if (!Number.isFinite(t)) return false
  const start = Date.parse(HAPPYWAN_PROMO.starts_at)
  const end = Date.parse(HAPPYWAN_PROMO.ends_at)
  if (Number.isFinite(start) && t < start) return false
  if (Number.isFinite(end) && t > end) return false
  return true
}

/** @deprecated 用 isHappyWanPromoActive */
export function isHappyWanSuperPromoActive(at = new Date()): boolean {
  return isHappyWanPromoActive(at)
}

/**
 * 按真实会员档位算折扣。管理员可越权提交，但**不**自动享受超会价；
 * 无有效会员档 → 刊例（none）。`isAdmin` 保留兼容旧调用，已忽略。
 */
export function resolveHappyWanPromoKind(
  tier?: Channel10MemberTier | null,
  _isAdmin = false,
  at = new Date(),
): HappyWanPromoKind {
  if (!isHappyWanPromoActive(at)) return 'none'
  if (!tier) return 'none'
  const rank = HAPPYWAN_TIER_RANK[tier] || 0
  if (rank >= HAPPYWAN_TIER_RANK.super) return 'super'
  if (rank >= HAPPYWAN_TIER_RANK.basic) return 'member'
  return 'none'
}

/** @deprecated 用 resolveHappyWanPromoKind === 'super' */
export function shouldApplyHappyWanSuperPromo(
  tier?: Channel10MemberTier | null,
  isAdmin = false,
  at = new Date(),
): boolean {
  return resolveHappyWanPromoKind(tier, isAdmin, at) === 'super'
}

function applyPromoCredits(listCredits: number, kind: HappyWanPromoKind): number {
  if (!(listCredits > 0)) return 0
  if (kind === 'super') {
    return Math.max(1, Math.round(listCredits * HAPPYWAN_PROMO.super_multiplier))
  }
  if (kind === 'member') {
    return Math.max(1, Math.round(listCredits * HAPPYWAN_PROMO.member_multiplier))
  }
  return listCredits
}

/** 刊例积分（上游×2 后的本站价；有参考视频×2） */
export function resolveHappyWanListCreditCost(
  resolution?: string | null,
  duration?: number | null,
  hasReferenceVideo = false,
): number {
  const base = resolveLingluUserCreditCost(HAPPYWAN_MODEL_ID, resolution, duration)
  if (!(base > 0)) return 0
  return hasReferenceVideo ? Math.max(1, Math.round(base * 2)) : base
}

export function resolveHappyWanListCreditCostPerSecond(
  resolution?: string | null,
  hasReferenceVideo = false,
): number | null {
  const base = resolveLingluUserCreditCostPerSecond(HAPPYWAN_MODEL_ID, resolution)
  if (base == null || !(base > 0)) return null
  return hasReferenceVideo ? Math.max(1, Math.round(base * 2)) : base
}

/** 用户实付积分：按档位限时折 */
export function resolveHappyWanUserCreditCost(
  resolution?: string | null,
  duration?: number | null,
  hasReferenceVideo = false,
  promoKind: HappyWanPromoKind | boolean = 'none',
): number {
  const list = resolveHappyWanListCreditCost(resolution, duration, hasReferenceVideo)
  if (!(list > 0)) return 0
  const kind: HappyWanPromoKind = typeof promoKind === 'boolean'
    ? (promoKind ? 'super' : 'none')
    : promoKind
  return applyPromoCredits(list, kind)
}

export function resolveHappyWanUserCreditCostPerSecond(
  resolution?: string | null,
  hasReferenceVideo = false,
  promoKind: HappyWanPromoKind | boolean = 'none',
): number | null {
  const list = resolveHappyWanListCreditCostPerSecond(resolution, hasReferenceVideo)
  if (list == null || !(list > 0)) return null
  const kind: HappyWanPromoKind = typeof promoKind === 'boolean'
    ? (promoKind ? 'super' : 'none')
    : promoKind
  return applyPromoCredits(list, kind)
}

export function happyWanBillingUnit(): 'second' {
  return 'second'
}

export function happyWanMembershipDeniedMessage(): string {
  return '基础版及以上会员可用'
}

export function happyWanModelSpec() {
  return lingluModelSpec(HAPPYWAN_MODEL_ID)
}

export function normalizeHappyWanResolution(resolution?: string | null) {
  return normalizeLingluResolution(HAPPYWAN_MODEL_ID, resolution)
}

export function normalizeHappyWanDuration(duration?: number | null) {
  return normalizeLingluDuration(HAPPYWAN_MODEL_ID, duration)
}
