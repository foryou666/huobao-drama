/**
 * 通道10 会员状态 + 限时消耗折。
 * 存储于 app_meta；计费通过 user-channel-discounts 合并倍率。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { now } from '../utils/response.js'
import { MEMBERSHIP_MONTHLY_GRANT_INTERVAL_DAYS } from '../constants/credit-validity.js'
import {
  CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
  CHANNEL10_MEMBER_TIER_LABELS,
  CHANNEL10_MEMBERSHIP_CHANNEL_ID,
  CHANNEL10_MEMBERSHIP_PAGE_COPY,
  CHANNEL10_PROMO_DEFAULT_MULTIPLIER,
  CHANNEL10_PROMO_MULTIPLIER_FLOOR,
  findChannel10MembershipPackage,
  listChannel10MembershipPackages,
  type Channel10MemberTier,
  type Channel10MembershipPackage,
} from '../constants/channel10-membership.js'
import { grantMembershipMonthlyCredits } from './credits.js'
import { logTaskProgress, logTaskWarn } from '../utils/task-logger.js'

export const CHANNEL10_MEMBERSHIP_USERS_META_KEY = 'channel10_membership_users_v1'
export const CHANNEL10_MEMBERSHIP_PROMO_META_KEY = 'channel10_membership_promo_v1'

export type Channel10MembershipRecord = {
  tier: Channel10MemberTier
  package_id: string | null
  member_multiplier: number
  starts_at: string
  expires_at: string
  source: 'payment' | 'admin' | 'system'
  order_no?: string | null
  paid_yuan?: number | null
  granted_by?: number | null
  /** 最近一次会员月赠发放时间（ISO） */
  last_monthly_grant_at?: string | null
  /**
   * 管理员赠送会员且不送积分时为 true：
   * 开通当下与后续月赠 worker 均不再发会员积分。
   */
  credits_disabled?: boolean
  updated_at: string
}

export type Channel10MembershipPromoConfig = {
  /** 是否启用限时消耗折（关闭时会员仅享常驻倍率） */
  enabled: boolean
  /** 实付倍率，如 0.4 = 四折 */
  multiplier: number
  /** ISO 开始；空=enabled 后立即生效 */
  starts_at: string | null
  /** ISO 结束；空=不自动结束（仍依赖 enabled） */
  ends_at: string | null
  note: string
  updated_at: string
}

type UserStore = Record<string, Channel10MembershipRecord>

function clampMultiplier(raw: unknown, fallback: number): number {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0 || n > 1) return fallback
  return Math.round(n * 10000) / 10000
}

