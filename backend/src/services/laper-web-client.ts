import {
  LAPER_API_BASE,
  LAPER_CHAT_BASE,
  LAPER_LOROSYNC_BASE,
  LAPER_SUPABASE_PUBLISHABLE_KEY,
  LAPER_SUPABASE_URL,
} from '../constants/laper-web.js'
import {
  isLaperAccessTokenFresh,
  loadLaperWebSession,
  saveLaperWebSession,
  type LaperWebSession,
} from './laper-web-session.js'

export class LaperApiError extends Error {
  status: number
  code?: string | number
  body?: unknown

  constructor(message: string, status = 500, code?: string | number, body?: unknown) {
    super(message)
    this.name = 'LaperApiError'
    this.status = status
    this.code = code
    this.body = body
  }
}

let refreshPromise: Promise<LaperWebSession> | null = null

async function refreshLaperSession(session: LaperWebSession): Promise<LaperWebSession> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    const res = await fetch(`${LAPER_SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: LAPER_SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${LAPER_SUPABASE_PUBLISHABLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    })
    const text = await res.text()
    let json: any
    try { json = JSON.parse(text) } catch { json = { message: text } }
    if (!res.ok || !json?.access_token || !json?.refresh_token) {
      throw new LaperApiError(
        json?.error_description || json?.msg || json?.message || '编剧大师登录态刷新失败，请重新粘贴 token',
        res.status || 401,
        json?.error || json?.code,
        json,
      )
    }
    return saveLaperWebSession({
      accessToken: String(json.access_token),
      refreshToken: String(json.refresh_token),
      expiresAt: Number(json.expires_at) || (Math.floor(Date.now() / 1000) + Number(json.expires_in || 3600)),
      tokenType: String(json.token_type || 'bearer'),
      userId: json.user?.id ? String(json.user.id) : session.userId,
      email: json.user?.email ? String(json.user.email) : session.email,
      nickname: session.nickname,
      updatedAt: new Date().toISOString(),
    })
  })().finally(() => { refreshPromise = null })
  return refreshPromise
}

export async function getValidLaperSession(forceRefresh = false): Promise<LaperWebSession> {
  const session = loadLaperWebSession()
  if (!session) throw new LaperApiError('尚未配置编剧大师登录态', 400)
  if (!forceRefresh && isLaperAccessTokenFresh(session)) return session
  return refreshLaperSession(session)
}

async function laperFetch(
  base: string,
  path: string,
  opts: { method?: string; body?: unknown; raw?: boolean } = {},
): Promise<any> {
  const method = opts.method || (opts.body != null ? 'POST' : 'GET')
  let session = await getValidLaperSession()
  const doRequest = async (token: string) => {
    const res = await fetch(`${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        apikey: LAPER_SUPABASE_PUBLISHABLE_KEY,
      },
      body: opts.body == null ? undefined : JSON.stringify(opts.body),
    })
    const text = await res.text()
    let json: any = text
    try { json = text ? JSON.parse(text) : null } catch { /* keep text */ }
    return { res, json }
  }

  let { res, json } = await doRequest(session.accessToken)
  if (res.status === 401) {
    session = await getValidLaperSession(true)
    ;({ res, json } = await doRequest(session.accessToken))
  }

  if (!res.ok) {
    throw new LaperApiError(
      json?.message || json?.error_key || `编剧大师请求失败 (${res.status})`,
      res.status,
      json?.error_key || json?.code,
      json,
    )
  }

  // api.laper.ai wraps { code, data, message }
  if (json && typeof json === 'object' && 'code' in json) {
    const code = Number(json.code)
    if (code !== 200 && json.code !== 'ok' && json.code !== 'OK') {
      throw new LaperApiError(
        json.message || json.error_key || `编剧大师业务错误 (${json.code})`,
        400,
        json.error_key || json.code,
        json,
      )
    }
    return opts.raw ? json : (json.data ?? json)
  }
  return json
}

export async function laperApi<T = any>(path: string, body?: unknown): Promise<T> {
  return laperFetch(LAPER_API_BASE, path, { body: body ?? {} })
}

export async function laperLoroApi<T = any>(path: string, body?: unknown): Promise<T> {
  return laperFetch(LAPER_LOROSYNC_BASE, path, { body: body ?? {} })
}

export async function fetchLaperProfile() {
  return laperApi<any>('user/profile/detail')
}

export async function fetchLaperCredits() {
  return laperApi<any>('user/credits/balance')
}

export async function fetchLaperSubscription() {
  return laperApi<any>('subscription/detail')
}

export async function listLaperProjects(page = 1, pageSize = 50) {
  return laperApi<{ items: any[]; total: number; page: number; page_size: number }>('projects/list', {
    page,
    page_size: pageSize,
  })
}

export async function getLaperProjectDetail(projectId: string) {
  return laperApi<any>('projects/detail', { project_id: projectId })
}

export async function updateLaperProject(input: {
  project_id: string
  title?: string
  description?: string
  access_mode?: string
}) {
  return laperApi<any>('projects/update', input)
}

export async function deleteLaperProject(projectId: string) {
  return laperApi<any>('projects/delete', { project_id: projectId })
}

export async function fetchLaperLoroSnapshot(projectId: string): Promise<{ project_id?: string; snapshot: string }> {
  return laperLoroApi('api/v1/loro/snapshot', { project_id: projectId })
}

export async function createLaperChatSession(projectId: string) {
  return laperApi<{ session: { id: string; project_id: string; title?: string } }>('chat-sessions/create', {
    project_id: projectId,
  })
}

export async function listLaperChatSessions(projectId: string, page = 1, pageSize = 20) {
  return laperApi<{ items: any[]; total: number; page: number; page_size: number }>('chat-sessions/list', {
    project_id: projectId,
    page,
    page_size: pageSize,
  })
}

export async function fetchLaperChatMessages(sessionId: string, limit = 50, before = '') {
  return laperApi<{ messages: any[]; has_more?: boolean; next_before?: string | null }>('chat-sessions/messages', {
    session_id: sessionId,
    limit,
    before,
  })
}

export async function streamLaperChat(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  let session = await getValidLaperSession()
  const doRequest = async (token: string) => fetch(`${LAPER_CHAT_BASE}/v1/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  })

  let res = await doRequest(session.accessToken)
  if (res.status === 401) {
    session = await getValidLaperSession(true)
    res = await doRequest(session.accessToken)
  }
  return res
}

export async function validateLaperSessionConfigured() {
  const session = await getValidLaperSession()
  const [profile, credits, subscription, projects] = await Promise.all([
    fetchLaperProfile().catch(() => null),
    fetchLaperCredits().catch(() => null),
    fetchLaperSubscription().catch(() => null),
    listLaperProjects(1, 5).catch(() => null),
  ])
  if (profile?.nickname || profile?.email) {
    saveLaperWebSession({
      ...session,
      nickname: profile.nickname ? String(profile.nickname) : session.nickname,
      email: profile.email ? String(profile.email) : session.email,
      userId: profile.id ? String(profile.id) : session.userId,
    })
  }
  return {
    valid: true,
    profile,
    credits,
    subscription,
    project_count: projects?.total ?? projects?.items?.length ?? null,
  }
}
