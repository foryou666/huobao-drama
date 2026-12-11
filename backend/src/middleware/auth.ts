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
  /** 当前请求 JWT 内的登录会话 id（旧 token 可能为空） */
  sessionId?: string | null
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

export async function signUserToken(
  user: AuthUser,
  opts?: { sessionId?: string | null; authEpoch?: number | null },
) {
  const { sign } = await import('hono/jwt')
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 // 7 days
  const payload: Record<string, unknown> = {
    sub: String(user.id),
    username: user.username,
    role: user.role,
    display_name: user.displayName,
    exp,
  }
  const sessionId = String(opts?.sessionId || '').trim()
  if (sessionId) payload.sid = sessionId
  const authEpoch = Number(opts?.authEpoch)
  if (Number.isFinite(authEpoch) && authEpoch >= 0) payload.ae = Math.floor(authEpoch)
  return sign(payload, getAuthSecret())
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
    const payload = await verify(token, getAuthSecret(), 'HS256') as Record<string, unknown>
    const userId = Number(payload.sub)
    if (!userId) return { ok: false, reason: 'invalid_token' }
    const [row] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
    if (!row) return { ok: false, reason: 'not_found' }
    if (!row.isActive) return { ok: false, reason: 'frozen' }
    if (isMembershipExpired(row.membershipExpiresAt, row.role)) return { ok: false, reason: 'expired' }

    const tokenEpoch = Number(payload.ae)
    const userEpoch = Math.max(0, Number(row.authEpoch) || 0)
    // 有 ae 时必须匹配；无 ae 的旧 token：仅当用户从未被「全部退出」过（epoch=0）才放行
    if (Number.isFinite(tokenEpoch)) {
      if (Math.floor(tokenEpoch) < userEpoch) return { ok: false, reason: 'invalid_token' }
    } else if (userEpoch > 0) {
      return { ok: false, reason: 'invalid_token' }
    }

    const sessionId = String(payload.sid || '').trim() || null
    if (sessionId) {
      const {
        getUserLoginSession,
        isUserLoginSessionActive,
        touchUserLoginSession,
      } = await import('../services/user-login-sessions.js')
      const session = getUserLoginSession(sessionId)
      if (!session || session.userId !== userId || !isUserLoginSessionActive(session)) {
        return { ok: false, reason: 'invalid_token' }
      }
      touchUserLoginSession(sessionId)
    }

    return {
      ok: true,
      user: {
        id: row.id,
        username: row.username,
        displayName: row.displayName || row.username,
        role: normalizeRole(row.role),
        sessionId,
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
    || path.includes('/drama-rankings/ingest')
    || (c.req.method === 'GET' && (path === '/wedding-film/meta' || path.endsWith('/wedding-film/meta')))
    || (c.req.method === 'GET' && (path === '/enterprise-promo/meta' || path.endsWith('/enterprise-promo/meta')))
    || (c.req.method === 'GET' && (path === '/creators/meta' || path.endsWith('/creators/meta')))
    || (c.req.method === 'GET' && (path === '/creators/listed' || path.endsWith('/creators/listed')))
    || (c.req.method === 'GET' && (path === '/agents/meta' || path.endsWith('/agents/meta')))
  ) return next()

  // <video src> 无法带 Authorization：仅媒体下载/播放接口允许 ?access_token=
  const queryToken = (
    path.includes('/media/download-video/') || path.includes('/media/play-video/')
  )
    ? String(c.req.query('access_token') || c.req.query('token') || '').trim()
    : ''
  const token = parseBearer(c.req.header('Authorization')) || queryToken || null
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
