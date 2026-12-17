/**
 * API 邀请用户：注册套装 + 专属价判定。
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  API_INVITE_ENABLED_CHANNELS,
  API_INVITE_RECHARGE_YUANS,
  API_INVITE_UPSTREAM_MARKUP,
  API_INVITE_WELCOME_CREDITS,
  isApiInviteSignupSource,
} from '../constants/api-invite.js'
import {
  resolveLingluUserCreditCost,
  resolveLingluUserCreditCostPerSecond,
} from '../constants/linglu.js'
import { HAPPYWAN_MODEL_ID } from '../constants/happywan-channel.js'
import { grantCredits } from './credits.js'
import { setUserEnabledVideoChannels } from './user-enabled-video-channels.js'
import { setUserCustomRechargeYuans } from './user-custom-recharge.js'
import { adminGrantChannel10Membership } from './channel10-membership.js'

export function getUserSignupSource(userId: number): string | null {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) return null
  const [row] = db.select({ signupSource: schema.users.signupSource })
    .from(schema.users)
    .where(eq(schema.users.id, uid))
    .all()
  return row?.signupSource ?? null
}

export function isApiInviteUser(userId?: number | null): boolean {
  if (userId == null) return false
  return isApiInviteSignupSource(getUserSignupSource(userId))
}

/** 活动通道 / Open API：API 用户专属价 = 上游 × 1.1 */
export function resolveApiInviteCreditCost(
  model?: string | null,
  resolution?: string | null,
  duration?: number | null,
): number {
  return resolveLingluUserCreditCost(model, resolution, duration, {
    markup: API_INVITE_UPSTREAM_MARKUP,
  })
}

export function resolveApiInviteCreditCostPerSecond(
  model?: string | null,
  resolution?: string | null,
): number | null {
  return resolveLingluUserCreditCostPerSecond(model, resolution, {
    markup: API_INVITE_UPSTREAM_MARKUP,
  })
}

/** HappyWan：上游 × 1.1；有参考视频仍 ×2；不走会员折 */
export function resolveApiInviteHappyWanCreditCost(
  resolution?: string | null,
  duration?: number | null,
  hasReferenceVideo = false,
): number {
  const base = resolveLingluUserCreditCost(HAPPYWAN_MODEL_ID, resolution, duration, {
    markup: API_INVITE_UPSTREAM_MARKUP,
  })
  if (!(base > 0)) return 0
  return hasReferenceVideo ? Math.max(1, Math.round(base * 2)) : base
}

export function resolveApiInviteHappyWanCreditCostPerSecond(
  resolution?: string | null,
  hasReferenceVideo = false,
): number | null {
  const base = resolveLingluUserCreditCostPerSecond(HAPPYWAN_MODEL_ID, resolution, {
    markup: API_INVITE_UPSTREAM_MARKUP,
  })
  if (base == null || !(base > 0)) return null
  return hasReferenceVideo ? Math.max(1, Math.round(base * 2)) : base
}

/** 注册后套装：通道、充值档、赠积分、赠基础会员（不送会员积分） */
export function provisionApiInviteUser(userId: number, operatorId?: number): void {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) return

  setUserEnabledVideoChannels(uid, [...API_INVITE_ENABLED_CHANNELS])
  setUserCustomRechargeYuans(uid, [...API_INVITE_RECHARGE_YUANS])

  try {
    grantCredits(
      uid,
      API_INVITE_WELCOME_CREDITS,
      operatorId && operatorId > 0 ? operatorId : uid,
      `API邀请注册赠送 ${API_INVITE_WELCOME_CREDITS} 积分`,
    )
  } catch { /* ignore */ }

  try {
    adminGrantChannel10Membership({
      userId: uid,
      tier: 'basic',
      days: 365,
      grantedBy: operatorId && operatorId > 0 ? operatorId : uid,
      grantCredits: false,
    })
  } catch { /* ignore */ }
}
