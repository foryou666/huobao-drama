import { eq, and } from 'drizzle-orm'
import { db, schema, getAppMeta, setAppMeta } from '../db/index.js'
import { now } from '../utils/response.js'

export type TeamRole = 'owner' | 'admin' | 'member'

export interface TeamSummary {
  id: number
  name: string
  role: TeamRole
  member_count: number
}

export interface TeamMemberRow {
  user_id: number
  username: string
  display_name: string
  role: TeamRole
  platform_role: string
  joined_at: string
}

export function getUserTeams(userId: number): TeamSummary[] {
  const memberships = db.select().from(schema.teamMembers).where(eq(schema.teamMembers.userId, userId)).all()
  if (!memberships.length) return []

  const allTeams = db.select().from(schema.teams).all()
  const teamMap = new Map(allTeams.map(t => [t.id, t]))
  const memberCounts = new Map<number, number>()
  for (const row of db.select().from(schema.teamMembers).all()) {
    memberCounts.set(row.teamId, (memberCounts.get(row.teamId) || 0) + 1)
  }

  return memberships
    .map(m => {
      const team = teamMap.get(m.teamId)
      if (!team) return null
      return {
        id: team.id,
        name: team.name,
        role: m.role as TeamRole,
        member_count: memberCounts.get(team.id) || 0,
      }
    })
    .filter((item): item is TeamSummary => !!item)
}

export function userHasTeamAccess(userId: number, teamId: number): boolean {
  const [row] = db.select().from(schema.teamMembers)
    .where(and(eq(schema.teamMembers.userId, userId), eq(schema.teamMembers.teamId, teamId)))
    .all()
  return !!row
}

export function getTeamMemberRole(userId: number, teamId: number): TeamRole | null {
  const [row] = db.select().from(schema.teamMembers)
    .where(and(eq(schema.teamMembers.userId, userId), eq(schema.teamMembers.teamId, teamId)))
    .all()
  return row ? (row.role as TeamRole) : null
}

export function canManageTeamMembers(userId: number, teamId: number): boolean {
  const role = getTeamMemberRole(userId, teamId)
  return role === 'owner' || role === 'admin'
}

export function createTeam(name: string, ownerUserId: number) {
  const ts = now()
  const trimmed = String(name || '').trim() || '未命名团队'
  const res = db.insert(schema.teams).values({
    name: trimmed,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const teamId = Number(res.lastInsertRowid)
  db.insert(schema.teamMembers).values({
    teamId,
    userId: ownerUserId,
    role: 'owner',
    createdAt: ts,
  }).run()
  return teamId
}

export function updateTeamName(teamId: number, name: string): boolean {
  const trimmed = String(name || '').trim()
  if (!trimmed) return false
  const [team] = db.select().from(schema.teams).where(eq(schema.teams.id, teamId)).all()
  if (!team) return false
  db.update(schema.teams)
    .set({ name: trimmed, updatedAt: now() })
    .where(eq(schema.teams.id, teamId))
    .run()
  return true
}

export function addUserToTeam(teamId: number, userId: number, role: TeamRole = 'member') {
  const ts = now()
  const existing = getTeamMemberRole(userId, teamId)
  if (existing) return
  db.insert(schema.teamMembers).values({
    teamId,
    userId,
    role,
    createdAt: ts,
  }).run()
}

export function listTeamMembers(teamId: number): TeamMemberRow[] {
  const members = db.select().from(schema.teamMembers).where(eq(schema.teamMembers.teamId, teamId)).all()
  const users = db.select().from(schema.users).all()
  const userMap = new Map(users.map(u => [u.id, u]))
  return members.map(m => {
    const user = userMap.get(m.userId)
    return {
      user_id: m.userId,
      username: user?.username || '',
      display_name: user?.displayName || user?.username || '',
      role: m.role as TeamRole,
      platform_role: user?.role || 'user',
      joined_at: m.createdAt,
    }
  })
}

export function removeTeamMember(teamId: number, userId: number) {
  db.delete(schema.teamMembers)
    .where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, userId)))
    .run()
}

export function updateTeamMemberRole(teamId: number, userId: number, role: TeamRole) {
  db.update(schema.teamMembers)
    .set({ role })
    .where(and(eq(schema.teamMembers.teamId, teamId), eq(schema.teamMembers.userId, userId)))
    .run()
}

export function getDefaultTeamId(): number | null {
  const [team] = db.select().from(schema.teams).orderBy(schema.teams.id).all()
  return team?.id ?? null
}

/** 确保用户有且仅自动创建「个人空间」团队，绝不加入历史共享默认团队 */
export function ensureUserPersonalTeam(userId: number, displayName?: string | null) {
  const teams = getUserTeams(userId)
  if (teams.length) return teams[0].id

  const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  const label = String(displayName || user?.displayName || user?.username || '用户').trim() || '用户'
  return createTeam(`${label}的空间`, userId)
}

/**
 * @deprecated 旧名保留兼容；行为已改为 ensureUserPersonalTeam，不再加入共享默认团队
 */
export function ensureUserInDefaultTeam(userId: number) {
  return ensureUserPersonalTeam(userId)
}

export const OPC_TEAM_META_KEY = 'opc_team_id'
export const OPC_TEAM_NAME = 'OPC'

/**
 * 在线审片「可用团队」白名单（app_meta）。
 * - 值为逗号分隔的 team id，例如 "14"
 * - 空值时回退到 OPC 团队（兼容上线前的老配置）
 */
export const REVIEW_ACCESS_TEAMS_META_KEY = 'review_access_team_ids'

