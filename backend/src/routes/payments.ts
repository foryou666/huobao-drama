import { Hono } from 'hono'
import { and, desc, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { success, badRequest, notFound } from '../utils/response.js'
import { requireAuth, requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { DOUBLE11_PROMO, RECHARGE_ALIPAY_VISIBLE } from '../constants/recharge.js'
import { STANDARD_RECHARGE_CREDIT_VALID_DAYS } from '../constants/credit-validity.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import { listChannel10MembershipPackages } from '../constants/channel10-membership.js'
import {
  listPurchasedDouble11PackageIds,
  listVisibleRechargePackages,
  userCanPurchaseDouble11,
} from '../services/recharge-access.js'
import { userIsSpecialInviteMember } from '../services/special-offer-access.js'
import {
  formatChannel10MembershipPackagePublic,
  formatChannel10MembershipPageCopy,
  formatChannel10MembershipPublic,
  getChannel10MembershipPromoConfig,
  setChannel10MembershipPromoConfig,
} from '../services/channel10-membership.js'
import {
  createWechatRechargeOrder,
  createAlipayRechargeOrder,
  formatPaymentOrder,
  getPaymentOrderById,
  completePayment,
  refreshPaymentOrder,
} from '../services/payment-orders.js'
import {
  decryptNotifyResource,
  getWechatPayConfig,
  isWechatPayConfigured,
  verifyWechatNotifySignature,
} from '../services/wechat-pay.js'
import {
  getAlipayConfig,
  isAlipayEnabled,
  parseAlipayNotifyBody,
  verifyAlipayNotifyParams,
} from '../services/alipay-pay.js'
import { logTaskError, logTaskProgress } from '../utils/task-logger.js'

const app = new Hono<{ Variables: AuthVariables }>()

function requestPublicBase(c: { req: { header: (name: string) => string | undefined } }): string {
  const hostRaw = c.req.header('x-forwarded-host') || c.req.header('host') || ''
  const host = hostRaw.split(',')[0].trim()
  if (!host) {
    return String(process.env.PUBLIC_BASE_URL || 'https://ai.weikuaiche.cn').trim().replace(/\/+$/, '')
  }
  const proto = (c.req.header('x-forwarded-proto') || 'https').split(',')[0].trim()
  return `${proto}://${host}`.replace(/\/+$/, '')
}

// POST /payments/wechat/notify — 微信异步回调（无需登录）
app.post('/wechat/notify', async (c) => {
  const bodyText = await c.req.text()
  const timestamp = c.req.header('Wechatpay-Timestamp') || ''
  const nonce = c.req.header('Wechatpay-Nonce') || ''
  const signature = c.req.header('Wechatpay-Signature') || ''
  const serial = c.req.header('Wechatpay-Serial') || ''

  if (!await verifyWechatNotifySignature({ timestamp, nonce, signature, body: bodyText, serial })) {
    logTaskError('WechatPay', 'notify-bad-signature', { serial })
    return c.json({ code: 'FAIL', message: 'signature verification failed' }, 401)
  }

  try {
    const payload = JSON.parse(bodyText) as {
      event_type?: string
      resource?: { ciphertext?: string; associated_data?: string; nonce?: string }
    }
    if (payload.event_type !== 'TRANSACTION.SUCCESS') {
      return c.json({ code: 'SUCCESS', message: 'ignored' })
    }

    const plain = decryptNotifyResource(payload.resource || {})
    const orderNo = String(plain.out_trade_no || '').trim()
    const tradeState = String(plain.trade_state || 'SUCCESS').trim()
    const transactionId = plain.transaction_id ? String(plain.transaction_id) : undefined

    if (!orderNo) return c.json({ code: 'FAIL', message: 'missing out_trade_no' }, 400)
    if (tradeState !== 'SUCCESS') return c.json({ code: 'SUCCESS', message: 'not success' })

    completePayment({ orderNo, transactionId, source: 'notify' })
    return c.json({ code: 'SUCCESS', message: '成功' })
  } catch (err: any) {
    logTaskError('WechatPay', 'notify-error', { error: err?.message || String(err) })
    return c.json({ code: 'FAIL', message: err?.message || 'error' }, 500)
  }
})

// POST /payments/alipay/notify — 支付宝异步回调（无需登录）
app.post('/alipay/notify', async (c) => {
  const bodyText = await c.req.text()
  const contentType = c.req.header('content-type') || ''
  const params = parseAlipayNotifyBody(bodyText, contentType)

  if (!verifyAlipayNotifyParams(params)) {
    logTaskError('Alipay', 'notify-bad-signature', { orderNo: params.out_trade_no })
    return c.text('fail', 401)
  }

  try {
    const orderNo = String(params.out_trade_no || '').trim()
    const tradeStatus = String(params.trade_status || '').trim()
    const transactionId = params.trade_no ? String(params.trade_no) : undefined

    if (!orderNo) return c.text('fail', 400)
    if (tradeStatus !== 'TRADE_SUCCESS' && tradeStatus !== 'TRADE_FINISHED') {
      return c.text('success')
    }

    completePayment({ orderNo, transactionId, source: 'notify' })
    return c.text('success')
  } catch (err: any) {
    logTaskError('Alipay', 'notify-error', { error: err?.message || String(err) })
    return c.text('fail', 500)
  }
})

app.use('/*', requireAuth)

// GET /payments/config — 支付能力概览
app.get('/config', (c) => {
  const wechatConfig = getWechatPayConfig()
  const alipayConfig = getAlipayConfig()
  const alipayEnabled = RECHARGE_ALIPAY_VISIBLE && isAlipayEnabled()
  return success(c, {
    wechat_enabled: isWechatPayConfigured(),
    alipay_enabled: alipayEnabled,
    recharge_enabled: isWechatPayConfigured() || alipayEnabled,
    mode: wechatConfig?.mode || null,
    mch_id: wechatConfig?.mode === 'partner' ? wechatConfig?.subMchId || null : wechatConfig?.mchId || null,
    sp_mch_id: wechatConfig?.mode === 'partner' ? wechatConfig?.mchId || null : null,
    alipay_app_id: alipayConfig?.appId || null,
    alipay_pid: alipayConfig?.pid || null,
    notify_url: wechatConfig?.notifyUrl || null,
    alipay_notify_url: alipayConfig?.notifyUrl || null,
    alipay_return_url: alipayConfig?.returnUrl || null,
    merchant_name: wechatConfig?.merchantName || '鲸灵科技',
    missing: [],
  })
})

// GET /payments/packages — 充值档位（200 元仅实战营可见，其余用户从 980 起；含双11专区）
app.get('/packages', (c) => {
  const user = getAuthUser(c)
  const items = listVisibleRechargePackages(user.id, user.role)
  const invite = userIsSpecialInviteMember(user.id)
  const purchasedD11 = new Set(listPurchasedDouble11PackageIds(user.id))
  const canBuyD11 = userCanPurchaseDouble11(user.id, user.role)
  const mapItem = (item: (typeof items)[number]) => {
    const minTier = item.zone === 'double11'
      ? (item.memberMinTier || DOUBLE11_PROMO.memberMinTier)
      : null
    const canBuyThis = item.zone === 'double11'
      ? userCanPurchaseDouble11(user.id, user.role, minTier || DOUBLE11_PROMO.memberMinTier)
      : true
    return {
      id: item.id,
      label: item.label,
      title: item.title || null,
      yuan: item.yuan,
      list_yuan: item.listYuan ?? null,
      credits: item.credits,
      bonus_label: item.bonusLabel || null,
      off_label: item.offLabel || null,
      save_yuan: item.saveYuan != null ? item.saveYuan : (
        item.listYuan != null && item.listYuan > item.yuan
          ? Math.round(item.listYuan - item.yuan)
          : null
      ),
      member_exclusive: item.zone === 'double11' ? !!item.memberExclusive : false,
      member_exclusive_label: item.zone === 'double11'
        ? (item.memberExclusiveLabel || DOUBLE11_PROMO.memberExclusiveLabel)
        : null,
      member_min_tier: minTier,
      credit_valid_days: item.zone === 'double11'
        ? (item.creditValidDays || DOUBLE11_PROMO.creditValidDays)
        : (item.creditValidDays || STANDARD_RECHARGE_CREDIT_VALID_DAYS),
      camp_only: !!item.campOnly,
      zone: item.zone === 'double11' ? 'double11' : 'standard',
      purchased: item.zone === 'double11' ? purchasedD11.has(item.id) : false,
      locked: item.zone === 'double11' ? !canBuyThis : false,
      kind: 'recharge' as const,
    }
  }
  const customYuans = items
    .map((item) => {
      const m = /^uc_(\d+)$/i.exec(String(item.id || ''))
      return m ? Number(m[1]) : null
    })
    .filter((n): n is number => Number.isFinite(n as number) && (n as number) > 0)
  return success(c, {
    credits_per_yuan: CREDITS_PER_YUAN,
    recharge_tier: invite ? 'special_invite' : 'standard',
    custom_recharge: customYuans.length > 0,
    custom_recharge_yuans: customYuans,
    camp_starter_visible: items.some(item => item.campOnly),
    double11: {
      enabled: items.some(item => item.zone === 'double11'),
      title: DOUBLE11_PROMO.title,
      subtitle: DOUBLE11_PROMO.subtitle,
      headline: DOUBLE11_PROMO.headline,
      tagline: DOUBLE11_PROMO.tagline,
      member_exclusive_label: DOUBLE11_PROMO.memberExclusiveLabel,
      member_min_tier: DOUBLE11_PROMO.memberMinTier,
      can_purchase: canBuyD11,
      credit_valid_days: DOUBLE11_PROMO.creditValidDays,
      once_per_package: true,
      ends_at: items.some(item => item.zone === 'double11') ? (DOUBLE11_PROMO.endsAt || null) : null,
      purchased_package_ids: [...purchasedD11],
    },
    items: items.map(mapItem),
  })
})

// GET /payments/channel10-membership — 通道10会员套餐 + 我的状态 + 活动窗
app.get('/channel10-membership', (c) => {
  const user = getAuthUser(c)
  return success(c, {
    credits_per_yuan: CREDITS_PER_YUAN,
    items: listChannel10MembershipPackages().map(formatChannel10MembershipPackagePublic),
    membership: formatChannel10MembershipPublic(user.id),
    page: formatChannel10MembershipPageCopy(),
    rules: {
      channel: '10',
      non_member: '非会员刊例不变（Fast 60 / S2.0 140 / S2.5 200 积分/秒）',
      member: '会员常驻九折；限时消耗折仅活动窗内生效，须看清起止时间',
      special_offer: '活动通道不参与会员折扣',
    },
  })
})

// GET /payments/admin/channel10-membership-promo — 管理端查看活动窗
app.get('/admin/channel10-membership-promo', requireAdmin, (c) => {
  return success(c, {
    promo: getChannel10MembershipPromoConfig(),
    membership_preview: formatChannel10MembershipPublic(getAuthUser(c).id),
  })
})

// PUT /payments/admin/channel10-membership-promo — 管理端配置限时消耗折
app.put('/admin/channel10-membership-promo', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({}))
  try {
    const promo = setChannel10MembershipPromoConfig({
      enabled: body.enabled,
      multiplier: body.multiplier,
      starts_at: body.starts_at === undefined ? undefined : body.starts_at,
      ends_at: body.ends_at === undefined ? undefined : body.ends_at,
      note: body.note === undefined ? undefined : body.note,
    })
    const admin = getAuthUser(c)
    logTaskProgress('Channel10Membership', 'promo-updated', {
      adminId: admin.id,
      enabled: promo.enabled,
      multiplier: promo.multiplier,
      starts_at: promo.starts_at,
      ends_at: promo.ends_at,
    })
    return success(c, { promo })
  } catch (err: any) {
    return badRequest(c, err?.message || '保存失败')
  }
})

