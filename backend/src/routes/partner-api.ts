/**
 * 合作商 Agent API（Bearer pk_… Token，挂在 requireAuth 之前）
 * 前缀：/api/v1/partner/v1
 */
import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { createMiddleware } from 'hono/factory'
import { db, schema } from '../db/index.js'
import { success, created, badRequest, unauthorized, forbidden, notFound, paymentRequired } from '../utils/response.js'
import {
  findPartnerJobByIdempotency,
  getInternalApiBase,
  getPartnerJobForResource,
  partnerBalance,
  partnerTransactions,
  recordPartnerJob,
  resolvePartnerToken,
  serializePartner,
  serializePartnerVideo,
  signPartnerWalletJwt,
  type PartnerAuthContext,
} from '../services/partners.js'

type PartnerVars = { partnerAuth: PartnerAuthContext }

const app = new Hono<{ Variables: PartnerVars }>()

function parseBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

const requirePartnerToken = createMiddleware<{ Variables: PartnerVars }>(async (c, next) => {
  const raw = parseBearer(c.req.header('Authorization'))
  if (!raw) return unauthorized(c, '缺少合作商 Token（Authorization: Bearer pk_…）')
  const ctx = resolvePartnerToken(raw)
  if (!ctx) return unauthorized(c, '合作商 Token 无效或已吊销')
  c.set('partnerAuth', ctx)
  await next()
})

app.use('/*', requirePartnerToken)

app.get('/me', (c) => {
  const { partner } = c.get('partnerAuth')
  return success(c, serializePartner(partner))
})

app.get('/balance', (c) => {
  const { partner } = c.get('partnerAuth')
  return success(c, partnerBalance(partner))
})

app.get('/transactions', (c) => {
  const { partner } = c.get('partnerAuth')
  const limit = Number(c.req.query('limit') || 50)
  const offset = Number(c.req.query('offset') || 0)
  return success(c, partnerTransactions(partner, limit, offset))
})

function partnerUserIdFrom(c: { req: { header: (n: string) => string | undefined } }, body: Record<string, unknown>) {
  return String(
    c.req.header('X-Partner-User-Id')
    || body.partner_user_id
    || body.partnerUserId
    || '',
  ).trim() || 'unknown'
}

function idempotencyFrom(c: { req: { header: (n: string) => string | undefined } }, body: Record<string, unknown>) {
  return String(
    c.req.header('Idempotency-Key')
    || body.idempotency_key
    || body.idempotencyKey
    || '',
  ).trim()
}

/** POST /videos — 代理提交视频，成片落主站，扣代理钱包积分 */
app.post('/videos', async (c) => {
  const { partner, user } = c.get('partnerAuth')
  let body: Record<string, unknown>
  try {
    body = await c.req.json()
  } catch {
    return badRequest(c, 'invalid json')
  }

  const partnerUserId = partnerUserIdFrom(c, body)
  const idem = idempotencyFrom(c, body)
  if (idem) {
    const existing = findPartnerJobByIdempotency(partner.id, idem)
    if (existing) {
      const [row] = db.select().from(schema.videoGenerations)
        .where(eq(schema.videoGenerations.id, existing.resourceId)).all()
      if (row && !row.deletedAt) {
        return success(c, {
          ...serializePartnerVideo(row, { partner_id: partner.id, partner_user_id: existing.partnerUserId }),
          idempotent_replay: true,
        })
      }
    }
  }

  if (!partner.dramaId) return badRequest(c, '合作商尚未配置成片剧本，请联系主站管理员')

  // 强制归属主站合作商剧本；禁止指定会话/绕过计费字段
  const forward: Record<string, unknown> = { ...body }
  delete forward.partner_user_id
  delete forward.partnerUserId
  delete forward.idempotency_key
  delete forward.idempotencyKey
  delete forward.jimeng_session_id
  delete forward.jimengSessionId
  delete forward.xyq_session_id
  delete forward.coze_session_id
  delete forward.funshion_session_id
  delete forward.reuse_generation_id
  delete forward.reuseGenerationId
  forward.drama_id = partner.dramaId
  if (forward.episode_id == null && forward.episodeId == null) {
    const [ep] = db.select().from(schema.episodes)
      .where(eq(schema.episodes.dramaId, partner.dramaId))
      .all()
    if (ep) forward.episode_id = ep.id
  }

  const jwt = await signPartnerWalletJwt(user)
  const url = `${getInternalApiBase()}/api/v1/videos`
  let upstream: Response
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Partner-Id': String(partner.id),
        'X-Partner-User-Id': partnerUserId,
        ...(idem ? { 'Idempotency-Key': idem } : {}),
      },
      body: JSON.stringify(forward),
    })
  } catch (err: any) {
    return badRequest(c, `主站内部调用失败: ${err?.message || err}`)
  }

  const text = await upstream.text()
  let json: any
  try { json = JSON.parse(text) } catch { json = { raw: text } }

  if (upstream.status === 402 || json?.code === 402) {
    return paymentRequired(c, json?.message || '代理积分不足', json?.data || {})
  }
  if (!upstream.ok || (json?.code && json.code >= 400)) {
    return c.json({ code: json?.code || upstream.status, message: json?.message || text.slice(0, 400) }, upstream.status as any)
  }

  const data = json?.data ?? json
  const videoId = Number(data?.id)
  if (!Number.isFinite(videoId) || videoId <= 0) {
    return badRequest(c, '主站未返回有效视频 id')
  }

  try {
    recordPartnerJob({
      partnerId: partner.id,
      partnerUserId,
      idempotencyKey: idem || null,
      resourceType: 'video',
      resourceId: videoId,
      requestMeta: {
        model: data?.model || forward.model,
        duration: data?.duration || forward.duration,
      },
    })
  } catch (err: any) {
    // 幂等冲突：并发下可能已写入，忽略
    if (!/UNIQUE|unique/i.test(String(err?.message || ''))) {
      console.warn('[partner] record job failed', err?.message || err)
    }
  }

  // 补充 credit 流水元数据
  const creditTxId = Number(data?.credit_transaction_id || data?.creditTransactionId || 0)
  if (creditTxId > 0) {
    try {
      const [tx] = db.select().from(schema.creditTransactions)
        .where(eq(schema.creditTransactions.id, creditTxId)).all()
      if (tx) {
        let meta: Record<string, unknown> = {}
        try { meta = tx.metadata ? JSON.parse(tx.metadata) : {} } catch { meta = {} }
        meta.partner_id = partner.id
        meta.partner_user_id = partnerUserId
        if (idem) meta.idempotency_key = idem
        db.update(schema.creditTransactions)
          .set({ metadata: JSON.stringify(meta) })
          .where(eq(schema.creditTransactions.id, creditTxId))
          .run()
      }
    } catch { /* ignore */ }
  }

  const [row] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, videoId)).all()
  if (!row) return created(c, { id: videoId, status: data?.status || 'processing', partner_id: partner.id, partner_user_id: partnerUserId })

  return created(c, serializePartnerVideo(row, { partner_id: partner.id, partner_user_id: partnerUserId }))
})

app.get('/videos/:id', (c) => {
  const { partner } = c.get('partnerAuth')
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')

  const [row] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, id)).all()
  if (!row || row.deletedAt) return notFound(c, '视频不存在')

  const job = getPartnerJobForResource(partner.id, 'video', id)
  const owned = row.userId === partner.userId || !!job
  if (!owned) return forbidden(c, '无权访问该视频')

  return success(c, serializePartnerVideo(row, {
    partner_id: partner.id,
    partner_user_id: job?.partnerUserId || null,
  }))
})

export default app