function readUserStore(): UserStore {
  try {
    const raw = getAppMeta(CHANNEL10_MEMBERSHIP_USERS_META_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as UserStore
  } catch {
    return {}
  }
}

function writeUserStore(store: UserStore) {
  setAppMeta(CHANNEL10_MEMBERSHIP_USERS_META_KEY, JSON.stringify(store))
}

function defaultPromo(): Channel10MembershipPromoConfig {
  return {
    enabled: false,
    multiplier: CHANNEL10_PROMO_DEFAULT_MULTIPLIER,
    starts_at: null,
    ends_at: null,
    note: '限时消耗折扣仅会员生效；非会员与活动通道价格不变。活动须标注起止时间。',
    updated_at: now(),
  }
}

export function getChannel10MembershipPromoConfig(): Channel10MembershipPromoConfig {
  try {
    const raw = getAppMeta(CHANNEL10_MEMBERSHIP_PROMO_META_KEY)
    if (!raw) return defaultPromo()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return defaultPromo()
    const base = defaultPromo()
    return {
      enabled: Boolean(parsed.enabled),
      multiplier: clampMultiplier(parsed.multiplier, base.multiplier),
      starts_at: parsed.starts_at ? String(parsed.starts_at) : null,
      ends_at: parsed.ends_at ? String(parsed.ends_at) : null,
      note: parsed.note != null ? String(parsed.note) : base.note,
      updated_at: parsed.updated_at ? String(parsed.updated_at) : base.updated_at,
    }
  } catch {
    return defaultPromo()
  }
}

export function setChannel10MembershipPromoConfig(input: {
  enabled?: boolean
  multiplier?: number
  starts_at?: string | null
  ends_at?: string | null
  note?: string | null
}): Channel10MembershipPromoConfig {
  const cur = getChannel10MembershipPromoConfig()
  let multiplier = cur.multiplier
  if (input.multiplier !== undefined) {
    const next = clampMultiplier(input.multiplier, cur.multiplier)
    if (next < CHANNEL10_PROMO_MULTIPLIER_FLOOR) {
      throw new Error(`活动折扣不能低于 ${CHANNEL10_PROMO_MULTIPLIER_FLOOR}（防止压过特价通道体感）`)
    }
    multiplier = next
  }
  const next: Channel10MembershipPromoConfig = {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : cur.enabled,
    multiplier,
    starts_at: input.starts_at !== undefined
      ? (input.starts_at ? String(input.starts_at) : null)
      : cur.starts_at,
    ends_at: input.ends_at !== undefined
      ? (input.ends_at ? String(input.ends_at) : null)
      : cur.ends_at,
    note: input.note !== undefined ? String(input.note || '') : cur.note,
    updated_at: now(),
  }
  if (next.starts_at && next.ends_at) {
    const a = Date.parse(next.starts_at)
    const b = Date.parse(next.ends_at)
    if (Number.isFinite(a) && Number.isFinite(b) && b <= a) {
      throw new Error('活动结束时间必须晚于开始时间')
    }
  }
  setAppMeta(CHANNEL10_MEMBERSHIP_PROMO_META_KEY, JSON.stringify(next))
  return next
}

/** 当前是否处于限时消耗折窗口 */
export function isChannel10PromoActive(at = new Date()): boolean {
  const cfg = getChannel10MembershipPromoConfig()
  if (!cfg.enabled) return false
  const ms = at.getTime()
  if (cfg.starts_at) {
    const start = Date.parse(cfg.starts_at)
    if (Number.isFinite(start) && ms < start) return false
  }
  if (cfg.ends_at) {
    const end = Date.parse(cfg.ends_at)
    if (Number.isFinite(end) && ms >= end) return false
  }
  return true
}

function isExpired(expiresAt: string, at = new Date()): boolean {
  const end = Date.parse(expiresAt)
  if (!Number.isFinite(end)) return true
  return at.getTime() >= end
}

export function getChannel10MembershipRecord(userId?: number | null): Channel10MembershipRecord | null {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) return null
  const row = readUserStore()[String(uid)]
  if (!row || typeof row !== 'object') return null
  return row
}

export function getActiveChannel10Membership(userId?: number | null, at = new Date()): Channel10MembershipRecord | null {
  const row = getChannel10MembershipRecord(userId)
  if (!row) return null
  if (isExpired(row.expires_at, at)) return null
  return row
}

export function isChannel10Member(userId?: number | null, at = new Date()): boolean {
  return !!getActiveChannel10Membership(userId, at)
}

/**
 * 通道10 会员侧倍率（不含管理员个人折扣）。
 * 非会员 → 1；会员无活动 → 常驻倍率；会员+活动窗 → 活动倍率。
 */
export function getChannel10MembershipDiscountMultiplier(
  userId?: number | null,
  at = new Date(),
): number {
  const mem = getActiveChannel10Membership(userId, at)
  if (!mem) return 1
  if (isChannel10PromoActive(at)) {
    return clampMultiplier(
      getChannel10MembershipPromoConfig().multiplier,
      CHANNEL10_PROMO_DEFAULT_MULTIPLIER,
    )
  }
  return clampMultiplier(mem.member_multiplier, CHANNEL10_MEMBER_DEFAULT_MULTIPLIER)
}

function addDaysIso(fromIso: string, days: number): string {
  const start = Date.parse(fromIso)
  const base = Number.isFinite(start) ? start : Date.now()
  return new Date(base + Math.max(1, Math.floor(days)) * 86_400_000).toISOString()
}

