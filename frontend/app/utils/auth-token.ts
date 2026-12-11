const TOKEN_KEY = 'hg_auth_token'
const USER_KEY = 'hg_auth_user'
const IMPERSONATOR_KEY = 'hg_impersonator_session'

export interface StoredUser {
  id: number
  username: string
  display_name: string
  role: 'admin' | 'user'
  access_tier?: 'public' | 'full'
  studio_only?: boolean
  /** null/缺省=沿用 access_tier；数组=管理员自定义勾选 */
  enabled_video_channels?: string[] | null
  credits_balance?: number
  can_use_funshion?: boolean
  can_use_review?: boolean
  can_use_special_offer?: boolean
  can_use_special_offer_2?: boolean
  can_access_camp_course?: boolean
  created_at?: string
}

export interface ImpersonatorSession {
  token: string
  user: StoredUser
  active_team_id?: number | null
}

export function getAuthToken(): string | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage.getItem(TOKEN_KEY)
}

export function setAuthSession(token: string, user: StoredUser) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function getStoredUser(): StoredUser | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as StoredUser
  } catch {
    return null
  }
}

export function getImpersonatorSession(): ImpersonatorSession | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(IMPERSONATOR_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as ImpersonatorSession
    if (!parsed?.token || !parsed?.user?.id) return null
    return parsed
  } catch {
    return null
  }
}

export function setImpersonatorSession(session: ImpersonatorSession) {
  localStorage.setItem(IMPERSONATOR_KEY, JSON.stringify(session))
}

export function clearImpersonatorSession() {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(IMPERSONATOR_KEY)
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  clearImpersonatorSession()
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('hg_active_team_id')
  }
}
