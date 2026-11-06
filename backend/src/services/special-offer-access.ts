import { eq } from 'drizzle-orm'
import { db, schema, sqlite } from '../db/index.js'
import { CREDIT_ACTIONS } from '../constants/credit-actions.js'
import { shanghaiDayRangeIso } from '../constants/special-offer-channel.js'
import { SPECIAL_OFFER_SIGNUP_SOURCE, specialChannelsForSignup } from '../constants/special-offer-invite.js'
import { holdSecondsForUsageIndex } from '../constants/special-offer-policy.js'
import { getSpecialOfferPolicy } from './special-offer-settings.js'
import { getUserEnabledVideoChannels } from './user-enabled-video-channels.js'

/** 已通过额度检查、尚未写入扣费记录的占用，避免并发把同一天打穿 */
const pendingSlots = new Map<number, number>()

function specialChannelsForUserId(userId: number): { special: boolean, special2: boolean } {
  const id = Number(userId)
  if (!Number.isFinite(id) || id <= 0) return { special: false, special2: false }
  const [row] = db.select({
    role: schema.users.role,
    signupSource: schema.users.signupSource,
  })
    .from(schema.users)
    .where(eq(schema.users.id, id))
    .all()
  return specialChannelsForSignup({
    role: row?.role,
    signupSource: row?.signupSource,
    enabledChannels: getUserEnabledVideoChannels(id),
  })
}

export function userCanSeeSpecialOffer(userId: number): boolean {
  return specialChannelsForUserId(userId).special
}

export function userCanUseSpecialOffer2(userId: number): boolean {
  return specialChannelsForUserId(userId).special2
}

/** 专用注册链接进来的新用户。管理员不算这一组，避免把后台账号的充值档一起改掉。 */
export function userIsSpecialInviteMember(userId: number): boolean {
  const id = Number(userId)
  if (!Number.isFinite(id) || id <= 0) return false
  const [row] = db.select({
    role: schema.users.role,
    signupSource: schema.users.signupSource,
  })
    .from(schema.users)
    .where(eq(schema.users.id, id))
    .all()
  if (String(row?.role || '') === 'admin') return false
  return String(row?.signupSource || '') === SPECIAL_OFFER_SIGNUP_SOURCE
}

/** 今日未退款的特价扣费次数（北京时间自然日）。取消/失败退款不占名额。 */
export function countSpecialOfferChargesToday(userId: number, now = new Date()): number {
  const id = Number(userId)
  if (!Number.isFinite(id) || id <= 0) return 0
  const { startIso, endIso } = shanghaiDayRangeIso(now)
  const row = sqlite.prepare(`
    SELECT COUNT(*) AS n
    FROM credit_transactions c
    WHERE c.user_id = ?
      AND c.action = ?
      AND c.type = 'charge'
      AND c.created_at >= ?
      AND c.created_at < ?
      AND NOT EXISTS (
        SELECT 1 FROM credit_transactions r
        WHERE r.type = 'refund'
          AND r.user_id = c.user_id
          AND CAST(json_extract(r.metadata, '$.charge_tx_id') AS INTEGER) = c.id
      )
  `).get(id, CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL, startIso, endIso) as { n: number } | undefined
  return Number(row?.n || 0)
}

export function specialOfferDailyRemaining(userId: number, now = new Date()): number {
  const limit = getSpecialOfferPolicy().daily_limit
  const pending = pendingSlots.get(Number(userId)) || 0
  return Math.max(0, limit - countSpecialOfferChargesToday(userId, now) - pending)
}

export function reserveSpecialOfferSlot(userId: number):
  | { ok: true, index: number, holdSeconds: number }
  | { ok: false, message: string } {
  const id = Number(userId)
  const policy = getSpecialOfferPolicy()
  const pending = pendingSlots.get(id) || 0
  const used = countSpecialOfferChargesToday(id) + pending
  if (used >= policy.daily_limit) {
    return { ok: false, message: policy.exhausted_message }
  }
  pendingSlots.set(id, pending + 1)
  return {
    ok: true,
    index: used,
    holdSeconds: holdSecondsForUsageIndex(used, policy.hold_minutes),
  }
}

export function releaseSpecialOfferSlot(userId: number) {
  const id = Number(userId)
  const n = (pendingSlots.get(id) || 0) - 1
  if (n <= 0) pendingSlots.delete(id)
  else pendingSlots.set(id, n)
}
