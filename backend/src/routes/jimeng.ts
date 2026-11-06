import { Hono } from 'hono'
import { requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest, notFound } from '../utils/response.js'
import {
  clearJimengWebSession,
  deleteJimengWebSession,
  getActiveJimengSessionId,
  getJimengWebSession,
  listJimengWebSessions,
  setActiveJimengWebSession,
  setJimengWebSession,
  setJimengWebSessionDisabled,
  extractSessionIdFromCookie,
  toPublicJimengSession,
  maskJimengSessionId,
} from '../services/jimeng-web-session.js'
import { validateJimengSession, receiveJimengDailyCredit, getJimengUserCredit } from '../services/jimeng-web-client.js'
import { getJimengSessionStatus, listJimengSessionSummaries } from '../utils/jimeng-web-video-options.js'
import {
  clearJimengForceSessionId,
  clearJimengDramaSessionAssignments,
  clearJimengUserSessionAssignments,
  listJimengDramaSessionAssignments,
  listJimengUserSessionAssignments,
  pruneJimengDramaSessionAssignments,
  pruneJimengUserSessionAssignments,
  resolveLiveJimengForceSessionId,
  setJimengDramaSessionAssignment,
  setJimengDramaSessionAssignments,
  setJimengForceSessionId,
  setJimengUserSessionAssignment,
  setJimengUserSessionAssignments,
} from '../services/jimeng-session-binding.js'
import {
  listJimengAccessSettingsForAdmin,
  setJimengAccessSettings,
  type JimengTeamAccessRule,
} from '../utils/jimeng-access-settings.js'
import { logActivity } from '../services/activity.js'
import { db, schema } from '../db/index.js'
import { desc, isNull } from 'drizzle-orm'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAdmin)

async function validateSessionEntry(session: ReturnType<typeof getJimengWebSession>) {
  if (!session) return false
  return validateJimengSession(session)
}

function withForceFlags<T extends { id: string }>(items: T[]) {
  const forceId = resolveLiveJimengForceSessionId()
  return {
    force_session_id: forceId,
    items: items.map(item => ({
      ...item,
      is_force: !!forceId && item.id === forceId,
    })),
  }
}

// GET /jimeng/sessions — 全部 Session（不含 Cookie 明文）
app.get('/sessions', async (c) => {
  const items = await listJimengSessionSummaries()
  const withForce = withForceFlags(items)
  return success(c, {
    active_id: getActiveJimengSessionId(),
    force_session_id: withForce.force_session_id,
    items: withForce.items,
    configured: items.length > 0,
  })
})

// GET /jimeng/session — 当前启用的 Session 状态（兼容旧前端）
app.get('/session', async (c) => {
  const status = await getJimengSessionStatus()
  const items = await listJimengSessionSummaries()
  const withForce = withForceFlags(items)
  return success(c, {
    ...status,
    active_id: getActiveJimengSessionId(),
    force_session_id: withForce.force_session_id,
    sessions: withForce.items,
  })
})

