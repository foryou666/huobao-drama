import { Hono } from 'hono'
import { and, desc, eq, isNull, like, or, sql } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  type AuthVariables,
  getAuthUser,
  requireAdmin,
} from '../middleware/auth.js'
import { badRequest, notFound, success } from '../utils/response.js'
import { tryChargeUser, tryRefundCharge, CREDIT_ACTIONS } from '../utils/credit-charge.js'
import {
  SCRIPT_WORKSHOP_PENDING_HINT,
  SCRIPT_WORKSHOP_ORDER_STATUS,
  SCRIPT_WORKSHOP_TIERS,
  SCRIPT_WORKSHOP_TIER_KEYS,
  isScriptWorkshopTier,
  scriptWorkshopCredits,
  type ScriptWorkshopTierKey,
} from '../constants/script-workshop.js'

const app = new Hono<{ Variables: AuthVariables }>()

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw?.trim()) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

/** tropes 种子可能是顿号字符串，统一成 string[]，避免前端 .join 崩页 */
function parseTropes(raw: string | null | undefined): string[] {
  const parsed = parseJson<unknown>(raw, null)
  if (Array.isArray(parsed)) {
    return parsed.map((x) => String(x || '').trim()).filter(Boolean)
  }
  if (typeof parsed === 'string' && parsed.trim()) {
    return parsed.split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
  }
  const plain = String(raw || '').trim()
  if (!plain) return []
  // 非 JSON 的纯文本顿号串
  if (!plain.startsWith('[') && !plain.startsWith('"')) {
    return plain.split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
  }
  return []
}

function tierCreditAction(tier: ScriptWorkshopTierKey) {
  if (tier === 'junior') return CREDIT_ACTIONS.SCRIPT_WORKSHOP_JUNIOR
  if (tier === 'middle') return CREDIT_ACTIONS.SCRIPT_WORKSHOP_MIDDLE
  return CREDIT_ACTIONS.SCRIPT_WORKSHOP_SENIOR
}

function makeOrderNo() {
  const ts = Date.now().toString(36).toUpperCase()
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `SW${ts}${rnd}`
}

function publishedWhere() {
  return and(
    eq(schema.scriptWorkshopScripts.status, 'published'),
    isNull(schema.scriptWorkshopScripts.deletedAt),
  )
}

/** 只接受本站 static 封面，拒绝外链 */
function localCover(url: string | null | undefined) {
  const raw = String(url || '').trim()
  if (!raw) return ''
  if (raw.startsWith('/static/script-workshop/')) return raw
  // 历史外链一律不返回，避免前端继续打其它网站
  if (/^https?:\/\//i.test(raw)) return ''
  if (raw.startsWith('/static/')) return raw
  return ''
}

function toListItem(row: typeof schema.scriptWorkshopScripts.$inferSelect) {
  const tier = isScriptWorkshopTier(row.tier) ? row.tier : 'junior'
  const tierMeta = SCRIPT_WORKSHOP_TIERS[tier]
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    cover: localCover(row.cover),
    tier,
    tier_label: tierMeta.label,
    price_yuan: tierMeta.priceYuan,
    credits_cost: scriptWorkshopCredits(tier),
    market: row.market || '',
    target_audience: row.targetAudience || '',
    theme_type: row.themeType || '',
    script_type: row.scriptType || '',
    tropes: parseTropes(row.tropes),
    episode_count: row.episodeCount,
    word_count: row.wordCount,
    rating_score: row.ratingScore,
    rating_level: row.ratingLevel || '',
    buyout: Number(row.buyout) === 1,
    sort_order: row.sortOrder,
  }
}

function toDetail(row: typeof schema.scriptWorkshopScripts.$inferSelect) {
  const base = toListItem(row)
  return {
    ...base,
    core_setting: row.coreSetting || '',
    world_view: row.worldView || '',
    core_highlights: row.coreHighlights || '',
    character_profile: parseJson<any[]>(row.characterProfile, []),
    content: parseJson<any[]>(row.content, []),
    trial_note: '可试读：故事梗概、人物小传、正文前三集',
  }
}