export function activateChannel10Membership(params: {
  userId: number
  pkg: Channel10MembershipPackage
  source: 'payment' | 'admin' | 'system'
  orderNo?: string | null
  paidYuan?: number | null
  grantedBy?: number | null
  /** 从该时间起算；若当前未过期则顺延 */
  extendFromActive?: boolean
  /** 禁用会员积分（开通赠送 + 月赠）；支付开通强制 false */
  creditsDisabled?: boolean
}): Channel10MembershipRecord {
  const uid = Math.floor(Number(params.userId))
  if (!Number.isFinite(uid) || uid <= 0) throw new Error('无效用户')

  const store = readUserStore()
  const prev = store[String(uid)]
  const ts = now()
  const creditsDisabled = params.source === 'payment'
    ? false
    : (params.creditsDisabled != null
      ? !!params.creditsDisabled
      : !!prev?.credits_disabled)
  let startsAt = ts
  if (params.extendFromActive !== false && prev && !isExpired(prev.expires_at)) {
    startsAt = prev.starts_at || ts
    const extended = addDaysIso(prev.expires_at, params.pkg.days)
    const next: Channel10MembershipRecord = {
      tier: params.pkg.tier,
      package_id: params.pkg.id,
      member_multiplier: clampMultiplier(params.pkg.memberMultiplier, CHANNEL10_MEMBER_DEFAULT_MULTIPLIER),
      starts_at: startsAt,
      expires_at: extended,
      source: params.source,
      order_no: params.orderNo ?? prev.order_no ?? null,
      paid_yuan: params.paidYuan ?? prev.paid_yuan ?? null,
      granted_by: params.grantedBy ?? prev.granted_by ?? null,
      last_monthly_grant_at: prev.last_monthly_grant_at ?? null,
      credits_disabled: creditsDisabled,
      updated_at: ts,
    }
    store[String(uid)] = next
    writeUserStore(store)
    return next
  }

  const next: Channel10MembershipRecord = {
    tier: params.pkg.tier,
    package_id: params.pkg.id,
    member_multiplier: clampMultiplier(params.pkg.memberMultiplier, CHANNEL10_MEMBER_DEFAULT_MULTIPLIER),
    starts_at: ts,
    expires_at: addDaysIso(ts, params.pkg.days),
    source: params.source,
    order_no: params.orderNo ?? null,
    paid_yuan: params.paidYuan ?? null,
    granted_by: params.grantedBy ?? null,
    last_monthly_grant_at: prev?.last_monthly_grant_at ?? null,
    credits_disabled: creditsDisabled,
    updated_at: ts,
  }
  store[String(uid)] = next
  writeUserStore(store)
  return next
}

/** 支付成功后开通（幂等：同 order_no 不重复顺延） */
export function activateChannel10MembershipFromPayment(params: {
  userId: number
  packageId: string
  orderNo: string
  paidYuan: number
}): Channel10MembershipRecord | null {
  const pkg = findChannel10MembershipPackage(params.packageId)
  if (!pkg) return null
  const existing = getChannel10MembershipRecord(params.userId)
  if (existing?.order_no && existing.order_no === params.orderNo) {
    return existing
  }
  return activateChannel10Membership({
    userId: params.userId,
    pkg,
    source: 'payment',
    orderNo: params.orderNo,
    paidYuan: params.paidYuan,
    extendFromActive: true,
  })
}

export function adminGrantChannel10Membership(params: {
  userId: number
  packageId?: string | null
  tier?: Channel10MemberTier | null
  days?: number | null
  grantedBy: number
  /**
   * 是否发放会员积分（开通当下月赠）。
   * 默认 false：只送会员身份，不送积分，且后续月赠也不发。
   */
  grantCredits?: boolean
}): Channel10MembershipRecord {
  let pkg = params.packageId ? findChannel10MembershipPackage(params.packageId) : null
  if (!pkg && params.tier) {
    pkg = listChannel10MembershipPackages().find((p) => p.tier === params.tier) || null
  }
  if (!pkg) {
    pkg = findChannel10MembershipPackage('ch10_m_adv_y') || listChannel10MembershipPackages()[0]!
  }
  const days = params.days != null && Number(params.days) > 0
    ? Math.floor(Number(params.days))
    : pkg.days
  const grantCredits = params.grantCredits === true
  const effective: Channel10MembershipPackage = { ...pkg, days }
  const record = activateChannel10Membership({
    userId: params.userId,
    pkg: effective,
    source: 'admin',
    grantedBy: params.grantedBy,
    extendFromActive: true,
    creditsDisabled: !grantCredits,
  })
  if (grantCredits) {
    try {
      grantChannel10MembershipMonthlyIfDue(params.userId, { reason: 'admin_grant' })
    } catch (err: any) {
      logTaskWarn('Channel10Membership', 'admin-monthly-grant-failed', {
        userId: params.userId,
        error: err?.message || String(err),
      })
    }
  }
  return getChannel10MembershipRecord(params.userId) || record
}

