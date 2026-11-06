import { Hono } from 'hono'
import { success, badRequest, forbidden } from '../utils/response.js'
import { requireAuth, requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import {
  getUserBalance,
  grantCredits,
  deductCredits,
  clearCredits,
  listCreditPricing,
  listCreditTransactions,
  updateCreditPricing,
} from '../services/credits.js'
import { buildPricingCatalog } from '../services/pricing-catalog.js'
import { userCanSeeSpecialOffer, userIsSpecialInviteMember } from '../services/special-offer-access.js'
import { buildSpecialOfferPriceHighlights } from '../services/special-offer-price-sheet.js'
import {
  getAistarslabChannelEnabledMap,
  setAistarslabChannelEnabled,
} from '../utils/aistarslab-channel-settings.js'
import {
  getChengmengModelEnabledMap,
  setChengmengModelEnabled,
} from '../utils/chengmeng-model-settings.js'
import { db, schema } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { logActivity } from '../services/activity.js'
import { resolveAuditScope } from '../services/team-audit.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAuth)

app.get('/balance', (c) => {
  const user = getAuthUser(c)
  return success(c, { balance: getUserBalance(user.id) })
})

app.get('/transactions', (c) => {
  const user = getAuthUser(c)
  const all = c.req.query('all') === '1'
  const team = c.req.query('team') === '1'
  const teamId = c.req.query('team_id') ? Number(c.req.query('team_id')) : undefined
  const userIdParam = c.req.query('user_id') ? Number(c.req.query('user_id')) : undefined
  const adminOnly = c.req.query('admin_only') === '1'
  const actionsRaw = String(c.req.query('actions') || '').trim()
  const actions = actionsRaw
    ? actionsRaw.split(',').map((s) => s.trim()).filter(Boolean)
    : undefined
  const limit = Number(c.req.query('limit') || 50)
  const offset = Number(c.req.query('offset') || 0)

  // 管理员加减明细仅管理员可查
  if (adminOnly && user.role !== 'admin') {
    return forbidden(c, '需要管理员权限')
  }

  const resolved = resolveAuditScope(c, user, { all, team, teamId, userId: userIdParam })
  if (!resolved.ok) return resolved.response
  const { scope } = resolved
  const result = listCreditTransactions({
    userIds: scope.userIds,
    limit,
    offset,
    adminOnly,
    actions,
  })
  return success(c, { ...result, scope: scope.mode, team_id: scope.teamId ?? null })
})

app.get('/pricing', (c) => success(c, {
  items: listCreditPricing(),
  aistarslab_channel_enabled: getAistarslabChannelEnabledMap(),
  chengmeng_model_enabled: getChengmengModelEnabledMap(),
}))

/** 价格表只对能看到特价通道的账号开放。专用链接用户只看特价价目。 */
app.get('/pricing-catalog', (c) => {
  const user = getAuthUser(c)
  if (!userCanSeeSpecialOffer(user.id)) return forbidden(c, '价格表不可用')
  const highlights = buildSpecialOfferPriceHighlights()
  if (userIsSpecialInviteMember(user.id)) {
    const items = highlights.reduce((n, block) => n + block.lines.length, 0)
    return success(c, {
      audience: 'special',
      highlights,
      groups: [],
      stats: { groups: highlights.length, items },
      note: '',
    })
  }
  const catalog = buildPricingCatalog()
  catalog.groups = catalog.groups.filter((g) => g.id !== 'video-special' && g.id !== 'video-special-2')
  catalog.stats = {
    groups: catalog.groups.length,
    items: catalog.groups.reduce((n, g) => n + g.items.length, 0),
  }
  return success(c, { ...catalog, audience: 'full', highlights })
})

app.put('/chengmeng-models/:modelId/enabled', requireAdmin, async (c) => {
  const modelId = String(c.req.param('modelId') || '').trim()
  if (!modelId) return badRequest(c, 'modelId is required')
  const body = await c.req.json()
  const enabled = body.enabled !== false && body.enabled !== 0 && body.enabled !== '0'
  setChengmengModelEnabled(modelId, enabled)
  logActivity(getAuthUser(c), {
    action: 'credits.chengmeng_model.update',
    summary: `橙盟通道1 模型 ${modelId} ${enabled ? '启用' : '禁用'}`,
    metadata: { model_id: modelId, enabled },
  })
  return success(c, { model_id: modelId, enabled })
})

app.put('/aistarslab-channels/:channel/enabled', requireAdmin, async (c) => {
  const channel = String(c.req.param('channel') || '').trim()
  if (!channel) return badRequest(c, 'channel is required')
  const body = await c.req.json()
  const enabled = body.enabled !== false && body.enabled !== 0 && body.enabled !== '0'
  setAistarslabChannelEnabled(channel, enabled)
  logActivity(getAuthUser(c), {
    action: 'credits.aistarslab_channel.update',
    summary: `Seedance VIP 线路 ${channel} ${enabled ? '启用' : '禁用'}`,
    metadata: { channel, enabled },
  })
  return success(c, { channel, enabled })
})

app.put('/pricing/:action', requireAdmin, async (c) => {
  const action = c.req.param('action')
  const body = await c.req.json()
  const cost = Number(body.cost)
  if (!Number.isFinite(cost) || cost < 0) return badRequest(c, 'cost 必须是非负整数')
  updateCreditPricing(action, cost, body.label, body.description)
  logActivity(getAuthUser(c), {
    action: 'credits.pricing.update',
    summary: `更新积分定价：${action} → ${cost}`,
    metadata: { action, cost },
  })
  return success(c)
})

function assertActiveCreditTarget(userId: number) {
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  if (!user) return { ok: false as const, message: '用户不存在' }
  if (!user.isActive) return { ok: false as const, message: '该用户已冻结，无法调整积分' }
  return { ok: true as const, user }
}

app.post('/grant', requireAdmin, async (c) => {
  const body = await c.req.json()
  const userId = Number(body.user_id)
  const amount = Number(body.amount)
  if (!userId) return badRequest(c, 'user_id is required')
  const targetCheck = assertActiveCreditTarget(userId)
  if (!targetCheck.ok) return badRequest(c, targetCheck.message)
  const admin = getAuthUser(c)
  const result = grantCredits(userId, amount, admin.id, body.summary)
  if (!result.ok) return badRequest(c, result.message || '充值失败')
  const targetUser = targetCheck.user
  const targetName = targetUser?.displayName || targetUser?.username
  const grantSummary = body.summary
    || (targetName
      ? `为用户 #${userId}（${targetName}）充值 ${amount} 积分`
      : `为用户 #${userId} 充值 ${amount} 积分`)
  logActivity(admin, {
    action: 'credits.grant',
    summary: grantSummary,
    resourceType: 'user',
    resourceId: userId,
    metadata: { amount, balance: result.balance },
  })
  return success(c, { balance: result.balance, transaction_id: result.transactionId })
})

app.post('/deduct', requireAdmin, async (c) => {
  const body = await c.req.json()
  const userId = Number(body.user_id)
  const amount = Number(body.amount)
  if (!userId) return badRequest(c, 'user_id is required')
  const targetCheck = assertActiveCreditTarget(userId)
  if (!targetCheck.ok) return badRequest(c, targetCheck.message)
  const admin = getAuthUser(c)
  const result = deductCredits(userId, amount, admin.id, body.summary)
  if (!result.ok) return badRequest(c, result.message || '扣减失败')
  const targetUser = targetCheck.user
  const targetName = targetUser?.displayName || targetUser?.username
  const deductSummary = body.summary
    || (targetName
      ? `为用户 #${userId}（${targetName}）扣减 ${amount} 积分`
      : `为用户 #${userId} 扣减 ${amount} 积分`)
  logActivity(admin, {
    action: 'credits.deduct',
    summary: deductSummary,
    resourceType: 'user',
    resourceId: userId,
    metadata: { amount, balance: result.balance },
  })
  return success(c, { balance: result.balance, transaction_id: result.transactionId })
})

app.post('/clear', requireAdmin, async (c) => {
  const body = await c.req.json()
  const userId = Number(body.user_id)
  if (!userId) return badRequest(c, 'user_id is required')
  const targetCheck = assertActiveCreditTarget(userId)
  if (!targetCheck.ok) return badRequest(c, targetCheck.message)
  const admin = getAuthUser(c)
  const result = clearCredits(userId, admin.id, body.summary)
  if (!result.ok) return badRequest(c, result.message || '清零失败')
  const targetUser = targetCheck.user
  const targetName = targetUser?.displayName || targetUser?.username
  const clearedAmount = result.cost
  const clearSummary = body.summary
    || (targetName
      ? `为用户 #${userId}（${targetName}）清零积分（${clearedAmount} 积分）`
      : `为用户 #${userId} 清零积分（${clearedAmount} 积分）`)
  logActivity(admin, {
    action: 'credits.clear',
    summary: clearSummary,
    resourceType: 'user',
    resourceId: userId,
    metadata: { cleared: clearedAmount, balance: result.balance },
  })
  return success(c, { balance: result.balance, cleared: clearedAmount, transaction_id: result.transactionId })
})

export default app
