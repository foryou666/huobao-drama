import {
  clearAuthSession,
  clearImpersonatorSession,
  getAuthToken,
  getImpersonatorSession,
  getStoredUser,
  setAuthSession,
  setImpersonatorSession,
  type StoredUser,
} from '~/utils/auth-token'
import { api, authAPI, usersAPI } from '~/composables/useApi'
import { useTeam } from '~/composables/useTeam'
import { refreshActiveUpstreamErrorMaps, setActiveUpstreamErrorMaps } from '~/utils/upstream-error-map'

const user = ref<StoredUser | null>(null)
const ready = ref(false)
const impersonator = ref<ReturnType<typeof getImpersonatorSession>>(null)

export function useAuth() {
  const { teams, syncFromUserPayload, resetTeams, activeTeamId } = useTeam()
  const isAdmin = computed(() => user.value?.role === 'admin')
  const canUseReview = computed(() => !!user.value?.can_use_review || isAdmin.value)
  const isLoggedIn = computed(() => Boolean(user.value))
  const isImpersonating = computed(() => Boolean(impersonator.value))
  const studioOnly = computed(() => {
    if (isAdmin.value) return false
    const custom = user.value?.enabled_video_channels
    if (Array.isArray(custom)) {
      return custom.length === 1 && custom[0] === 'studio'
    }
    if (user.value?.studio_only === true) return true
    return user.value?.access_tier === 'public'
  })

  function toStoredUser(me: StoredUser): StoredUser {
    const accessTier = me.role === 'admin' ? 'full' : (me.access_tier === 'public' ? 'public' : 'full')
    const enabled = me.role === 'admin'
      ? null
      : (Array.isArray(me.enabled_video_channels) ? me.enabled_video_channels : (me.enabled_video_channels === null ? null : undefined))
    const studioOnlyResolved = Array.isArray(enabled)
      ? (enabled.length === 1 && enabled[0] === 'studio')
      : (accessTier === 'public' || !!me.studio_only)
    return {
      id: me.id,
      username: me.username,
      display_name: me.display_name || me.username,
      role: me.role,
      access_tier: accessTier,
      studio_only: studioOnlyResolved,
      enabled_video_channels: enabled === undefined ? null : enabled,
      credits_balance: me.credits_balance,
      can_use_funshion: !!me.can_use_funshion,
      can_use_review: !!me.can_use_review,
      can_use_special_offer: !!me.can_use_special_offer,
      can_use_special_offer_2: !!me.can_use_special_offer_2,
      can_access_camp_course: !!me.can_access_camp_course,
      created_at: me.created_at,
    }
  }

  function applySession(
    token: string,
    payload: StoredUser & { teams?: import('~/composables/useTeam').TeamSummary[]; active_team_id?: number | null },
  ) {
    const next = toStoredUser(payload)
    setAuthSession(token, next)
    user.value = next
    syncFromUserPayload(payload)
    void refreshActiveUpstreamErrorMaps()
  }

  async function init() {
    impersonator.value = getImpersonatorSession()
    const cached = getStoredUser()
    if (!cached) {
      user.value = null
      ready.value = true
      return
    }
    try {
      const me = await api.get<StoredUser & { teams?: import('~/composables/useTeam').TeamSummary[]; active_team_id?: number | null }>('/auth/me')
      user.value = toStoredUser(me)
      const token = getAuthToken()
      if (token) setAuthSession(token, user.value)
      syncFromUserPayload(me)
      void refreshActiveUpstreamErrorMaps()
    } catch {
      clearAuthSession()
      impersonator.value = null
      resetTeams()
      setActiveUpstreamErrorMaps([])
      user.value = null
    } finally {
      ready.value = true
    }
  }

  async function login(username: string, password: string) {
    const res = await api.post<{ token: string; user: StoredUser & { teams?: import('~/composables/useTeam').TeamSummary[]; active_team_id?: number | null } }>('/auth/login', { username, password })
    clearImpersonatorSession()
    impersonator.value = null
    applySession(res.token, res.user)
  }

  async function register(
    username: string,
    password: string,
    displayName?: string,
    extra?: { phone?: string; sms_code?: string; invite_code?: string },
  ) {
    const phone = String(extra?.phone || username || '').trim()
    const res = await api.post<{
      token: string
      user: StoredUser & { teams?: import('~/composables/useTeam').TeamSummary[]; active_team_id?: number | null }
      welcome_credits?: number
    }>('/auth/register', {
      phone,
      username: phone,
      password,
      sms_code: extra?.sms_code,
      invite_code: extra?.invite_code,
      display_name: displayName || undefined,
    })
    clearImpersonatorSession()
    impersonator.value = null
    applySession(res.token, res.user)
    return { welcomeCredits: res.welcome_credits ?? null }
  }

  async function impersonateUser(userId: number) {
    if (!user.value || user.value.role !== 'admin') {
      throw new Error('仅管理员可登录其他用户')
    }
    if (impersonator.value) {
      throw new Error('当前已在代登状态，请先返回管理员账号')
    }
    const adminToken = getAuthToken()
    if (!adminToken) throw new Error('当前登录已失效')
    const adminUser = toStoredUser(user.value)
    const res = await usersAPI.impersonate(userId)
    setImpersonatorSession({
      token: adminToken,
      user: adminUser,
      active_team_id: activeTeamId.value ?? null,
    })
    impersonator.value = getImpersonatorSession()
    applySession(res.token, res.user)
    return res.user
  }

  async function exitImpersonation() {
    const stash = getImpersonatorSession()
    if (!stash) {
      impersonator.value = null
      return
    }
    clearImpersonatorSession()
    impersonator.value = null
    applySession(stash.token, stash.user)
    try {
      const me = await api.get<StoredUser & { teams?: import('~/composables/useTeam').TeamSummary[]; active_team_id?: number | null }>('/auth/me')
      applySession(stash.token, me)
    } catch {
      /* 本地已切回；/me 失败时保留缓存身份 */
    }
  }

  async function logout() {
    try {
      await authAPI.logout()
    } catch {
      /* 本地仍清理会话 */
    }
    setActiveUpstreamErrorMaps([])
    clearAuthSession()
    impersonator.value = null
    resetTeams()
    user.value = null
    navigateTo('/login')
  }

  async function refreshBalance() {
    if (!user.value) return
    try {
      const res = await api.get<{ balance: number }>('/credits/balance')
      user.value = { ...user.value, credits_balance: res.balance }
      const cached = getStoredUser()
      if (cached) setAuthSession(getAuthToken() || '', { ...cached, credits_balance: res.balance })
    } catch {}
  }

  const canAccessCampCourse = computed(() => {
    if (isAdmin.value) return true
    if (user.value?.can_access_camp_course) return true
    return teams.value.some((t) => /^(实战营|实训营|训练营)$/i.test(String(t.name || '').trim()))
  })

  return {
    user,
    ready,
    isAdmin,
    canUseReview,
    isLoggedIn,
    studioOnly,
    canAccessCampCourse,
    isImpersonating,
    impersonator,
    init,
    login,
    register,
    logout,
    refreshBalance,
    impersonateUser,
    exitImpersonation,
  }
}