function toOrderPublic(row: typeof schema.scriptWorkshopOrders.$inferSelect, extra: Record<string, unknown> = {}) {
  const tier = isScriptWorkshopTier(row.tier) ? row.tier : 'junior'
  return {
    id: row.id,
    order_no: row.orderNo,
    script_id: row.scriptId,
    script_title: row.scriptTitle,
    tier,
    tier_label: SCRIPT_WORKSHOP_TIERS[tier].label,
    price_yuan: row.priceYuan,
    credits_cost: row.creditsCost,
    status: row.status,
    status_label:
      row.status === SCRIPT_WORKSHOP_ORDER_STATUS.FULFILLED
        ? '已下发'
        : row.status === SCRIPT_WORKSHOP_ORDER_STATUS.CANCELLED
          ? '已取消'
          : '待人工确权',
    user_hint: row.userHint || SCRIPT_WORKSHOP_PENDING_HINT,
    admin_note: row.adminNote || '',
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    fulfilled_at: row.fulfilledAt,
    ...extra,
  }
}

app.get('/meta', (c) => {
  return success(c, {
    title: '剧本工场',
    pending_hint: SCRIPT_WORKSHOP_PENDING_HINT,
    tiers: SCRIPT_WORKSHOP_TIER_KEYS.map((key) => {
      const t = SCRIPT_WORKSHOP_TIERS[key]
      return {
        key,
        label: t.label,
        price_yuan: t.priceYuan,
        credits_cost: scriptWorkshopCredits(key),
        blurb: t.blurb,
        produce: t.produce,
        scene: t.scene,
      }
    }),
  })
})

app.get('/', (c) => {
  const tierRaw = String(c.req.query('tier') || '').trim()
  const market = String(c.req.query('market') || '').trim()
  const audience = String(c.req.query('audience') || '').trim()
  const keyword = String(c.req.query('q') || '').trim()

  const filters = [publishedWhere()]
  if (tierRaw && isScriptWorkshopTier(tierRaw)) {
    filters.push(eq(schema.scriptWorkshopScripts.tier, tierRaw))
  }
  if (market && market !== '全部') {
    filters.push(eq(schema.scriptWorkshopScripts.market, market))
  }
  if (audience && audience !== '全部') {
    filters.push(eq(schema.scriptWorkshopScripts.targetAudience, audience))
  }
  if (keyword) {
    const likeKey = `%${keyword}%`
    filters.push(or(
      like(schema.scriptWorkshopScripts.title, likeKey),
      like(schema.scriptWorkshopScripts.themeType, likeKey),
      like(schema.scriptWorkshopScripts.coreSetting, likeKey),
      like(schema.scriptWorkshopScripts.coreHighlights, likeKey),
    )!)
  }

  const rows = db
    .select()
    .from(schema.scriptWorkshopScripts)
    .where(and(...filters))
    .orderBy(schema.scriptWorkshopScripts.sortOrder, schema.scriptWorkshopScripts.id)
    .all()

  const markets = [...new Set(
    db.select({ market: schema.scriptWorkshopScripts.market })
      .from(schema.scriptWorkshopScripts)
      .where(publishedWhere())
      .all()
      .map((r) => r.market)
      .filter(Boolean),
  )] as string[]

  const audiences = [...new Set(
    db.select({ audience: schema.scriptWorkshopScripts.targetAudience })
      .from(schema.scriptWorkshopScripts)
      .where(publishedWhere())
      .all()
      .map((r) => r.audience)
      .filter(Boolean),
  )] as string[]

  return success(c, {
    items: rows.map(toListItem),
    total: rows.length,
    markets,
    audiences,
    tiers: SCRIPT_WORKSHOP_TIER_KEYS.map((key) => ({
      key,
      label: SCRIPT_WORKSHOP_TIERS[key].label,
      price_yuan: SCRIPT_WORKSHOP_TIERS[key].priceYuan,
      credits_cost: scriptWorkshopCredits(key),
    })),
  })
})

app.get('/orders/mine', (c) => {
  const user = getAuthUser(c)
  const rows = db
    .select()
    .from(schema.scriptWorkshopOrders)
    .where(eq(schema.scriptWorkshopOrders.userId, user.id))
    .orderBy(desc(schema.scriptWorkshopOrders.id))
    .all()
  return success(c, {
    items: rows.map((row) => toOrderPublic(row)),
    pending_hint: SCRIPT_WORKSHOP_PENDING_HINT,
  })
})

