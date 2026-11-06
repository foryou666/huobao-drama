import { eq, and } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { userHasTeamAccess, canManageTeamMembers } from './teams.js'
import type { AuthUser } from '../middleware/auth.js'

export interface DramaShareRow {
  team_id: number
  team_name: string
  shared_at: string
}

export function getSharesByDramaId(dramaId: number): DramaShareRow[] {
  const shares = db.select().from(schema.dramaTeamShares)
    .where(eq(schema.dramaTeamShares.dramaId, dramaId)).all()
  const teams = db.select().from(schema.teams).all()
  const teamMap = new Map(teams.map(t => [t.id, t.name]))
  return shares.map(s => ({
    team_id: s.teamId,
    team_name: teamMap.get(s.teamId) || `#${s.teamId}`,
    shared_at: s.createdAt,
  }))
}

export function getSharedTeamIds(dramaId: number): number[] {
  return db.select().from(schema.dramaTeamShares)
    .where(eq(schema.dramaTeamShares.dramaId, dramaId))
    .all()
    .map(s => s.teamId)
}

export function isDramaSharedWithTeam(dramaId: number, teamId: number): boolean {
  const [row] = db.select().from(schema.dramaTeamShares)
    .where(and(
      eq(schema.dramaTeamShares.dramaId, dramaId),
      eq(schema.dramaTeamShares.teamId, teamId),
    ))
    .all()
  return !!row
}

export function getSharedDramaIdsByTeam(teamId: number): Set<number> {
  const rows = db.select().from(schema.dramaTeamShares)
    .where(eq(schema.dramaTeamShares.teamId, teamId)).all()
  return new Set(rows.map(r => r.dramaId))
}

export function dramaVisibleToTeam(
  drama: { id: number; teamId: number | null },
  teamId: number,
  sharedIds?: Set<number>,
): boolean {
  if (drama.teamId === teamId) return true
  if (sharedIds) return sharedIds.has(drama.id)
  return isDramaSharedWithTeam(drama.id, teamId)
}

export function userCanAccessDrama(
  drama: { id: number; teamId: number | null },
  user: AuthUser,
): boolean {
  if (user.role === 'admin') return true
  if (drama.teamId && userHasTeamAccess(user.id, drama.teamId)) return true
  const sharedTeamIds = getSharedTeamIds(drama.id)
  return sharedTeamIds.some(tid => userHasTeamAccess(user.id, tid))
}

/** 当前用户可访问的全部剧本 ID（含分享，跨该用户全部团队） */
export function listUserAccessibleDramaIds(user: AuthUser): Set<number> {
  const dramas = db.select().from(schema.dramas).all().filter(d => !d.deletedAt)
  const ids = new Set<number>()
  for (const drama of dramas) {
    if (userCanAccessDrama(drama, user)) ids.add(drama.id)
  }
  return ids
}

/**
 * 当前「活跃团队」可见的剧本 ID。
 * - 有 activeTeamId：仅本团队项目 + 分享给本团队的项目（项目隔离）
 * - 无 activeTeamId：管理员看全部；普通用户回退到其全部可访问项目
 */
export function listActiveTeamVisibleDramaIds(
  user: AuthUser,
  activeTeamId: number | null | undefined,
): Set<number> {
  const dramas = db.select().from(schema.dramas).all().filter(d => !d.deletedAt)
  const ids = new Set<number>()
  if (activeTeamId != null) {
    const sharedIds = getSharedDramaIdsByTeam(activeTeamId)
    for (const drama of dramas) {
      if (dramaVisibleToTeam(drama, activeTeamId, sharedIds)) ids.add(drama.id)
    }
    return ids
  }
  if (user.role === 'admin') {
    for (const drama of dramas) ids.add(drama.id)
    return ids
  }
  return listUserAccessibleDramaIds(user)
}

/** 生成记录：本人 / 可访问剧本 / 管理员 */
export function userCanAccessGeneration(
  row: { userId?: number | null; dramaId?: number | null },
  user: AuthUser,
): boolean {
  if (user.role === 'admin') return true
  if (row.userId != null && Number(row.userId) === Number(user.id)) return true
  if (row.dramaId) {
    const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, row.dramaId)).all()
    if (drama && !drama.deletedAt && userCanAccessDrama(drama, user)) return true
  }
  return false
}

export function userCanMutateGeneration(
  row: { userId?: number | null; dramaId?: number | null },
  user: AuthUser,
): boolean {
  if (user.role === 'admin') return true
  if (row.userId != null && Number(row.userId) === Number(user.id)) return true
  if (row.dramaId) {
    const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, row.dramaId)).all()
    if (drama && !drama.deletedAt && userCanManageDrama(drama, user)) return true
  }
  return false
}

export function userCanManageDrama(
  drama: { teamId: number | null },
  user: AuthUser,
): boolean {
  if (user.role === 'admin') return true
  if (!drama.teamId) return false
  return canManageTeamMembers(user.id, drama.teamId)
}

export function userCanManageDramaShares(
  drama: { teamId: number | null },
  user: AuthUser,
): boolean {
  return userCanManageDrama(drama, user)
}

export function userCanDeleteDrama(
  drama: { teamId: number | null },
  user: AuthUser,
): boolean {
  return userCanManageDrama(drama, user)
}

export function shareDramaWithTeam(
  dramaId: number,
  teamId: number,
  ownerTeamId: number | null,
) {
  if (!teamId || teamId === ownerTeamId) return
  if (isDramaSharedWithTeam(dramaId, teamId)) return
  db.insert(schema.dramaTeamShares).values({
    dramaId,
    teamId,
    createdAt: now(),
  }).run()
}

export function unshareDramaFromTeam(dramaId: number, teamId: number) {
  db.delete(schema.dramaTeamShares)
    .where(and(
      eq(schema.dramaTeamShares.dramaId, dramaId),
      eq(schema.dramaTeamShares.teamId, teamId),
    ))
    .run()
}

export function listAllTeamsDirectory(): { id: number; name: string }[] {
  return db.select({ id: schema.teams.id, name: schema.teams.name })
    .from(schema.teams)
    .all()
}

export function getOwnerTeamName(teamId: number | null): string | null {
  if (!teamId) return null
  const [team] = db.select().from(schema.teams).where(eq(schema.teams.id, teamId)).all()
  return team?.name ?? null
}
