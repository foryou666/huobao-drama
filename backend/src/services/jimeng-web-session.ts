import { randomUUID } from 'crypto'
import { getAppMeta, setAppMeta } from '../db/index.js'

export const JIMENG_SESSION_META_KEY = 'jimeng_web_session'

export interface JimengSessionCheckIn {
  /** YYYY-MM-DD（Asia/Shanghai） */
  date: string
  /** ISO 时间 */
  at: string
  receiveQuota: number | null
  source?: 'api' | 'history' | string | null
}

export interface JimengWebSession {
  id: string
  sessionId: string
  cookie?: string | null
  label?: string | null
  updatedAt: string
  /** 最近一次每日签到（Asia/Shanghai 日历日） */
  lastCheckIn?: JimengSessionCheckIn | null
  /** 停用后不参与分配 / 强制 / 设为当前 */
  disabled?: boolean
}

interface JimengSessionStore {
  activeId: string | null
  sessions: JimengWebSession[]
}

function normalizeCookieInput(raw: string): string {
  let cookie = String(raw || '').trim()
  if (/^cookie\s*:/i.test(cookie)) {
    cookie = cookie.replace(/^cookie\s*:/i, '').trim()
  }
  return cookie.replace(/\s*\n+\s*/g, '; ').replace(/;\s*;/g, ';').replace(/^;\s*|;\s*$/g, '')
}

export function extractSessionIdFromCookie(cookie: string): string | null {
  const raw = String(cookie || '').trim()
  if (!raw) return null
  const match = raw.match(/(?:^|;\s*)sessionid=([^;]+)/i)
    || raw.match(/(?:^|;\s*)sessionid_ss=([^;]+)/i)
  if (match?.[1]) return decodeURIComponent(match[1].trim())
  if (!raw.includes('=') && raw.length >= 16) return raw
  return null
}

function parseLegacySession(raw: string): JimengWebSession | null {
  try {
    const parsed = JSON.parse(raw)
    const sessionId = String(parsed.sessionId || parsed.session_id || '').trim()
    if (!sessionId) return null
    return {
      id: randomUUID(),
      sessionId,
      cookie: parsed.cookie ? String(parsed.cookie) : null,
      label: parsed.label ? String(parsed.label) : null,
      updatedAt: String(parsed.updatedAt || parsed.updated_at || new Date().toISOString()),
      lastCheckIn: normalizeCheckIn(parsed.lastCheckIn || parsed.last_check_in),
    }
  } catch {
    const trimmed = raw.trim()
    if (!trimmed || trimmed.includes('=')) return null
    return {
      id: randomUUID(),
      sessionId: trimmed,
      cookie: null,
      label: null,
      updatedAt: new Date().toISOString(),
      lastCheckIn: null,
    }
  }
}

function normalizeCheckIn(raw: unknown): JimengSessionCheckIn | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const date = String(item.date || '').trim()
  const at = String(item.at || item.checked_in_at || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !at) return null
  const quota = Number(item.receiveQuota ?? item.receive_quota)
  return {
    date,
    at,
    receiveQuota: Number.isFinite(quota) && quota >= 0 ? Math.floor(quota) : null,
    source: item.source != null ? String(item.source) : null,
  }
}

function loadJimengSessionStore(): JimengSessionStore {
  const raw = getAppMeta(JIMENG_SESSION_META_KEY)
  if (!raw?.trim()) {
    return { activeId: null, sessions: [] }
  }

  try {
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as JimengSessionStore).sessions)) {
      const store = parsed as JimengSessionStore
      const sessions = store.sessions
        .map(item => normalizeSessionEntry(item))
        .filter(Boolean) as JimengWebSession[]
      let activeId = store.activeId ? String(store.activeId) : null
      const active = activeId ? sessions.find(item => item.id === activeId) : null
      if (!active || active.disabled) {
        activeId = sessions.find(item => !item.disabled)?.id ?? null
      }
      return { activeId, sessions }
    }
  } catch {
    /* fall through to legacy */
  }

  const legacy = parseLegacySession(raw)
  if (!legacy) return { activeId: null, sessions: [] }
  return { activeId: legacy.id, sessions: [legacy] }
}

function normalizeSessionEntry(raw: unknown): JimengWebSession | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const sessionId = String(item.sessionId || item.session_id || '').trim()
  if (!sessionId) return null
  const id = String(item.id || '').trim() || randomUUID()
  return {
    id,
    sessionId,
    cookie: item.cookie ? normalizeCookieInput(String(item.cookie)) : null,
    label: item.label ? String(item.label).trim() : null,
    updatedAt: String(item.updatedAt || item.updated_at || new Date().toISOString()),
    lastCheckIn: normalizeCheckIn(item.lastCheckIn || item.last_check_in),
    disabled: item.disabled === true || item.disabled === 1 || item.disabled === '1',
  }
}