app.get('/admin/orders', requireAdmin, (c) => {
  const status = String(c.req.query('status') || '').trim()
  const keyword = String(c.req.query('q') || '').trim()
  const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') || 50)))
  const offset = Math.max(0, Number(c.req.query('offset') || 0))

  const filters = []
  if (status && status !== 'all') {
    filters.push(eq(schema.scriptWorkshopOrders.status, status))
  }
  if (keyword) {
    const likeKey = `%${keyword}%`
    filters.push(or(
      like(schema.scriptWorkshopOrders.orderNo, likeKey),
      like(schema.scriptWorkshopOrders.scriptTitle, likeKey),
      sql`CAST(${schema.scriptWorkshopOrders.userId} AS TEXT) LIKE ${likeKey}`,
    )!)
  }

  const where = filters.length ? and(...filters) : undefined
  const rows = db
    .select({
      order: schema.scriptWorkshopOrders,
      username: schema.users.username,
      displayName: schema.users.displayName,
    })
    .from(schema.scriptWorkshopOrders)
    .leftJoin(schema.users, eq(schema.users.id, schema.scriptWorkshopOrders.userId))
    .where(where)
    .orderBy(desc(schema.scriptWorkshopOrders.id))
    .limit(limit)
    .offset(offset)
    .all()

  const [{ total }] = db
    .select({ total: sql<number>`count(*)` })
    .from(schema.scriptWorkshopOrders)
    .where(where)
    .all()

  return success(c, {
    items: rows.map(({ order, username, displayName }) =>
      toOrderPublic(order, {
        user_id: order.userId,
        username: username || '',
        display_name: displayName || '',
      }),
    ),
    total: Number(total) || 0,
    limit,
    offset,
  })
})

app.patch('/admin/orders/:id', requireAdmin, async (c) => {
  const admin = getAuthUser(c)
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, '无效订单')
  const body = await c.req.json().catch(() => null) as {
    status?: string
    admin_note?: string
  } | null
  if (!body) return badRequest(c, '请提交状态')

  const [row] = db.select().from(schema.scriptWorkshopOrders).where(eq(schema.scriptWorkshopOrders.id, id)).all()
  if (!row) return notFound(c, '订单不存在')

  const nextStatus = String(body.status || '').trim()
  const allowed = new Set(Object.values(SCRIPT_WORKSHOP_ORDER_STATUS))
  if (nextStatus && !allowed.has(nextStatus as any)) {
    return badRequest(c, '无效状态')
  }

  const ts = new Date().toISOString()
  const status = nextStatus || row.status
  const fulfilled = status === SCRIPT_WORKSHOP_ORDER_STATUS.FULFILLED
  db.update(schema.scriptWorkshopOrders)
    .set({
      status,
      adminNote: body.admin_note != null ? String(body.admin_note) : row.adminNote,
      userHint: fulfilled
        ? '剧本已确权下发，请留意站内通知或联系顾问领取'
        : (status === SCRIPT_WORKSHOP_ORDER_STATUS.CANCELLED
          ? '订单已取消'
          : SCRIPT_WORKSHOP_PENDING_HINT),
      fulfilledBy: fulfilled ? admin.id : row.fulfilledBy,
      fulfilledAt: fulfilled ? (row.fulfilledAt || ts) : row.fulfilledAt,
      updatedAt: ts,
    })
    .where(eq(schema.scriptWorkshopOrders.id, id))
    .run()

  const [updated] = db.select().from(schema.scriptWorkshopOrders).where(eq(schema.scriptWorkshopOrders.id, id)).all()
  return success(c, toOrderPublic(updated))
})

app.get('/:id', (c) => {
  const raw = c.req.param('id')
  const id = Number(raw)
  const [row] = Number.isFinite(id) && id > 0
    ? db.select().from(schema.scriptWorkshopScripts).where(and(eq(schema.scriptWorkshopScripts.id, id), publishedWhere())).all()
    : db.select().from(schema.scriptWorkshopScripts).where(and(eq(schema.scriptWorkshopScripts.slug, raw), publishedWhere())).all()
  if (!row) return notFound(c, '该剧本不存在')
  return success(c, toDetail(row))
})

