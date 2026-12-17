import { and, eq, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  CHANNEL10_MEMBER_TIER_LABELS,
  type Channel10MemberTier,
} from '../constants/channel10-membership.js'
import {
  DOUBLE11_PROMO,
  DOUBLE11_RECHARGE_PACKAGES,
  findRechargePackage,
  isDouble11PackageId,
  isDouble11PromoActive,
  listActiveDouble11Packages,
  listRechargePackagesForUser,
  SPECIAL_INVITE_RECHARGE_PACKAGES,
  type RechargePackage,
} from '../constants/recharge.js'
import { getActiveChannel10Membership } from './channel10-membership.js'
import { COURSE_TEAM_NAME } from './comic-course.js'
import { getUserTeams } from './teams.js'
import { userIsSpecialInviteMember } from './special-offer-access.js'
import {
  getUserCustomRechargeYuans,
  isCustomRechargePackageId,
  listUserCustomRechargePackages,
  parseCustomRechargePackageId,
} from './user-custom-recharge.js'

const MEMBER_TIER_RANK: Record<Channel10MemberTier, number> = {
  basic: 1,
  standard: 2,
  advanced: 3,
  super: 4,
}

/** 实战营 / 实训营（用户口语）团队名；不含个人空间 */
const CAMP_TEAM_NAME_RE = /^(实战营|实训营)$/i

function resolveUserRole(userId: number, role?: string | null): string {
  if (role != null && String(role).trim()) return String(role).trim().toLowerCase()
  const [row] = db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, userId)).all()
  return String(row?.role || '').trim().toLowerCase()
}

/**
 * 200 元入门档：仅「实战营/实训营」团队成员与管理员可见。
 * 课程报名表不做依据（示例学员 demo 报名不应放开 200）。
 */
export function userCanSeeCampRechargeStarter(userId?: number | null, role?: string | null): boolean {
  const id = Number(userId)
  if (!Number.isFinite(id) || id <= 0) return false
  if (resolveUserRole(id, role) === 'admin') return true
  return getUserTeams(id).some((t) => {
    const name = String(t.name || '').trim()
    return CAMP_TEAM_NAME_RE.test(name) || name === COURSE_TEAM_NAME
  })
}

export function listVisibleRechargePackages(userId: number, role?: string | null): RechargePackage[] {
  // 管理员为该用户指定了自定义金额时：只展示这些档（不含双11/邀请档）
  const custom = listUserCustomRechargePackages(userId)
  if (custom.length) return custom

  const d11 = listActiveDouble11Packages()
  if (String(role || '').toLowerCase() !== 'admin' && userIsSpecialInviteMember(userId)) {
    return [...SPECIAL_INVITE_RECHARGE_PACKAGES, ...d11]
  }
  return [...listRechargePackagesForUser(userCanSeeCampRechargeStarter(userId, role)), ...d11]
}

/** 当前用户已成功支付过的双11套餐 id（每档限购 1 次） */
export function listPurchasedDouble11PackageIds(userId: number): string[] {
  const id = Number(userId)
  if (!Number.isFinite(id) || id <= 0) return []
  const ids = DOUBLE11_RECHARGE_PACKAGES.map(item => item.id)
  if (!ids.length) return []
  const rows = db.select({ packageId: schema.paymentOrders.packageId })
    .from(schema.paymentOrders)
    .where(and(
      eq(schema.paymentOrders.userId, id),
      eq(schema.paymentOrders.status, 'paid'),
      inArray(schema.paymentOrders.packageId, ids),
    ))
    .all()
  return [...new Set(
    rows
      .map(row => String(row.packageId || '').trim())
      .filter(pid => isDouble11PackageId(pid)),
  )]
}

export function userHasPurchasedDouble11Package(userId: number, packageId: string): boolean {
  const key = String(packageId || '').trim()
  if (!key || !isDouble11PackageId(key)) return false
  return listPurchasedDouble11PackageIds(userId).includes(key)
}

/** 是否达到双11套餐购买门槛（按套餐 memberMinTier；管理员放行） */
export function userCanPurchaseDouble11(
  userId: number,
  role?: string | null,
  minTier: Channel10MemberTier = DOUBLE11_PROMO.memberMinTier,
): boolean {
  if (resolveUserRole(userId, role) === 'admin') return true
  const mem = getActiveChannel10Membership(userId)
  if (!mem?.tier) return false
  const need = MEMBER_TIER_RANK[minTier] ?? MEMBER_TIER_RANK.basic
  const have = MEMBER_TIER_RANK[mem.tier as Channel10MemberTier] ?? 0
  return have >= need
}

export function double11MemberGateMessage(minTier: Channel10MemberTier = DOUBLE11_PROMO.memberMinTier): string {
  if (minTier === 'super') return '该双11套餐仅限超级会员购买，请先开通会员'
  const label = CHANNEL10_MEMBER_TIER_LABELS[minTier] || '基础会员'
  return `该双11套餐仅限${label}及以上会员购买，请先开通会员`
}

export function assertRechargePackageAllowed(userId: number, packageId: string, role?: string | null) {
  const pkg = findRechargePackage(packageId)
  if (!pkg) throw new Error('无效的充值套餐')
  if (isCustomRechargePackageId(pkg.id)) {
    const yuan = parseCustomRechargePackageId(pkg.id)
    const allowed = getUserCustomRechargeYuans(userId)
    if (yuan == null || !allowed.includes(yuan)) {
      throw new Error('当前账号未开放该充值金额')
    }
    return pkg
  }
  // 有自定义档时禁止下默认/双11单
  if (getUserCustomRechargeYuans(userId).length) {
    throw new Error('当前账号仅开放管理员指定的充值金额')
  }
  if (pkg.zone === 'double11') {
    if (!isDouble11PromoActive()) throw new Error('双11积分专区已结束')
    const minTier = pkg.memberMinTier || DOUBLE11_PROMO.memberMinTier
    if (!userCanPurchaseDouble11(userId, role, minTier)) {
      throw new Error(double11MemberGateMessage(minTier))
    }
    if (userHasPurchasedDouble11Package(userId, pkg.id)) {
      throw new Error('该双11套餐每位用户限购 1 次，您已购买过')
    }
    return pkg
  }
  const invite = String(role || '').toLowerCase() !== 'admin' && userIsSpecialInviteMember(userId)
  if (invite) {
    if (!pkg.inviteOnly) throw new Error('当前账号不开放该充值档位')
    return pkg
  }
  if (pkg.inviteOnly) throw new Error('该充值档位不可用')
  if (pkg.campOnly && !userCanSeeCampRechargeStarter(userId, role)) {
    throw new Error('该充值档位仅对实战营学员开放，公开最低档为 980 元')
  }
  return pkg
}