function saveJimengSessionStore(store: JimengSessionStore) {
  setAppMeta(JIMENG_SESSION_META_KEY, JSON.stringify(store))
}

export function listJimengWebSessions(): JimengWebSession[] {
  return loadJimengSessionStore().sessions
}

/** 未停用的 Session（分配 / 发布池） */
export function listEnabledJimengWebSessions(): JimengWebSession[] {
  return listJimengWebSessions().filter(item => !item.disabled)
}

export function isJimengSessionDisabled(session?: JimengWebSession | null): boolean {
  return !!session?.disabled
}

export function getActiveJimengSessionId(): string | null {
  const store = loadJimengSessionStore()
  if (store.activeId) {
    const active = store.sessions.find(item => item.id === store.activeId)
    if (active && !active.disabled) return active.id
  }
  return store.sessions.find(item => !item.disabled)?.id ?? null
}

export function getJimengWebSession(sessionIdOrInternalId?: string | null): JimengWebSession | null {
  const store = loadJimengSessionStore()
  if (!store.sessions.length) return null

  const key = String(sessionIdOrInternalId || '').trim()
  if (key) {
    return store.sessions.find(item => item.id === key || item.sessionId === key) || null
  }

  if (store.activeId) {
    const active = store.sessions.find(item => item.id === store.activeId && !item.disabled)
    if (active) return active
  }
  return store.sessions.find(item => !item.disabled) || store.sessions[0] || null
}

export function setJimengWebSession(input: {
  id?: string
  session_id?: string
  sessionId?: string
  cookie?: string | null
  label?: string
  set_active?: boolean | number | string
}): JimengWebSession {
  const store = loadJimengSessionStore()
  const targetId = String(input.id || '').trim()

  const hasCookieField = Object.prototype.hasOwnProperty.call(input, 'cookie')
  const cookieRaw = hasCookieField
    ? (input.cookie == null ? '' : String(input.cookie).trim())
    : undefined

  // 完整 Cookie（含 sessionid=）或裸 sessionid 均可；裸串只写入 sessionId，不落残缺 cookie
  const cookieLooksFull = !!(cookieRaw && cookieRaw.includes('='))
  const cookieAsBareSessionId = !cookieLooksFull && cookieRaw
    ? extractSessionIdFromCookie(cookieRaw)
    : null

  const incomingSessionId = String(input.session_id || input.sessionId || '').trim()
    || (cookieLooksFull ? extractSessionIdFromCookie(cookieRaw!) || '' : '')
    || (cookieAsBareSessionId || '')

  let existingIndex = targetId
    ? store.sessions.findIndex(item => item.id === targetId)
    : -1
  if (existingIndex < 0 && incomingSessionId) {
    existingIndex = store.sessions.findIndex(item => item.sessionId === incomingSessionId)
  }
  const existing = existingIndex >= 0 ? store.sessions[existingIndex] : null

  const cookie = cookieRaw !== undefined
    ? (cookieLooksFull ? normalizeCookieInput(cookieRaw!) : null)
    : (existing?.cookie ?? null)

  const sessionId = incomingSessionId || (existing?.sessionId || '')
  if (!sessionId) throw new Error('请提供 sessionid 或完整 Cookie')

  const next: JimengWebSession = {
    id: existing ? existing.id : randomUUID(),
    sessionId,
    cookie,
    label: input.label != null
      ? (String(input.label).trim() || null)
      : (existing?.label ?? null),
    updatedAt: new Date().toISOString(),
    lastCheckIn: existing?.lastCheckIn ?? null,
    disabled: existing?.disabled ?? false,
  }

  if (existingIndex >= 0) {
    store.sessions[existingIndex] = next
  } else {
    store.sessions.unshift(next)
  }

  const setActive = input.set_active !== false && input.set_active !== 0 && input.set_active !== '0'
  if (!next.disabled && (setActive || !store.activeId)) {
    store.activeId = next.id
  } else if (store.activeId === next.id && next.disabled) {
    store.activeId = store.sessions.find(item => item.id !== next.id && !item.disabled)?.id ?? null
  }

  saveJimengSessionStore(store)
  return next
}