/**
 * 会员仍有效且到发放间隔时，发放当月订阅积分（30 天有效）。
 * force=true 时忽略间隔（仍走 periodKey 幂等）。
 */
export function grantChannel10MembershipMonthlyIfDue(
  userId: number,
  opts: { reason?: string; force?: boolean } = {},
): { granted: boolean; amount: number; balance?: number; message?: string } {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) {
    return { granted: false, amount: 0, message: '无效用户' }
  }
  const mem = getActiveChannel10Membership(uid)
  if (!mem) return { granted: false, amount: 0, message: '非有效会员' }
  if (mem.credits_disabled) {
    return { granted: false, amount: 0, message: '该会员为赠送档（不发积分）' }
  }

  const pkg = mem.package_id
    ? findChannel10MembershipPackage(mem.package_id)
    : listChannel10MembershipPackages().find((p) => p.tier === mem.tier) || null
  const amount = Math.max(0, Math.floor(pkg?.monthlyCredits || 0))
  if (amount <= 0) return { granted: false, amount: 0, message: '套餐月赠为 0' }

  const ts = now()
  const last = mem.last_monthly_grant_at ? Date.parse(mem.last_monthly_grant_at) : NaN
  if (!opts.force && Number.isFinite(last)) {
    const elapsedMs = Date.parse(ts) - last
    const needMs = MEMBERSHIP_MONTHLY_GRANT_INTERVAL_DAYS * 86_400_000
    if (elapsedMs < needMs) {
      return { granted: false, amount, message: '未到下一次月赠' }
    }
  }

  const periodKey = `${uid}:${mem.package_id || mem.tier}:${Number.isFinite(last) ? mem.last_monthly_grant_at : 'first'}:${ts.slice(0, 10)}`
  const result = grantMembershipMonthlyCredits(uid, amount, {
    periodKey,
    packageId: mem.package_id,
    tier: mem.tier,
    reason: opts.reason || 'monthly',
  })
  if (!result.ok) {
    return { granted: false, amount, message: result.message || '发放失败' }
  }

  const store = readUserStore()
  const cur = store[String(uid)]
  if (cur) {
    store[String(uid)] = {
      ...cur,
      last_monthly_grant_at: ts,
      updated_at: ts,
    }
    writeUserStore(store)
  }
  return { granted: true, amount, balance: result.balance }
}

/** 扫描全部有效会员，到点发放月赠 */
export function runChannel10MembershipMonthlyGrants(limit = 500): { checked: number; granted: number; credits: number } {
  const store = readUserStore()
  const entries = Object.entries(store)
  let checked = 0
  let granted = 0
  let credits = 0
  for (const [uidStr, row] of entries) {
    if (checked >= limit) break
    const uid = Math.floor(Number(uidStr))
    if (!Number.isFinite(uid) || uid <= 0) continue
    if (!row || isExpired(row.expires_at)) continue
    checked += 1
    try {
      const res = grantChannel10MembershipMonthlyIfDue(uid, { reason: 'cron' })
      if (res.granted) {
        granted += 1
        credits += res.amount
      }
    } catch (err: any) {
      logTaskWarn('Channel10Membership', 'monthly-grant-failed', {
        userId: uid,
        error: err?.message || String(err),
      })
    }
  }
  if (granted > 0) {
    logTaskProgress('Channel10Membership', 'monthly-grants', { checked, granted, credits })
  }
  return { checked, granted, credits }
}

let monthlyGrantTimer: ReturnType<typeof setInterval> | null = null

