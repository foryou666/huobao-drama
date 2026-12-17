import { findLingluVideoConfigRow } from '../services/linglu-keys.js'
import {
  HAPPYWAN_CHANNEL_LABEL,
  HAPPYWAN_MARKETING,
  HAPPYWAN_MODEL_ID,
  HAPPYWAN_PROMO,
  HAPPYWAN_PROMO_BADGE,
  happyWanModelSpec,
  isHappyWanPromoActive,
  resolveHappyWanListCreditCostPerSecond,
  resolveHappyWanPromoKind,
  resolveHappyWanUserCreditCost,
  resolveHappyWanUserCreditCostPerSecond,
  type HappyWanPromoKind,
} from '../constants/happywan-channel.js'
import type { Channel10MemberTier } from '../constants/channel10-membership.js'
import { getActiveChannel10Membership } from '../services/channel10-membership.js'
import {
  isApiInviteUser,
  resolveApiInviteHappyWanCreditCost,
  resolveApiInviteHappyWanCreditCostPerSecond,
} from '../services/api-invite.js'
import { API_INVITE_UPSTREAM_MARKUP } from '../constants/api-invite.js'

function buildMatrix(promoKind: HappyWanPromoKind) {
  const spec = happyWanModelSpec()
  const costs: Record<string, number> = {}
  const matrix: Record<string, Record<number, number>> = {}
  const perSecondByRes: Record<string, number> = {}
  for (const res of spec.resolutions) {
    const perSec = resolveHappyWanUserCreditCostPerSecond(res, false, promoKind) || 0
    perSecondByRes[res] = perSec
    costs[res] = perSec
    const byDuration: Record<number, number> = {}
    for (const sec of spec.seconds) {
      byDuration[sec] = resolveHappyWanUserCreditCost(res, sec, false, promoKind)
    }
    matrix[res] = byDuration
  }
  return { spec, costs, matrix, perSecondByRes }
}

function yuanText(promoKind: HappyWanPromoKind) {
  const spec = happyWanModelSpec()
  return spec.resolutions
    .map((res) => {
      const credits = resolveHappyWanUserCreditCostPerSecond(res, false, promoKind) || 0
      return `${res} 约 ${(credits / 100).toFixed(2)} 元/秒`
    })
    .join(' / ')
}