// POST /payments/wechat/orders — 创建 Native 扫码订单
app.post('/wechat/orders', async (c) => {
  if (!isWechatPayConfigured()) {
    return badRequest(c, '微信支付尚未配置完成，请联系管理员')
  }

  const body = await c.req.json().catch(() => ({}))
  const packageId = String(body.package_id || '').trim()
  if (!packageId) return badRequest(c, 'package_id is required')

  try {
    const user = getAuthUser(c)
    const order = await createWechatRechargeOrder(user.id, packageId)
    return success(c, order)
  } catch (err: any) {
    return badRequest(c, err?.message || '创建订单失败')
  }
})

// POST /payments/alipay/orders — 创建电脑网站支付订单
app.post('/alipay/orders', async (c) => {
  if (!RECHARGE_ALIPAY_VISIBLE || !isAlipayEnabled()) {
    return badRequest(c, '支付宝支付暂未开放')
  }

  const body = await c.req.json().catch(() => ({}))
  const packageId = String(body.package_id || '').trim()
  if (!packageId) return badRequest(c, 'package_id is required')

  try {
    const user = getAuthUser(c)
    const order = await createAlipayRechargeOrder(user.id, packageId, requestPublicBase(c))
    return success(c, order)
  } catch (err: any) {
    return badRequest(c, err?.message || '创建订单失败')
  }
})

