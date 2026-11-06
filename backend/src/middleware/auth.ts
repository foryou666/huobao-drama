import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { verify } from 'hono/jwt'
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { unauthorized, forbidden } from '../utils/response.js'
import { isAgentAccessToken, resolveAgentToken } from '../services/agent-api-keys.js'
import { isOauthAccessToken, resolveOauthAccessToken } from '../services/oauth-mcp.js'
import { isMembershipExpired } from '../utils/membership-expiry.js'

export type UserRole = 'admin' | 'user' | 'partner'

export interface AuthUser {
  id: number
  username: string
  displayName: string
  role: UserRole
}

function normalizeRole(role: unknown): UserRole {
  const r = String(role || '').trim().toLowerCase()
  if (r === 'admin') return 'admin'
  if (r === 'partner') return 'partner'
  return 'user'
}

export type AuthVariables = { user: AuthUser }

const AUTH_SECRET = () => process.env.AUTH_SECRET || 'huobao-drama-dev-secret-change-me'

export function getAuthSecret() {
  return AUTH_SECRET()
}

export async function signUserToken(user: AuthUser) {
  const { sign } = await import('hono/jwt')
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 // 7 days
  return sign(
    { sub: String(user.id), username: user.username, role: user.role, display_name: user.displayName, exp },
    getAuthSecret(),
  )
}

function parseBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

export type AuthResolveResult =
  | { ok: true; user: AuthUser }
  | { ok: false; reason: 'invalid_token' | 'not_found' | 'frozen' | 'expired' }

export async function resolveAuthUserDetailed(token: string): Promise<AuthResolveResult> {
  if (isAgentAccessToken(token)) {
    const ctx = resolveAgentToken(token)
    if (!ctx) return { ok: false, reason: 'invalid_token' }
    return { ok: true, user: ctx.user }
  }
  if (isOauthAccessToken(token)) {
    const ctx = resolveOauthAccessToken(token)
    if (!ctx) return { ok: false, reason: 'invalid_token' }
    return { ok: true, user: ctx.user }
  }
  try {
    const payload = await verify(token, getAuthSecret(), 'HS256')
    const userId = Number(payload.sub)
    if (!userId) return { ok: false, reason: 'invalid_token' }
    const [row] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!row) return { ok: false, reason: 'not_found' }
    if (!row.isActive) return { ok: false, reason: 'frozen' }
    if (isMembershipExpired(row.membershipExpiresAt, row.role)) return { ok: false, reason: 'expired' }
    return {
      ok: true,
      user: {
        id: row.id,
        username: row.username,
        displayName: row.displayName || row.username,
        role: normalizeRole(row.role),
      },
    }
  } catch {
    return { ok: false, reason: 'invalid_token' }
  }
}

export async function resolveAuthUser(token: string): Promise<AuthUser | null> {
  const result = await resolveAuthUserDetailed(token)
  return result.ok ? result.user : null
}

export const requireAuth = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const path = c.req.path
  if (
    path === '/auth/login' || path.endsWith('/auth/login')
    || path === '/auth/register' || path.endsWith('/auth/register')
    || path === '/auth/sms/send' || path.endsWith('/auth/sms/send')
    || path.includes('/auth/invite/')
    || path.includes('/partner/v1')
    || path.includes('/mcp')
    || path.includes('/openapi')
    || path.includes('/oauth')
    || path.includes('/.well-known/')
  ) return next()

  const token = parseBearer(c.req.header('Authorization'))
  if (!token) return unauthorized(c, '请先登录')
  const result = await resolveAuthUserDetailed(token)
  if (!result.ok) {
    if (result.reason === 'frozen') return unauthorized(c, '账号已冻结，请联系管理员')
    if (result.reason === 'expired') return unauthorized(c, '已到有效期')
    return unauthorized(c, '登录已失效，请重新登录')
  }
  c.set('user', result.user)
  await next()
})

export const requireAdmin = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
  const user = c.get('user')
  if (user.role !== 'admin') return forbidden(c, '需要管理员权限')
  await next()
})

export function getAuthUser(c: Context): AuthUser {
  return (c as Context<{ Variables: AuthVariables }>).get('user')
}

export function denyUnlessAdmin(c: Context) {
  if (getAuthUser(c).role !== 'admin') return forbidden(c as Context<{ Variables: AuthVariables }>, '需要管理员权限')
  return null
}