/** 读取在线审片可用团队 id 列表；未配置时回退到 OPC 团队 */
export function getReviewAccessTeamIds(): number[] {
  const raw = String(getAppMeta(REVIEW_ACCESS_TEAMS_META_KEY) || '').trim()
  if (!raw) {
    const opcId = getOpcTeamId()
    return opcId ? [opcId] : []
  }
  return raw
    .split(',')
    .map(s => Number(s.trim()))
    .filter(n => Number.isFinite(n) && n > 0)
}

/** 写入在线审片可用团队 id 列表（逗号分隔） */
export function setReviewAccessTeamIds(teamIds: number[]) {
  const ids = [...new Set(teamIds.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0))]
  setAppMeta(REVIEW_ACCESS_TEAMS_META_KEY, ids.join(','))
  return ids
}

/** 确保存在固定「OPC」团队，并将 id 写入 app_meta；返回团队 id */
export function ensureOpcTeam(): number {
  const raw = String(getAppMeta(OPC_TEAM_META_KEY) || '').trim()
  let teamId = Number(raw)
  if (!(Number.isFinite(teamId) && teamId > 0)) {
    const [byName] = db.select().from(schema.teams).where(eq(schema.teams.name, OPC_TEAM_NAME)).all()
    if (byName) {
      teamId = byName.id
    } else {
      const admins = db.select().from(schema.users).where(eq(schema.users.role, 'admin')).all()
      const ownerId = admins[0]?.id
        || db.select().from(schema.users).all()[0]?.id
      if (!ownerId) {
        const ts = now()
        const res = db.insert(schema.teams).values({
          name: OPC_TEAM_NAME,
          createdAt: ts,
          updatedAt: ts,
        }).run()
        teamId = Number(res.lastInsertRowid)
      } else {
        teamId = createTeam(OPC_TEAM_NAME, ownerId)
      }
    }
    setAppMeta(OPC_TEAM_META_KEY, String(teamId))
  } else {
    const [team] = db.select().from(schema.teams).where(eq(schema.teams.id, teamId)).all()
    if (!team) {
      setAppMeta(OPC_TEAM_META_KEY, '')
      return ensureOpcTeam()
    }
  }

  // 平台管理员始终保持在 OPC 团队，便于运维进审片
  const admins = db.select().from(schema.users).where(eq(schema.users.role, 'admin')).all()
  for (const admin of admins) {
    if (!userHasTeamAccess(admin.id, teamId)) {
      addUserToTeam(teamId, admin.id, 'admin')
    }
  }
  return teamId
}

export function getOpcTeamId(): number | null {
  const id = ensureOpcTeam()
  return id > 0 ? id : null
}

/**
 * 在线审片「频道准入」开关（app_meta）。
 * - 未配置 / 'open'：所有登录用户均可进入在线审片频道
 * - 'team' / 'closed'：仅「在线审片可用团队」白名单成员 + 平台 admin 可进入
 *
 * 用途：线上出问题时只改 app_meta 即可回滚准入，无需重新发版。
 * 注意：该开关只控制「能否进入频道」，项目级可见性始终由
 * listUserAccessibleDramaIds / assertDramaVisibleOr404 把守。
 */
export const REVIEW_CHANNEL_OPEN_META_KEY = 'review_channel_open'

export function isReviewChannelOpen(): boolean {
  const raw = String(getAppMeta(REVIEW_CHANNEL_OPEN_META_KEY) || '').trim().toLowerCase()
  if (!raw) return true
  return !(raw === '0' || raw === 'false' || raw === 'off' || raw === 'team' || raw === 'closed')
}

export function setReviewChannelOpen(open: boolean) {
  setAppMeta(REVIEW_CHANNEL_OPEN_META_KEY, open ? 'open' : 'team')
  return isReviewChannelOpen()
}

/**
 * 是否可使用在线审片。
 * - 平台 admin：一律放行（并保留查看全部项目的权限）
 * - 其余用户：必须是「在线审片可用团队」白名单中的团队成员
 */
export function isOpcReviewUser(userId: number, platformRole?: string | null): boolean {
  if (platformRole === 'admin') return true
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  if (user?.role === 'admin') return true
  const teamIds = getReviewAccessTeamIds()
  if (!teamIds.length) return false
  return teamIds.some(tid => userHasTeamAccess(userId, tid))
}

/**
 * 是否可进入「在线审片」频道（只管频道准入，不含项目级权限）。
 * - 平台 admin：放行
 * - 频道开放（默认）：所有登录用户放行
 * - 频道关闭（回滚态）：仅白名单团队成员 + admin 放行
 */
export function canEnterReview(userId: number, platformRole?: string | null): boolean {
  if (platformRole === 'admin') return true
  if (isReviewChannelOpen()) return true
  return isOpcReviewUser(userId, platformRole)
}

export function migrateDefaultTeamIfNeeded() {
  if (getAppMeta('teams_default_migrated')) return

  const ts = now()
  const users = db.select().from(schema.users).all()
  let teamId = getDefaultTeamId()

  if (!teamId) {
    const ownerId = users.find(u => u.role === 'admin')?.id || users[0]?.id
    if (ownerId) {
      teamId = createTeam('默认团队', ownerId)
    } else {
      setAppMeta('teams_default_migrated', ts)
      return
    }
  }

  for (const user of users) {
    if (!userHasTeamAccess(user.id, teamId)) {
      addUserToTeam(teamId, user.id, user.role === 'admin' ? 'owner' : 'member')
    }
  }

  db.update(schema.dramas).set({ teamId, updatedAt: ts }).run()
  setAppMeta('teams_default_migrated', ts)
}