export function startChannel10MembershipMonthlyGrantWorker() {
  if (monthlyGrantTimer) return
  const tick = () => {
    try {
      runChannel10MembershipMonthlyGrants(800)
    } catch (err: any) {
      logTaskWarn('Channel10Membership', 'monthly-grant-tick-failed', {
        error: err?.message || String(err),
      })
    }
  }
  tick()
  monthlyGrantTimer = setInterval(tick, 60 * 60 * 1000)
  monthlyGrantTimer.unref?.()
  logTaskProgress('Channel10Membership', 'monthly-grant-worker-started', { interval_ms: 60 * 60 * 1000 })
}

export function clearChannel10Membership(userId: number): void {
  const uid = Math.floor(Number(userId))
  if (!Number.isFinite(uid) || uid <= 0) return
  const store = readUserStore()
  if (!store[String(uid)]) return
  delete store[String(uid)]
  writeUserStore(store)
}

export function formatChannel10MembershipPublic(
  userId?: number | null,
  at = new Date(),
) {
  const record = getChannel10MembershipRecord(userId)
  const active = record && !isExpired(record.expires_at, at) ? record : null
  const promo = getChannel10MembershipPromoConfig()
  const promoActive = isChannel10PromoActive(at)
  const multiplier = getChannel10MembershipDiscountMultiplier(userId, at)
  return {
    channel_id: CHANNEL10_MEMBERSHIP_CHANNEL_ID,
    is_member: !!active,
    tier: active?.tier || null,
    tier_label: active ? CHANNEL10_MEMBER_TIER_LABELS[active.tier] : null,
    package_id: active?.package_id || null,
    starts_at: active?.starts_at || null,
    expires_at: active?.expires_at || null,
    credits_disabled: active ? !!active.credits_disabled : false,
    member_multiplier: active
      ? clampMultiplier(active.member_multiplier, CHANNEL10_MEMBER_DEFAULT_MULTIPLIER)
      : null,
    effective_multiplier: multiplier,
    promo: {
      enabled: promo.enabled,
      active: promoActive,
      multiplier: promo.multiplier,
      starts_at: promo.starts_at,
      ends_at: promo.ends_at,
      note: promo.note,
    },
    /** 给前端展示：刊例 → 会员价示意（720p 积分/秒） */
    list_credits_per_second: { fast: 60, vip: 140, s25: 200 },
    effective_credits_per_second: {
      fast: Math.max(1, Math.round(60 * multiplier)),
      vip: Math.max(1, Math.round(140 * multiplier)),
      s25: Math.max(1, Math.round(200 * multiplier)),
    },
  }
}

export function formatChannel10MembershipPackagePublic(pkg: Channel10MembershipPackage) {
  return {
    id: pkg.id,
    tier: pkg.tier,
    tier_label: CHANNEL10_MEMBER_TIER_LABELS[pkg.tier],
    label: pkg.label,
    yuan: pkg.yuan,
    list_yuan: pkg.listYuan ?? null,
    days: pkg.days,
    bonus_credits: pkg.bonusCredits,
    member_multiplier: pkg.memberMultiplier,
    badge: pkg.badge || null,
    promo_tag: pkg.promoTag || null,
    highlight: pkg.highlight || null,
    monthly_credits: pkg.monthlyCredits,
    bonus_note: pkg.bonusNote || null,
    price_note: pkg.priceNote,
    perks: [...(pkg.perks || [])],
    kind: 'channel10_membership' as const,
  }
}

export function formatChannel10MembershipPageCopy() {
  return {
    tab_label: CHANNEL10_MEMBERSHIP_PAGE_COPY.tab_label,
    hero_title: CHANNEL10_MEMBERSHIP_PAGE_COPY.hero_title,
    hero_subtitle: CHANNEL10_MEMBERSHIP_PAGE_COPY.hero_subtitle,
    hero_promo: CHANNEL10_MEMBERSHIP_PAGE_COPY.hero_promo,
    rules_title: CHANNEL10_MEMBERSHIP_PAGE_COPY.rules_title,
    rules: [...CHANNEL10_MEMBERSHIP_PAGE_COPY.rules],
  }
}
