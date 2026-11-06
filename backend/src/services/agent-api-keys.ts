import { createHash, randomBytes } from 'crypto'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import type { AuthUser, UserRole } from '../middleware/auth.js'

export type AgentApiTokenRow = typeof schema.agentApiTokens.$inferSelect

export const AGENT_TOKEN_PREFIX = 'yg_'

export function hashAgentToken(raw: string) {
  return createHash('sha256').update(String(raw)).digest('hex')
}

export function isAgentAccessToken(raw: string) {
  return String(raw || '').startsWith(AGENT_TOKEN_PREFIX)
}

export function generateAgentToken() {
  const secret = randomBytes(32).toString('hex')
  const raw = `${AGENT_TOKEN_PREFIX}${secret}`
  return {
    raw,
    prefix: raw.slice(0, 11),
    hash: hashAgentToken(raw),
  }
}

function normalizeRole(role: unknown): UserRole {
  const r = String(role || '').trim().toLowerCase()
  if (r === 'admin') return 'admin'
  if (r === 'partner') return 'partner'
  return 'user'
}

export function resolveAgentToken(raw: string): { token: AgentApiTokenRow; user: AuthUser } | null {
  const token = String(raw || '').trim()
  if (!isAgentAccessToken(token)) return null
  const hash = hashAgentToken(token)
  const [row] = db.select().from(schema.agentApiTokens)
    .where(and(eq(schema.agentApiTokens.tokenHash, hash), isNull(schema.agentApiTokens.revokedAt)))
    .all()
  if (!row) return null
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, row.userId)).all()
  if (!user || !user.isActive) return null
  try {
    db.update(schema.agentApiTokens)
      .set({ lastUsedAt: now() })
      .where(eq(schema.agentApiTokens.id, row.id))
      .run()
  } catch { /* ignore */ }
  return {
    token: row,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName || user.username,
      role: normalizeRole(user.role),
    },
  }
}

export function listAgentTokensForUser(userId: number) {
  return db.select().from(schema.agentApiTokens)
    .where(eq(schema.agentApiTokens.userId, userId))
    .orderBy(desc(schema.agentApiTokens.id))
    .all()
}

export function serializeAgentToken(row: AgentApiTokenRow) {
  return {
    id: row.id,
    name: row.name,
    token_prefix: row.tokenPrefix,
    last_used_at: row.lastUsedAt,
    revoked_at: row.revokedAt,
    created_at: row.createdAt,
    is_active: !row.revokedAt,
  }
}

export function createAgentToken(userId: number, name?: string) {
  const label = String(name || '').trim() || 'WorkBuddy'
  const generated = generateAgentToken()
  const ts = now()
  const res = db.insert(schema.agentApiTokens).values({
    userId,
    name: label,
    tokenPrefix: generated.prefix,
    tokenHash: generated.hash,
    createdAt: ts,
  }).run()
  const id = Number(res.lastInsertRowid)
  const [row] = db.select().from(schema.agentApiTokens).where(eq(schema.agentApiTokens.id, id)).all()
  return {
    token: row!,
    raw: generated.raw,
  }
}

export function revokeAgentToken(userId: number, tokenId: number) {
  const [row] = db.select().from(schema.agentApiTokens)
    .where(and(eq(schema.agentApiTokens.id, tokenId), eq(schema.agentApiTokens.userId, userId)))
    .all()
  if (!row) return null
  if (row.revokedAt) return row
  db.update(schema.agentApiTokens)
    .set({ revokedAt: now() })
    .where(eq(schema.agentApiTokens.id, tokenId))
    .run()
  const [updated] = db.select().from(schema.agentApiTokens).where(eq(schema.agentApiTokens.id, tokenId)).all()
  return updated || row
}