export function getHappyWanVideoOptionsPayload(opts?: {
  userId?: number | null
  isAdmin?: boolean
}) {
  const configId = findLingluVideoConfigRow()?.id ?? null
  const apiPricing = opts?.userId != null && isApiInviteUser(opts.userId)
  const mem = opts?.userId ? getActiveChannel10Membership(opts.userId) : null
  const tier = (mem?.tier || null) as Channel10MemberTier | null
  // API 用户固定上游+10%，不走会员折
  const promoKind: HappyWanPromoKind = apiPricing
    ? 'none'
    : resolveHappyWanPromoKind(tier, !!opts?.isAdmin)
  const promoActive = isHappyWanPromoActive()

  const listBuilt = buildMatrix('none')
  const spec = happyWanModelSpec()

  let costs: Record<string, number> = {}
  let matrix: Record<string, Record<number, number>> = {}
  let perSecondByRes: Record<string, number> = {}
  let defaultCost: number

  if (apiPricing) {
    for (const res of spec.resolutions) {
      const perSec = resolveApiInviteHappyWanCreditCostPerSecond(res, false) || 0
      perSecondByRes[res] = perSec
      costs[res] = perSec
      const byDuration: Record<number, number> = {}
      for (const sec of spec.seconds) {
        byDuration[sec] = resolveApiInviteHappyWanCreditCost(res, sec, false)
      }
      matrix[res] = byDuration
    }
    defaultCost = resolveApiInviteHappyWanCreditCost(
      spec.defaultResolution,
      spec.defaultSeconds,
      false,
    )
  } else {
    const userBuilt = buildMatrix(promoKind)
    costs = userBuilt.costs
    matrix = userBuilt.matrix
    perSecondByRes = userBuilt.perSecondByRes
    defaultCost = resolveHappyWanUserCreditCost(
      spec.defaultResolution,
      spec.defaultSeconds,
      false,
      promoKind,
    )
  }

  const listDefaultPerSec = resolveHappyWanListCreditCostPerSecond(spec.defaultResolution) || 0
  const memberDefaultPerSec = resolveHappyWanUserCreditCostPerSecond(spec.defaultResolution, false, 'member') || 0
  const superDefaultPerSec = resolveHappyWanUserCreditCostPerSecond(spec.defaultResolution, false, 'super') || 0

  const listYuanText = yuanText('none')
  const memberYuanText = yuanText('member')
  const superYuanText = yuanText('super')
  const apiYuanText = apiPricing
    ? spec.resolutions
      .map((res) => {
        const credits = resolveApiInviteHappyWanCreditCostPerSecond(res, false) || 0
        return `${res} 约 ${(credits / 100).toFixed(2)} 元/秒`
      })
      .join(' / ')
    : ''

  let description = `${spec.label} · 刊例 ${listYuanText}`
  if (apiPricing) description = `${spec.label} · API专属·上游+10% ${apiYuanText}`
  else if (promoKind === 'super') description = `${spec.label} · 超级版限时价 ${superYuanText}`
  else if (promoKind === 'member') description = `${spec.label} · 会员限时八折 ${memberYuanText}`
  else if (promoActive) description = `${spec.label} · 刊例 ${listYuanText}｜会员限时约 ${(memberDefaultPerSec / 100).toFixed(2)} 元/秒起`

  const model = {
    id: HAPPYWAN_MODEL_ID,
    label: spec.label,
    billing_unit: 'second' as const,
    credit_cost: defaultCost,
    credit_cost_flat: null,
    credit_cost_per_second: perSecondByRes[spec.defaultResolution] || null,
    credit_cost_480p: costs['480p'] ?? null,
    credit_cost_720p: costs['720p'] ?? null,
    credit_cost_1080p: costs['1080p'] ?? null,
    credit_cost_matrix: matrix,
    credit_cost_matrix_list: listBuilt.matrix,
    duration_min: spec.seconds[0],
    duration_max: spec.seconds[spec.seconds.length - 1],
    duration_default: spec.defaultSeconds,
    duration_options: [...spec.seconds],
    resolutions: [...spec.resolutions],
    default_resolution: spec.defaultResolution,
    aspect_ratios: [...spec.aspects],
    default_aspect_ratio: spec.defaultAspect,
    image_required: spec.imageRequired,
    ref_limits: { ...spec.refLimits },
    promo_badge: apiPricing ? 'API专属·上游+10%' : HAPPYWAN_PROMO_BADGE,
    description,
    default_option: true,
  }

  return {
    happywan_offer: true,
    provider: 'linglu',
    channel_label: HAPPYWAN_CHANNEL_LABEL,
    promo_badge: apiPricing ? 'API专属·上游+10%' : HAPPYWAN_PROMO_BADGE,
    config_id: configId,
    default_model: HAPPYWAN_MODEL_ID,
    billing_unit: 'second' as const,
    models: [model],
    member_gate: apiPricing ? null : 'basic',
    member_gate_message: apiPricing ? null : '基础版及以上会员可用',
    api_invite_pricing: apiPricing,
    api_invite_markup: apiPricing ? API_INVITE_UPSTREAM_MARKUP : null,
    list_price_note: apiPricing ? apiYuanText : listYuanText,
    promo_kind: promoKind,
    member_promo: {
      active: promoActive && !apiPricing,
      applied_to_you: !apiPricing && promoKind === 'member',
      tag: HAPPYWAN_PROMO.member_tag,
      ends_at: HAPPYWAN_PROMO.ends_at,
      price_note: memberYuanText,
      credit_cost_per_second_480p: memberDefaultPerSec,
      list_credit_cost_per_second_480p: listDefaultPerSec,
    },
    super_promo: {
      active: promoActive && !apiPricing,
      applied_to_you: !apiPricing && promoKind === 'super',
      tag: HAPPYWAN_PROMO.super_tag,
      ends_at: HAPPYWAN_PROMO.ends_at,
      price_note: superYuanText,
      credit_cost_per_second_480p: superDefaultPerSec,
      list_credit_cost_per_second_480p: listDefaultPerSec,
    },
    marketing: HAPPYWAN_MARKETING,
  }
}