app.post('/:id/order', async (c) => {
  const user = getAuthUser(c)
  const raw = c.req.param('id')
  const id = Number(raw)
  const [script] = Number.isFinite(id) && id > 0
    ? db.select().from(schema.scriptWorkshopScripts).where(and(eq(schema.scriptWorkshopScripts.id, id), publishedWhere())).all()
    : db.select().from(schema.scriptWorkshopScripts).where(and(eq(schema.scriptWorkshopScripts.slug, raw), publishedWhere())).all()
  if (!script) return notFound(c, '该剧本不存在')
  if (Number(script.buyout) === 1) return badRequest(c, '该剧本已买断，暂不可购买')
  if (!isScriptWorkshopTier(script.tier)) return badRequest(c, '剧本档位无效')

  const tier = script.tier
  const priceYuan = SCRIPT_WORKSHOP_TIERS[tier].priceYuan
  const creditsCost = scriptWorkshopCredits(tier)
  const action = tierCreditAction(tier)

  // 同一用户同一剧本若已有待确权/已下发订单，避免重复扣费
  const existing = db
    .select()
    .from(schema.scriptWorkshopOrders)
    .where(and(
      eq(schema.scriptWorkshopOrders.userId, user.id),
      eq(schema.scriptWorkshopOrders.scriptId, script.id),
      or(
        eq(schema.scriptWorkshopOrders.status, SCRIPT_WORKSHOP_ORDER_STATUS.PENDING_RIGHTS),
        eq(schema.scriptWorkshopOrders.status, SCRIPT_WORKSHOP_ORDER_STATUS.FULFILLED),
      )!,
    ))
    .all()
  if (existing.length) {
    return badRequest(c, '你已购买过该剧本，请到「我的订单」查看确权进度')
  }

  const billed = tryChargeUser(c, action, {
    flatCost: creditsCost,
    summary: `剧本工场·${SCRIPT_WORKSHOP_TIERS[tier].label}《${script.title}》`,
    resourceType: 'script_workshop',
    resourceId: script.id,
    metadata: {
      tier,
      price_yuan: priceYuan,
      script_id: script.id,
      script_title: script.title,
    },
  })
  if ('error' in billed && billed.error) return billed.error

  const ts = new Date().toISOString()
  const orderNo = makeOrderNo()
  try {
    const res = db.insert(schema.scriptWorkshopOrders).values({
      orderNo,
      userId: user.id,
      scriptId: script.id,
      scriptTitle: script.title,
      tier,
      priceYuan,
      creditsCost,
      status: SCRIPT_WORKSHOP_ORDER_STATUS.PENDING_RIGHTS,
      userHint: SCRIPT_WORKSHOP_PENDING_HINT,
      adminNote: null,
      creditTransactionId: billed.charge?.transactionId ?? null,
      fulfilledBy: null,
      fulfilledAt: null,
      createdAt: ts,
      updatedAt: ts,
    }).run()

    const [order] = db
      .select()
      .from(schema.scriptWorkshopOrders)
      .where(eq(schema.scriptWorkshopOrders.id, Number(res.lastInsertRowid)))
      .all()

    void import('../services/ops-notify.js').then(({ notifyScriptWorkshopOrder }) =>
      notifyScriptWorkshopOrder({
        userId: user.id,
        orderNo,
        scriptId: script.id,
        scriptTitle: script.title,
        tier,
        tierLabel: SCRIPT_WORKSHOP_TIERS[tier].label,
        priceYuan,
        creditsCost,
      }),
    ).catch(() => { /* ignore notify errors */ })

    return success(c, {
      order: toOrderPublic(order),
      message: SCRIPT_WORKSHOP_PENDING_HINT,
      balance: billed.charge?.balance,
    })
  } catch (err) {
    tryRefundCharge(billed.charge?.transactionId, {
      summary: '剧本工场下单失败退款',
      metadata: { reason: 'order_insert_failed' },
    })
    const message = err instanceof Error ? err.message : '下单失败'
    return badRequest(c, message)
  }
})

export default app