// PUT /jimeng/session — 新增或更新 Session
app.put('/session', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const cookie = String(body.cookie || '').trim()
  const sessionId = String(body.session_id || body.sessionId || '').trim()
    || (cookie ? extractSessionIdFromCookie(cookie) || '' : '')
  const id = body.id ? String(body.id) : undefined
  const hasCookieField = Object.prototype.hasOwnProperty.call(body, 'cookie')
  if (!id && !sessionId && !cookie) {
    return badRequest(c, '请提供 session_id 或 cookie')
  }

  try {
    const saved = setJimengWebSession({
      id,
      session_id: sessionId || undefined,
      cookie: hasCookieField ? (body.cookie == null ? null : String(body.cookie)) : undefined,
      label: body.label != null ? String(body.label) : undefined,
      set_active: body.set_active !== false && body.set_active !== 0 && body.set_active !== '0',
    })
    const valid = await validateSessionEntry(saved)
    return success(c, {
      configured: true,
      valid,
      id: saved.id,
      session_id_masked: maskJimengSessionId(saved.sessionId),
      label: saved.label,
      updated_at: saved.updatedAt,
      is_active: saved.id === getActiveJimengSessionId(),
    })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// PUT /jimeng/session/:id/active — 设为当前启用
app.put('/session/:id/active', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, 'id is required')
  try {
    const saved = setActiveJimengWebSession(id)
    const valid = await validateSessionEntry(saved)
    return success(c, {
      id: saved.id,
      valid,
      is_active: true,
    })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// PUT /jimeng/session/:id/disabled — 停用 / 启用（停用后不参与分配与强制）
app.put('/session/:id/disabled', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, 'id is required')
  const body = await c.req.json().catch(() => ({}))
  const raw = body.disabled
  // 缺省视为停用；显式 false/0/'false' 为启用
  const disabled = raw === undefined || raw === null
    ? true
    : !(raw === false || raw === 0 || raw === '0' || raw === 'false')
  try {
    if (disabled && resolveLiveJimengForceSessionId() === id) {
      clearJimengForceSessionId()
    }
    const saved = setJimengWebSessionDisabled(id, disabled)
    if (saved.disabled) resolveLiveJimengForceSessionId()
    return success(c, {
      id: saved.id,
      disabled: !!saved.disabled,
      active_id: getActiveJimengSessionId(),
      force_session_id: resolveLiveJimengForceSessionId(),
    })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// PUT /jimeng/session/:id/force — 强制全员发布使用此 Session
app.put('/session/:id/force', (c) => {
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, 'id is required')
  try {
    const forceId = setJimengForceSessionId(id)
    return success(c, {
      force_session_id: forceId,
      forced: true,
    })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// DELETE /jimeng/force-session — 取消强制，恢复按用户+项目分配
app.delete('/force-session', (c) => {
  clearJimengForceSessionId()
  return success(c, {
    force_session_id: null,
    forced: false,
  })
})

// DELETE /jimeng/session/:id — 删除单个
app.delete('/session/:id', (c) => {
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, 'id is required')
  const ok = deleteJimengWebSession(id)
  if (!ok) return notFound(c, 'Session 不存在')
  pruneJimengUserSessionAssignments(new Set(listJimengWebSessions().map(s => s.id)))
  pruneJimengDramaSessionAssignments(new Set(listJimengWebSessions().map(s => s.id)))
  // 强制号被删时 resolveLive 会自动清除 meta
  return success(c, {
    deleted: true,
    active_id: getActiveJimengSessionId(),
    force_session_id: resolveLiveJimengForceSessionId(),
  })
})

// DELETE /jimeng/session — 清除全部（兼容旧前端）
app.delete('/session', (c) => {
  clearJimengWebSession()
  clearJimengForceSessionId()
  clearJimengUserSessionAssignments()
  clearJimengDramaSessionAssignments()
  return success(c, { cleared: true, force_session_id: null })
})

// POST /jimeng/session/validate — 验证当前启用 Session
app.post('/session/validate', async (c) => {
  const session = getJimengWebSession()
  if (!session) return badRequest(c, '即梦 Session 未配置')
  const valid = await validateSessionEntry(session)
  return success(c, { valid, id: session.id, user: getAuthUser(c).username })
})

// POST /jimeng/session/:id/validate — 验证指定 Session
app.post('/session/:id/validate', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  const session = getJimengWebSession(id)
  if (!session) return notFound(c, 'Session 不存在')
  const valid = await validateSessionEntry(session)
  return success(c, { valid, id: session.id, user: getAuthUser(c).username })
})

function formatCreditPayload(credit: Awaited<ReturnType<typeof getJimengUserCredit>>) {
  if (!credit) return null
  return {
    gift_credit: credit.giftCredit,
    purchase_credit: credit.purchaseCredit,
    vip_credit: credit.vipCredit,
    total_credit: credit.totalCredit,
    credit_expire_at: credit.creditExpireAt,
    credit_expire_at_iso: credit.creditExpireAtIso,
  }
}

// POST /jimeng/session/:id/check-in — 模拟网页签到领取每日积分
app.post('/session/:id/check-in', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  const session = getJimengWebSession(id)
  if (!session) return notFound(c, 'Session 不存在')
  try {
    const result = await receiveJimengDailyCredit(session)
    logActivity(getAuthUser(c), {
      action: 'jimeng.session.check_in',
      summary: `通道4签到 ${session.label || session.id}${result.received ? ` +${result.receiveQuota}` : ''}`,
      metadata: {
        session_id: session.id,
        received: result.received,
        receive_quota: result.receiveQuota,
      },
    })
    return success(c, {
      id: session.id,
      label: session.label || null,
      received: result.received,
      receive_quota: result.receiveQuota,
      message: result.message,
      already_checked_in: result.alreadyCheckedIn,
      check_in_at: result.checkInAt,
      check_in_today: result.alreadyCheckedIn,
      credit: formatCreditPayload(result.credit),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '签到失败')
  }
})

// POST /jimeng/sessions/check-in — 全部 Session 签到
app.post('/sessions/check-in', async (c) => {
  const sessions = listJimengWebSessions()
  if (!sessions.length) return badRequest(c, '尚未配置任何 Session')
  const items: Array<Record<string, unknown>> = []
  let receivedCount = 0
  let totalQuota = 0
  for (const session of sessions) {
    try {
      const result = await receiveJimengDailyCredit(session)
      if (result.received) {
        receivedCount += 1
        totalQuota += Number(result.receiveQuota) || 0
      }
      items.push({
        id: session.id,
        label: session.label || null,
        ok: true,
        received: result.received,
        receive_quota: result.receiveQuota,
        message: result.message,
        already_checked_in: result.alreadyCheckedIn,
        check_in_at: result.checkInAt,
        check_in_today: result.alreadyCheckedIn,
        credit: formatCreditPayload(result.credit),
      })
    } catch (err: any) {
      items.push({
        id: session.id,
        label: session.label || null,
        ok: false,
        received: false,
        receive_quota: null,
        message: err?.message || '签到失败',
        already_checked_in: false,
        check_in_at: null,
        check_in_today: false,
        credit: null,
      })
    }
  }
  logActivity(getAuthUser(c), {
    action: 'jimeng.sessions.check_in',
    summary: `通道4批量签到：成功领取 ${receivedCount}/${sessions.length}，共 ${totalQuota} 积分`,
    metadata: { received_count: receivedCount, total_quota: totalQuota, total: sessions.length },
  })
  return success(c, {
    received_count: receivedCount,
    total_quota: totalQuota,
    total: sessions.length,
    items,
  })
})

// GET /jimeng/user-assignments — 用户 → Session 分配
app.get('/user-assignments', (c) => {
  const sessions = listJimengWebSessions()
  pruneJimengUserSessionAssignments(new Set(sessions.map(s => s.id)))
  const assignmentMap = new Map(
    listJimengUserSessionAssignments().map(item => [item.user_id, item]),
  )
  const users = db.select({
    id: schema.users.id,
    username: schema.users.username,
    displayName: schema.users.displayName,
    role: schema.users.role,
    isActive: schema.users.isActive,
  }).from(schema.users).all().filter(user => Boolean(user.isActive))
  const items = users.map((user) => {
    const assigned = assignmentMap.get(user.id)
    const session = assigned ? getJimengWebSession(assigned.session_id) : null
    return {
      user_id: user.id,
      username: user.username,
      display_name: user.displayName,
      role: user.role,
      is_active: true,
      session_id: assigned?.session_id || null,
      session_label: session?.label || assigned?.session_label || null,
      updated_at: assigned?.updated_at || null,
    }
  })
  return success(c, { items })
})

// PUT /jimeng/user-assignments — 批量保存用户 → Session
app.put('/user-assignments', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const rawItems = Array.isArray(body.items) ? body.items : []
  const items = rawItems.map((item: Record<string, unknown>) => ({
    user_id: Number(item.user_id ?? item.userId),
    session_id: item.session_id != null
      ? String(item.session_id)
      : (item.sessionId != null ? String(item.sessionId) : null),
  })).filter((item: { user_id: number; session_id: string | null }) =>
    Number.isFinite(item.user_id) && item.user_id > 0,
  )

  try {
    const saved = setJimengUserSessionAssignments(items)
    logActivity(getAuthUser(c), {
      action: 'jimeng.user_assignments.update',
      summary: `更新通道4用户账号分配（${saved.length} 条）`,
      metadata: { count: saved.length },
    })
    return success(c, { items: saved })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// PUT /jimeng/user-assignments/:userId — 单个用户分配
app.put('/user-assignments/:userId', async (c) => {
  const userId = Number(c.req.param('userId'))
  if (!Number.isFinite(userId) || userId <= 0) return badRequest(c, '无效用户')
  const body = await c.req.json().catch(() => ({}))
  const sessionId = body.session_id != null
    ? String(body.session_id)
    : (body.sessionId != null ? String(body.sessionId) : null)
  try {
    const assigned = setJimengUserSessionAssignment(userId, sessionId)
    logActivity(getAuthUser(c), {
      action: 'jimeng.user_assignment.update',
      summary: assigned
        ? `为用户 #${userId} 指定通道4 Session`
        : `清除用户 #${userId} 的通道4 Session 指定`,
      metadata: { user_id: userId, session_id: assigned },
    })
    return success(c, { user_id: userId, session_id: assigned })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// DELETE /jimeng/user-assignments/:userId — 清除单个用户分配
app.delete('/user-assignments/:userId', (c) => {
  const userId = Number(c.req.param('userId'))
  if (!Number.isFinite(userId) || userId <= 0) return badRequest(c, '无效用户')
  setJimengUserSessionAssignment(userId, null)
  return success(c, { user_id: userId, session_id: null })
})

// GET /jimeng/drama-assignments — 项目 → Session 分配
app.get('/drama-assignments', (c) => {
  const keyword = String(c.req.query('keyword') || c.req.query('q') || '').trim()
  const assignedOnly = c.req.query('assigned_only') === '1' || c.req.query('assignedOnly') === '1'
  const sessions = listJimengWebSessions()
  const liveSessionIds = new Set(sessions.map(s => s.id))
  pruneJimengDramaSessionAssignments(liveSessionIds)
  const assignmentMap = new Map(
    listJimengDramaSessionAssignments().map(item => [item.drama_id, item]),
  )
  let dramas = db.select({
    id: schema.dramas.id,
    title: schema.dramas.title,
    status: schema.dramas.status,
    updatedAt: schema.dramas.updatedAt,
  }).from(schema.dramas).where(isNull(schema.dramas.deletedAt)).orderBy(desc(schema.dramas.updatedAt)).all()
  dramas = dramas.filter(d => d.status !== 'archived')
  if (keyword) dramas = dramas.filter(d => String(d.title || '').includes(keyword))
  if (assignedOnly) dramas = dramas.filter(d => assignmentMap.has(d.id))
  const items = dramas.map((drama) => {
    const assigned = assignmentMap.get(drama.id)
    const session = assigned ? getJimengWebSession(assigned.session_id) : null
    return {
      drama_id: drama.id,
      title: drama.title,
      status: drama.status,
      session_id: assigned?.session_id || null,
      session_label: session?.label || assigned?.session_label || null,
      updated_at: assigned?.updated_at || null,
    }
  })
  return success(c, {
    items,
    total: items.length,
    assigned_count: assignmentMap.size,
  })
})

// PUT /jimeng/drama-assignments — 批量保存项目 → Session
app.put('/drama-assignments', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const rawItems = Array.isArray(body.items) ? body.items : []
  const items = rawItems.map((item: Record<string, unknown>) => ({
    drama_id: Number(item.drama_id ?? item.dramaId),
    session_id: item.session_id != null
      ? String(item.session_id)
      : (item.sessionId != null ? String(item.sessionId) : null),
  })).filter((item: { drama_id: number; session_id: string | null }) =>
    Number.isFinite(item.drama_id) && item.drama_id > 0,
  )

  try {
    const saved = setJimengDramaSessionAssignments(items)
    logActivity(getAuthUser(c), {
      action: 'jimeng.drama_assignments.update',
      summary: `更新通道4项目账号分配（${saved.length} 条）`,
      metadata: { count: saved.length },
    })
    return success(c, { items: saved })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// PUT /jimeng/drama-assignments/:dramaId — 单个项目分配
app.put('/drama-assignments/:dramaId', async (c) => {
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  const body = await c.req.json().catch(() => ({}))
  const sessionId = body.session_id != null
    ? String(body.session_id)
    : (body.sessionId != null ? String(body.sessionId) : null)
  try {
    const assigned = setJimengDramaSessionAssignment(dramaId, sessionId)
    logActivity(getAuthUser(c), {
      action: 'jimeng.drama_assignment.update',
      summary: assigned
        ? `为项目 #${dramaId} 指定通道4 Session`
        : `清除项目 #${dramaId} 的通道4 Session 指定`,
      metadata: { drama_id: dramaId, session_id: assigned },
    })
    return success(c, { drama_id: dramaId, session_id: assigned })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

// DELETE /jimeng/drama-assignments/:dramaId — 清除单个项目分配
app.delete('/drama-assignments/:dramaId', (c) => {
  const dramaId = Number(c.req.param('dramaId'))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return badRequest(c, '无效项目')
  setJimengDramaSessionAssignment(dramaId, null)
  return success(c, { drama_id: dramaId, session_id: null })
})

// GET /jimeng/access-settings — 通道4 团队提交成功率
app.get('/access-settings', (c) => success(c, listJimengAccessSettingsForAdmin()))

// PUT /jimeng/access-settings — 保存通道4 团队提交成功率
app.put('/access-settings', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const teamsInput = Array.isArray(body.teams) ? body.teams : []
  const teams: JimengTeamAccessRule[] = teamsInput.map((item: any) => ({
    team_id: Number(item?.team_id ?? item?.teamId),
    success_rate: Number(item?.success_rate ?? item?.successRate),
  })).filter((item: JimengTeamAccessRule) => Number.isFinite(item.team_id) && item.team_id > 0)

  const saved = setJimengAccessSettings({
    enabled: body.enabled !== false && body.enabled !== 0 && body.enabled !== '0',
    default_success_rate: Number(body.default_success_rate ?? body.defaultSuccessRate),
    teams,
  })

  logActivity(getAuthUser(c), {
    action: 'jimeng.access_settings.update',
    summary: `更新通道4团队提交成功率（默认 ${saved.default_success_rate}% · ${saved.teams.length} 条团队规则）`,
    metadata: {
      enabled: saved.enabled,
      default_success_rate: saved.default_success_rate,
      teams: saved.teams,
    },
  })

  return success(c, listJimengAccessSettingsForAdmin())
})

export default app
