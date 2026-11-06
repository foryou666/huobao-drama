import { Hono } from 'hono'
import { requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { success, badRequest, notFound } from '../utils/response.js'
import { logActivity } from '../services/activity.js'
import {
  clearXyqWebSession,
  deleteXyqWebSession,
  getActiveXyqSessionId,
  getXyqWebSession,
  listXyqWebSessions,
  setActiveXyqWebSession,
  setXyqWebSession,
  toPublicXyqSession,
} from '../services/xyq-web-session.js'
import { getXyqUserCredit, receiveXyqDailyCredit, validateXyqSession } from '../services/xyq-web-client.js'
import { getXyqSessionStatus, listXyqSessionSummaries } from '../utils/xyq-web-video-options.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAdmin)

async function validateSessionEntry(session: ReturnType<typeof getXyqWebSession>) {
  if (!session) return false
  return validateXyqSession(session)
}

app.get('/sessions', async (c) => {
  const items = await listXyqSessionSummaries()
  return success(c, {
    active_id: getActiveXyqSessionId(),
    items,
    configured: items.length > 0,
  })
})

app.get('/session', async (c) => {
  const status = await getXyqSessionStatus()
  const items = await listXyqSessionSummaries()
  return success(c, {
    ...status,
    active_id: getActiveXyqSessionId(),
    sessions: items,
  })
})

app.put('/session', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const accessKey = String(body.access_key || body.accessKey || body.api_key || body.apiKey || body.key || '').trim()
  const id = body.id ? String(body.id) : undefined
  const hasCookieField = Object.prototype.hasOwnProperty.call(body, 'cookie')
  if (!accessKey && !id) return badRequest(c, '请提供 access_key')

  try {
    const saved = setXyqWebSession({
      id,
      access_key: accessKey || undefined,
      cookie: hasCookieField ? (body.cookie == null ? null : String(body.cookie)) : undefined,
      label: body.label != null ? String(body.label) : undefined,
      set_active: body.set_active !== false && body.set_active !== 0 && body.set_active !== '0',
    })
    const valid = await validateSessionEntry(saved)
    return success(c, {
      configured: true,
      valid,
      ...toPublicXyqSession(saved, getActiveXyqSessionId()),
    })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

app.put('/session/:id/active', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, 'id is required')
  try {
    const saved = setActiveXyqWebSession(id)
    const valid = await validateSessionEntry(saved)
    return success(c, { id: saved.id, valid, is_active: true })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

app.delete('/session/:id', (c) => {
  const id = String(c.req.param('id') || '').trim()
  if (!id) return badRequest(c, 'id is required')
  const ok = deleteXyqWebSession(id)
  if (!ok) return notFound(c, 'Access Key 不存在')
  return success(c, {
    deleted: true,
    active_id: getActiveXyqSessionId(),
  })
})

app.delete('/session', (c) => {
  clearXyqWebSession()
  return success(c, { cleared: true })
})

app.post('/session/validate', async (c) => {
  const session = getXyqWebSession()
  if (!session) return badRequest(c, '小云雀 Access Key 未配置')
  const valid = await validateSessionEntry(session)
  return success(c, { valid, id: session.id, user: getAuthUser(c).username })
})

app.post('/session/:id/validate', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  const session = getXyqWebSession(id)
  if (!session) return notFound(c, 'Access Key 不存在')
  const valid = await validateSessionEntry(session)
  return success(c, { valid, id: session.id, user: getAuthUser(c).username })
})

function formatXyqCreditPayload(credit: Awaited<ReturnType<typeof getXyqUserCredit>>) {
  if (!credit) return null
  return {
    gift_credit: credit.giftCredit,
    free_credit: credit.freeCredit,
    purchase_credit: credit.purchaseCredit,
    vip_credit: credit.vipCredit,
    total_credit: credit.totalCredit,
    credit_expire_at: credit.creditExpireAt,
    credit_expire_at_iso: credit.creditExpireAtIso,
  }
}

// POST /xyq/session/:id/check-in — 模拟网页每日首次打开自动签到
app.post('/session/:id/check-in', async (c) => {
  const id = String(c.req.param('id') || '').trim()
  const session = getXyqWebSession(id)
  if (!session) return notFound(c, 'Access Key 不存在')
  try {
    const result = await receiveXyqDailyCredit(session)
    logActivity(getAuthUser(c), {
      action: 'xyq.session.check_in',
      summary: `通道5签到 ${session.label || session.id}${result.received ? ` +${result.receiveQuota}` : ''}`,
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
      credit: formatXyqCreditPayload(result.credit),
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '签到失败')
  }
})

// POST /xyq/sessions/check-in — 全部账号签到
app.post('/sessions/check-in', async (c) => {
  const sessions = listXyqWebSessions()
  if (!sessions.length) return badRequest(c, '尚未配置任何 Access Key')
  const items: Array<Record<string, unknown>> = []
  let receivedCount = 0
  let totalQuota = 0
  for (const session of sessions) {
    try {
      const result = await receiveXyqDailyCredit(session)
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
        credit: formatXyqCreditPayload(result.credit),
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
    action: 'xyq.sessions.check_in',
    summary: `通道5批量签到：成功领取 ${receivedCount}/${sessions.length}，共 ${totalQuota} 积分`,
    metadata: { received_count: receivedCount, total_quota: totalQuota, total: sessions.length },
  })
  return success(c, {
    total: sessions.length,
    received_count: receivedCount,
    total_quota: totalQuota,
    items,
  })
})

app.get('/sessions/count', (c) => {
  return success(c, { count: listXyqWebSessions().length })
})

export default app
