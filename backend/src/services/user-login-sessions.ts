/**
 * 用户登录设备会话：登录时写入，鉴权时校验，管理员可单台/全部强制退出。
 */
import { and, desc, eq, isNull } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'

const TOUCH_MIN_INTERVAL_MS = 5 * 60 * 1000

export type UserLoginSessionRow = typeof schema.userLoginSessions.$inferSelect

export function summarizeUserAgent(ua?: string | null): string {
  const s = String(ua || '').trim()
  if (!s) return '未知设备'
  let os = '未知系统'
  if (/Windows NT/i.test(s)) os = 'Windows'
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS'
  else if (/Android/i.test(s)) os = 'Android'
  else if (/iPhone|iPad|iOS/i.test(s)) os = 'iOS'
  else if (/Linux/i.test(s)) os = 'Linux'

  let browser = '未知浏览器'
  if (/Edg\//i.test(s)) browser = 'Edge'
  else if (/Chrome\//i.test(s) && !/Edg\//i.test(s)) browser = 'Chrome'
  else if (/Firefox\//i.test(s)) browser = 'Firefox'
  else if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) browser = 'Safari'
  return `${browser} · ${os}`
}

export function getUserAuthEpoch(userId: number): number {
  const [row] = db.select({ authEpoch: schema.users.authEpoch }).from(schema.users).where(eq(schema.users.id, userId)).all()
  return Math.max(0, Number(row?.authEpoch) || 0)
}

export function bumpUserAuthEpoch(userId: number): number {
  const current = getUserAuthEpoch(userId)
  const next = current + 1
  const ts = now()
  db.update(schema.users)
    .set({ authEpoch: next, updatedAt: ts })
    .where(eq(schema.users.id, userId))
    .run()
  return next
}

export function createUserLoginSession(input: {
  userId: number
  ip?: string | null
  userAgent?: string | null
}): UserLoginSessionRow {
  const id = randomUUID()
  const ts = now()
  db.insert(schema.userLoginSessions).values({
    id,
    userId: input.userId,
    ip: String(input.ip || '').trim() || null,
    userAgent: String(input.userAgent || '').trim().slice(0, 512) || null,
    createdAt: ts,
    lastSeenAt: ts,
    revokedAt: null,
    revokedBy: null,
    revokeReason: null,
  }).run()
  const [row] = db.select().from(schema.userLoginSessions).where(eq(schema.userLoginSessions.id, id)).all()
  if (!row) throw new Error('创建登录会话失败')
  return row
}

export function getUserLoginSession(sessionId: string): UserLoginSessionRow | null {
  const id = String(sessionId || '').trim()
  if (!id) return null
  const [row] = db.select().from(schema.userLoginSessions).where(eq(schema.userLoginSessions.id, id)).all()
  return row || null
}

export function isUserLoginSessionActive(session: UserLoginSessionRow | null | undefined): boolean {
  return !!session && !session.revokedAt
}

/** 节流更新 last_seen_at，避免每个请求都写库 */
export function touchUserLoginSession(sessionId: string) {
  const id = String(sessionId || '').trim()
  if (!id) return
  const row = getUserLoginSession(id)
  if (!row || row.revokedAt) return
  const last = Date.parse(String(row.lastSeenAt || ''))
  if (Number.isFinite(last) && Date.now() - last < TOUCH_MIN_INTERVAL_MS) return
  db.update(schema.userLoginSessions)
    .set({ lastSeenAt: now() })
    .where(and(eq(schema.userLoginSessions.id, id), isNull(schema.userLoginSessions.revokedAt)))
    .run()
}

export function listUserLoginSessions(userId: number, opts?: { includeRevoked?: boolean }) {
  const includeRevoked = opts?.includeRevoked === true
  const rows = db
    .select()
    .from(schema.userLoginSessions)
    .where(eq(schema.userLoginSessions.userId, userId))
    .orderBy(desc(schema.userLoginSessions.lastSeenAt), desc(schema.userLoginSessions.createdAt))
    .all()
  return includeRevoked ? rows : rows.filter(item => !item.revokedAt)
}

export function toPublicLoginSession(
  row: UserLoginSessionRow,
  opts?: { currentSessionId?: string | null },
) {
  const currentId = String(opts?.currentSessionId || '').trim()
  return {
    id: row.id,
    device_label: summarizeUserAgent(row.userAgent),
    user_agent: row.userAgent,
    ip: row.ip,
    created_at: row.createdAt,
    last_seen_at: row.lastSeenAt,
    revoked_at: row.revokedAt,
    is_current: currentId ? row.id === currentId : false,
    is_active: !row.revokedAt,
  }
}

export function revokeUserLoginSession(input: {
  sessionId: string
  userId?: number
  revokedBy?: number | null
  reason?: string | null
}): UserLoginSessionRow | null {
  const id = String(input.sessionId || '').trim()
  if (!id) return null
  const row = getUserLoginSession(id)
  if (!row) return null
  if (input.userId != null && row.userId !== input.userId) return null
  if (row.revokedAt) return row
  const ts = now()
  db.update(schema.userLoginSessions)
    .set({
      revokedAt: ts,
      revokedBy: input.revokedBy ?? null,
      revokeReason: String(input.reason || '').trim() || null,
    })
    .where(eq(schema.userLoginSessions.id, id))
    .run()
  return getUserLoginSession(id)
}

/** 撤销该用户全部未退出会话，并提升 auth_epoch（让旧 JWT 立刻失效） */
export function revokeAllUserLoginSessions(input: {
  userId: number
  revokedBy?: number | null
  reason?: string | null
}): { revoked: number; authEpoch: number } {
  const ts = now()
  const open = listUserLoginSessions(input.userId, { includeRevoked: false })
  for (const row of open) {
    db.update(schema.userLoginSessions)
      .set({
        revokedAt: ts,
        revokedBy: input.revokedBy ?? null,
        revokeReason: String(input.reason || '').trim() || 'logout_all',
      })
      .where(eq(schema.userLoginSessions.id, row.id))
      .run()
  }
  const authEpoch = bumpUserAuthEpoch(input.userId)
  return { revoked: open.length, authEpoch }
}