// GET /payments/orders/:id — 查询订单（未支付时会主动向支付平台查单）
app.get('/orders/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid order id')

  const user = getAuthUser(c)
  const row = getPaymentOrderById(id)
  if (!row || row.userId !== user.id) return notFound(c, '订单不存在')

  try {
    if (row.status === 'pending' && (row.provider === 'wechat' || row.provider === 'alipay')) {
      const refreshed = await refreshPaymentOrder(id, user.id)
      return success(c, refreshed)
    }
    return success(c, formatPaymentOrder(row))
  } catch (err: any) {
    return badRequest(c, err?.message || '查询订单失败')
  }
})

// GET /payments/admin/orders — 管理员查看充值记录（全部 / 微信 / 支付宝）
app.get('/admin/orders', requireAdmin, (c) => {
  const providerRaw = String(c.req.query('provider') || 'all').trim().toLowerCase()
  const statusRaw = String(c.req.query('status') || 'paid').trim().toLowerCase()
  const keyword = String(c.req.query('q') || c.req.query('keyword') || '').trim()
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 50) || 50, 1), 200)
  const offset = Math.max(Number(c.req.query('offset') || 0) || 0, 0)

  const conditions = []
  if (providerRaw === 'wechat' || providerRaw === 'alipay') {
    conditions.push(eq(schema.paymentOrders.provider, providerRaw))
  }
  if (statusRaw && statusRaw !== 'all') {
    conditions.push(eq(schema.paymentOrders.status, statusRaw))
  }

  const whereExpr = conditions.length === 0
    ? undefined
    : conditions.length === 1
      ? conditions[0]
      : and(...conditions)

  let rows = whereExpr
    ? db.select().from(schema.paymentOrders).where(whereExpr).orderBy(desc(schema.paymentOrders.id)).all()
    : db.select().from(schema.paymentOrders).orderBy(desc(schema.paymentOrders.id)).all()

  if (keyword) {
    const kw = keyword.toLowerCase()
    const userIds = new Set(
      db.select({ id: schema.users.id, username: schema.users.username, displayName: schema.users.displayName })
        .from(schema.users)
        .all()
        .filter((u) => {
          const name = `${u.username || ''} ${u.displayName || ''}`.toLowerCase()
          return name.includes(kw) || String(u.id) === keyword
        })
        .map((u) => u.id),
    )
    rows = rows.filter((r) => {
      if (userIds.has(r.userId)) return true
      if (String(r.orderNo || '').toLowerCase().includes(kw)) return true
      if (String(r.wxTransactionId || '').toLowerCase().includes(kw)) return true
      return false
    })
  }

  const total = rows.length
  const page = rows.slice(offset, offset + limit)
  const userMap = new Map(
    db.select({
      id: schema.users.id,
      username: schema.users.username,
      displayName: schema.users.displayName,
    }).from(schema.users).all().map((u) => [u.id, u]),
  )

  const paidRows = rows.filter((r) => r.status === 'paid')
  const sumFen = paidRows.reduce((acc, r) => acc + (Number(r.amountFen) || 0), 0)
  const sumCredits = paidRows.reduce((acc, r) => acc + (Number(r.credits) || 0), 0)

  return success(c, {
    items: page.map((r) => {
      const u = userMap.get(r.userId)
      return {
        ...formatPaymentOrder(r),
        user_id: r.userId,
        username: u?.username || null,
        display_name: u?.displayName || null,
      }
    }),
    pagination: {
      total,
      limit,
      offset,
      has_more: offset + page.length < total,
    },
    summary: {
      paid_count: paidRows.length,
      paid_amount_yuan: Math.round(sumFen) / 100,
      paid_credits: sumCredits,
    },
  })
})

export default app
