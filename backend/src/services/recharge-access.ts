import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  findRechargePackage,
  listRechargePackagesForUser,
  SPECIAL_INVITE_RECHARGE_PACKAGES,
  type RechargePackage,
} from '../constants/recharge.js'
import { COURSE_TEAM_NAME } from './comic-course.js'
import { getUserTeams } from './teams.js'
import { userIsSpecialInviteMember } from './special-offer-access.js'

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
  if (String(role || '').toLowerCase() !== 'admin' && userIsSpecialInviteMember(userId)) {
    return [...SPECIAL_INVITE_RECHARGE_PACKAGES]
  }
  return listRechargePackagesForUser(userCanSeeCampRechargeStarter(userId, role))
}

export function assertRechargePackageAllowed(userId: number, packageId: string, role?: string | null) {
  const pkg = findRechargePackage(packageId)
  if (!pkg) throw new Error('无效的充值套餐')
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