export function setActiveJimengWebSession(id: string): JimengWebSession {
  const store = loadJimengSessionStore()
  const session = store.sessions.find(item => item.id === id)
  if (!session) throw new Error('Session 不存在')
  if (session.disabled) throw new Error('该 Session 已停用，请先启用再设为当前')
  store.activeId = id
  saveJimengSessionStore(store)
  return session
}

export function setJimengWebSessionDisabled(id: string, disabled: boolean): JimengWebSession {
  const store = loadJimengSessionStore()
  const index = store.sessions.findIndex(item => item.id === id)
  if (index < 0) throw new Error('Session 不存在')
  const nextDisabled = !!disabled
  const session: JimengWebSession = {
    ...store.sessions[index],
    disabled: nextDisabled,
    updatedAt: new Date().toISOString(),
  }
  store.sessions[index] = session
  if (nextDisabled && store.activeId === id) {
    store.activeId = store.sessions.find(item => item.id !== id && !item.disabled)?.id ?? null
  }
  saveJimengSessionStore(store)
  return session
}

export function deleteJimengWebSession(id: string): boolean {
  const store = loadJimengSessionStore()
  const index = store.sessions.findIndex(item => item.id === id)
  if (index < 0) return false
  store.sessions.splice(index, 1)
  if (store.activeId === id) {
    store.activeId = store.sessions.find(item => !item.disabled)?.id ?? store.sessions[0]?.id ?? null
  }
  saveJimengSessionStore(store)
  return true
}

export function clearJimengWebSession(): void {
  setAppMeta(JIMENG_SESSION_META_KEY, '')
}

export function hasJimengWebSession(): boolean {
  return loadJimengSessionStore().sessions.length > 0
}

export function maskJimengSessionId(sessionId: string): string {
  const raw = String(sessionId || '').trim()
  if (raw.length <= 8) return '****'
  return `${raw.slice(0, 4)}…${raw.slice(-4)}`
}

/** Asia/Shanghai 日历日 YYYY-MM-DD */
export function formatShanghaiDateKey(input?: Date | number | string | null): string {
  const d = input instanceof Date
    ? input
    : (typeof input === 'number'
      ? new Date(input > 1e12 ? input : input * 1000)
      : (input ? new Date(input) : new Date()))
  if (Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

export function isJimengCheckInToday(checkIn?: JimengSessionCheckIn | null): boolean {
  if (!checkIn?.date) return false
  return checkIn.date === formatShanghaiDateKey()
}

export function recordJimengSessionCheckIn(
  sessionId: string,
  info: { at?: string | Date | null; receiveQuota?: number | null; source?: string | null; date?: string | null },
): JimengSessionCheckIn | null {
  const store = loadJimengSessionStore()
  const index = store.sessions.findIndex(item => item.id === sessionId)
  if (index < 0) return null
  const atDate = info.at ? new Date(info.at) : new Date()
  const atIso = Number.isNaN(atDate.getTime()) ? new Date().toISOString() : atDate.toISOString()
  const date = String(info.date || '').trim() || formatShanghaiDateKey(atDate)
  const quota = Number(info.receiveQuota)
  const prev = store.sessions[index].lastCheckIn
  // 同日再次记录时：保留已有正数额度，避免「已签到 quota=0」覆盖真实赠送积分
  const receiveQuota = Number.isFinite(quota) && quota > 0
    ? Math.floor(quota)
    : (prev?.date === date && prev.receiveQuota != null && prev.receiveQuota > 0
      ? prev.receiveQuota
      : (Number.isFinite(quota) && quota >= 0 ? Math.floor(quota) : null))
  const checkIn: JimengSessionCheckIn = {
    date,
    at: (prev?.date === date && prev.at && !info.at) ? prev.at : atIso,
    receiveQuota,
    source: info.source != null ? String(info.source) : 'api',
  }
  store.sessions[index] = {
    ...store.sessions[index],
    lastCheckIn: checkIn,
    updatedAt: new Date().toISOString(),
  }
  saveJimengSessionStore(store)
  return checkIn
}

export function toPublicJimengSession(session: JimengWebSession, activeId: string | null) {
  const today = isJimengCheckInToday(session.lastCheckIn)
  return {
    id: session.id,
    session_id_masked: maskJimengSessionId(session.sessionId),
    label: session.label || null,
    updated_at: session.updatedAt || null,
    has_full_cookie: !!session.cookie,
    is_active: session.id === activeId,
    disabled: !!session.disabled,
    check_in_today: today,
    check_in_at: today ? (session.lastCheckIn?.at || null) : null,
    check_in_quota: today ? (session.lastCheckIn?.receiveQuota ?? null) : null,
    check_in_date: today ? (session.lastCheckIn?.date || null) : null,
  }
}
