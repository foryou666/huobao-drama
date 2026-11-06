import { getAppMeta, setAppMeta } from '../db/index.js'
import { LAPER_SESSION_META_KEY } from '../constants/laper-web.js'

export interface LaperWebSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  tokenType?: string
  userId?: string | null
  email?: string | null
  nickname?: string | null
  updatedAt: string
}

function nowSec() {
  return Math.floor(Date.now() / 1000)
}

export function loadLaperWebSession(): LaperWebSession | null {
  const raw = getAppMeta(LAPER_SESSION_META_KEY)
  if (!raw?.trim()) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const accessToken = String(parsed.accessToken || parsed.access_token || '').trim()
    const refreshToken = String(parsed.refreshToken || parsed.refresh_token || '').trim()
    if (!accessToken || !refreshToken) return null
    const expiresAt = Number(parsed.expiresAt ?? parsed.expires_at ?? 0)
    return {
      accessToken,
      refreshToken,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0,
      tokenType: parsed.tokenType ? String(parsed.tokenType) : (parsed.token_type ? String(parsed.token_type) : 'bearer'),
      userId: parsed.userId != null ? String(parsed.userId) : (parsed.user_id != null ? String(parsed.user_id) : null),
      email: parsed.email != null ? String(parsed.email) : null,
      nickname: parsed.nickname != null ? String(parsed.nickname) : null,
      updatedAt: String(parsed.updatedAt || parsed.updated_at || new Date().toISOString()),
    }
  } catch {
    return null
  }
}

export function saveLaperWebSession(session: LaperWebSession): LaperWebSession {
  const next: LaperWebSession = {
    ...session,
    accessToken: String(session.accessToken || '').trim(),
    refreshToken: String(session.refreshToken || '').trim(),
    expiresAt: Number(session.expiresAt) || 0,
    tokenType: session.tokenType || 'bearer',
    userId: session.userId || null,
    email: session.email || null,
    nickname: session.nickname || null,
    updatedAt: new Date().toISOString(),
  }
  if (!next.accessToken || !next.refreshToken) {
    throw new Error('缺少 access_token 或 refresh_token')
  }
  setAppMeta(LAPER_SESSION_META_KEY, JSON.stringify(next))
  return next
}

export function clearLaperWebSession() {
  setAppMeta(LAPER_SESSION_META_KEY, '')
}

export function isLaperAccessTokenFresh(session: LaperWebSession, skewSec = 90) {
  if (!session.expiresAt) return false
  return session.expiresAt - skewSec > nowSec()
}

export function toPublicLaperSession(session: LaperWebSession | null) {
  if (!session) {
    return {
      configured: false,
      email: null as string | null,
      nickname: null as string | null,
      user_id: null as string | null,
      expires_at: null as number | null,
      updated_at: null as string | null,
    }
  }
  return {
    configured: true,
    email: session.email,
    nickname: session.nickname,
    user_id: session.userId,
    expires_at: session.expiresAt || null,
    updated_at: session.updatedAt,
  }
}

/** 解析浏览器 Local Storage 的 laper-auth-token JSON，或裸 access/refresh 字段 */
export function parseLaperAuthTokenInput(raw: unknown): {
  accessToken: string
  refreshToken: string
  expiresAt: number
  tokenType?: string
  userId?: string | null
  email?: string | null
} {
  let obj: Record<string, unknown> = {}
  if (typeof raw === 'string') {
    const text = raw.trim()
    if (!text) throw new Error('请粘贴 laper-auth-token JSON')
    try {
      obj = JSON.parse(text) as Record<string, unknown>
    } catch {
      throw new Error('JSON 格式无效，请粘贴 Local Storage 中的 laper-auth-token 整段')
    }
  } else if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>
  } else {
    throw new Error('请粘贴 laper-auth-token JSON')
  }

  // supabase-js 有时会包一层 currentSession
  const nested = (obj.currentSession || obj.session || obj) as Record<string, unknown>
  const accessToken = String(nested.access_token || nested.accessToken || obj.access_token || obj.accessToken || '').trim()
  const refreshToken = String(nested.refresh_token || nested.refreshToken || obj.refresh_token || obj.refreshToken || '').trim()
  if (!accessToken || !refreshToken) {
    throw new Error('JSON 中缺少 access_token / refresh_token')
  }
  let expiresAt = Number(nested.expires_at ?? nested.expiresAt ?? obj.expires_at ?? obj.expiresAt ?? 0)
  if (!expiresAt) {
    const expiresIn = Number(nested.expires_in ?? nested.expiresIn ?? obj.expires_in ?? 3600)
    expiresAt = Math.floor(Date.now() / 1000) + (Number.isFinite(expiresIn) ? expiresIn : 3600)
  }
  const user = (nested.user || obj.user || null) as Record<string, unknown> | null
  return {
    accessToken,
    refreshToken,
    expiresAt,
    tokenType: String(nested.token_type || nested.tokenType || obj.token_type || 'bearer'),
    userId: user?.id != null ? String(user.id) : null,
    email: user?.email != null ? String(user.email) : null,
  }
}
