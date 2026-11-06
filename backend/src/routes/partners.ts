/**
 * 主站管理员：合作商 CRUD / Token 签发吊销 / 批发充值
 * 前缀：/api/v1/partners（需 admin JWT）
 */
import { Hono } from 'hono'
import { success, created, badRequest, notFound } from '../utils/response.js'
import { requireAuth, requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { grantCredits } from '../services/credits.js'
import { logActivity } from '../services/activity.js'
import {
  createPartner,
  getPartnerById,
  issuePartnerToken,
  listPartnerTokens,
  listPartners,
  revokePartnerToken,
  serializePartner,
  updatePartner,
} from '../services/partners.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAuth, requireAdmin)

app.get('/', (c) => success(c, { items: listPartners().map(serializePartner) }))

app.get('/:id', (c) => {
  const id = Number(c.req.param('id'))
  const partner = getPartnerById(id)
  if (!partner) return notFound(c, '合作商不存在')
  return success(c, {
    ...serializePartner(partner),
    tokens: listPartnerTokens(id),
  })
})

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  try {
    const result = createPartner({
      code: body.code,
      name: body.name,
      siteName: body.site_name ?? body.siteName,
      logoUrl: body.logo_url ?? body.logoUrl,
      publicBaseUrl: body.public_base_url ?? body.publicBaseUrl,
      initialCredits: body.initial_credits ?? body.initialCredits,
      password: body.password,
    })
    const admin = getAuthUser(c)
    let token: ReturnType<typeof issuePartnerToken> | null = null
    if (body.issue_token !== false) {
      token = issuePartnerToken(result.partner.id, body.token_name || 'default')
    }
    logActivity(admin, {
      action: 'partner.create',
      summary: `创建合作商 ${result.partner.code}`,
      resourceType: 'partner',
      resourceId: result.partner.id,
      metadata: { user_id: result.partner.user_id, drama_id: result.partner.drama_id },
    })
    return created(c, {
      ...result.partner,
      wallet_password: result.wallet_password,
      token: token?.token || null,
      token_id: token?.id || null,
      token_prefix: token?.token_prefix || null,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '创建失败')
  }
})

app.patch('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => ({}))
  try {
    const partner = updatePartner(id, {
      name: body.name,
      siteName: body.site_name ?? body.siteName,
      logoUrl: body.logo_url ?? body.logoUrl,
      publicBaseUrl: body.public_base_url ?? body.publicBaseUrl,
      isActive: body.is_active ?? body.isActive,
    })
    logActivity(getAuthUser(c), {
      action: 'partner.update',
      summary: `更新合作商 #${id}`,
      resourceType: 'partner',
      resourceId: id,
      metadata: body,
    })
    return success(c, partner)
  } catch (err: any) {
    return badRequest(c, err?.message || '更新失败')
  }
})

app.post('/:id/tokens', async (c) => {
  const id = Number(c.req.param('id'))
  const body = await c.req.json().catch(() => ({}))
  try {
    const token = issuePartnerToken(id, body.name || 'default')
    logActivity(getAuthUser(c), {
      action: 'partner.token.issue',
      summary: `签发合作商 Token #${id}`,
      resourceType: 'partner',
      resourceId: id,
      metadata: { token_id: token.id, prefix: token.token_prefix },
    })
    return created(c, token)
  } catch (err: any) {
    return badRequest(c, err?.message || '签发失败')
  }
})

app.get('/:id/tokens', (c) => {
  const id = Number(c.req.param('id'))
  if (!getPartnerById(id)) return notFound(c, '合作商不存在')
  return success(c, { items: listPartnerTokens(id) })
})

app.delete('/:id/tokens/:tokenId', (c) => {
  const id = Number(c.req.param('id'))
  const tokenId = Number(c.req.param('tokenId'))
  try {
    const result = revokePartnerToken(id, tokenId)
    logActivity(getAuthUser(c), {
      action: 'partner.token.revoke',
      summary: `吊销合作商 Token #${tokenId}`,
      resourceType: 'partner',
      resourceId: id,
      metadata: { token_id: tokenId },
    })
    return success(c, result)
  } catch (err: any) {
    return badRequest(c, err?.message || '吊销失败')
  }
})

/** 给合作商代理钱包充值批发积分 */
app.post('/:id/grant', async (c) => {
  const id = Number(c.req.param('id'))
  const partner = getPartnerById(id)
  if (!partner) return notFound(c, '合作商不存在')
  const body = await c.req.json().catch(() => ({}))
  const amount = Number(body.amount)
  if (!Number.isFinite(amount) || amount <= 0) return badRequest(c, 'amount 必须为正数')
  const admin = getAuthUser(c)
  const result = grantCredits(
    partner.userId,
    amount,
    admin.id,
    body.summary || `合作商 ${partner.code} 批发充值 ${amount}`,
  )
  if (!result.ok) return badRequest(c, result.message || '充值失败')
  logActivity(admin, {
    action: 'partner.grant',
    summary: `为合作商 ${partner.code} 充值 ${amount} 积分`,
    resourceType: 'partner',
    resourceId: id,
    metadata: { amount, balance: result.balance, user_id: partner.userId },
  })
  return success(c, {
    partner_id: id,
    user_id: partner.userId,
    balance: result.balance,
    transaction_id: result.transactionId,
  })
})

export default app
