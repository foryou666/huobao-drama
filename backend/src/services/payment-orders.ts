import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { yuanToFen } from '../constants/recharge.js'
import { STANDARD_RECHARGE_CREDIT_VALID_DAYS } from '../constants/credit-validity.js'
import {
  findChannel10MembershipPackage,
  isChannel10MembershipPackageId,
} from '../constants/channel10-membership.js'
import { assertRechargePackageAllowed } from './recharge-access.js'
import {
  activateChannel10MembershipFromPayment,
  grantChannel10MembershipMonthlyIfDue,
} from './channel10-membership.js'
import { createNativePayOrder, queryWechatOrder } from './wechat-pay.js'
import { createAlipayPagePayOrder, queryAlipayOrder } from './alipay-pay.js'
import { userIsSpecialInviteMember } from './special-offer-access.js'
import { grantCreditsFromPayment } from './credits.js'
import { activateAgentFromPayment, isAgentPackageId, agentPackagePayable } from './agents.js'
import { logTaskError, logTaskProgress, logTaskSuccess } from '../utils/task-logger.js'

type PayablePackage = {
  id: string
  label: string
  yuan: number
  credits: number
  kind: 'recharge' | 'channel10_membership' | 'agent'
  validDays: number
}

function resolvePayablePackage(userId: number, packageId: string): PayablePackage {
  const id = String(packageId || '').trim()
  const agent = agentPackagePayable(id)
  if (agent) {
    return {
      id: agent.id,
      label: `代理预存${agent.label}`,
      yuan: agent.yuan,
      credits: agent.credits,
      kind: 'agent',
      validDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS,
    }
  }
  if (isChannel10MembershipPackageId(id)) {
    if (userIsSpecialInviteMember(userId)) throw new Error('当前账号不开放会员套餐')
    const pkg = findChannel10MembershipPackage(id)
    if (!pkg) throw new Error('无效的会员套餐')
    return {
      id: pkg.id,
      label: pkg.label,
      yuan: pkg.yuan,
      credits: Math.max(0, Math.floor(pkg.bonusCredits || 0)),
      kind: 'channel10_membership',
      validDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS,
    }
  }
  const pkg = assertRechargePackageAllowed(userId, id)
  const validDays = Math.max(
    1,
    Math.floor(Number(pkg.creditValidDays) || STANDARD_RECHARGE_CREDIT_VALID_DAYS),
  )
  return {
    id: pkg.id,
    label: pkg.label,
    yuan: pkg.yuan,
    credits: pkg.credits,
    kind: 'recharge',
    validDays,
  }
}

function generateOrderNo(): string {
  const stamp = Date.now().toString(36).toUpperCase()
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `HG${stamp}${rand}`.slice(0, 32)
}

export function getPaymentOrderById(id: number) {
  const [row] = db.select().from(schema.paymentOrders).where(eq(schema.paymentOrders.id, id)).all()
  return row || null
}

export function getPaymentOrderByOrderNo(orderNo: string) {
  const [row] = db.select().from(schema.paymentOrders)
    .where(eq(schema.paymentOrders.orderNo, orderNo))
    .all()
  return row || null
}

export function formatPaymentOrder(row: typeof schema.paymentOrders.$inferSelect) {
  const kind = isChannel10MembershipPackageId(row.packageId)
    ? 'channel10_membership'
    : (isAgentPackageId(row.packageId) ? 'agent' : 'recharge')
  return {
    id: row.id,
    order_no: row.orderNo,
    provider: row.provider,
    package_id: row.packageId,
    package_kind: kind,
    amount_yuan: row.amountFen / 100,
    amount_fen: row.amountFen,
    credits: row.credits,
    status: row.status,
    code_url: row.codeUrl,
    wx_transaction_id: row.wxTransactionId,
    paid_at: row.paidAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    error_msg: row.errorMsg,
  }
}

export async function createWechatRechargeOrder(userId: number, packageId: string) {
  const pkg = resolvePayablePackage(userId, packageId)

  const ts = now()
  const orderNo = generateOrderNo()
  const amountFen = yuanToFen(pkg.yuan)

  const res = db.insert(schema.paymentOrders).values({
    orderNo,
    userId,
    provider: 'wechat',
    packageId: pkg.id,
    amountYuan: pkg.yuan,
    amountFen,
    credits: pkg.credits,
    status: 'pending',
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const orderId = Number(res.lastInsertRowid)

  try {
    const desc = pkg.kind === 'channel10_membership'
      ? `鲸灵科技-开通会员${pkg.label}`
      : (pkg.kind === 'agent' ? `鲸灵科技-代理预存${pkg.label}` : `鲸灵科技-积分充值${pkg.label}`)
    const { codeUrl, prepayId } = await createNativePayOrder({
      outTradeNo: orderNo,
      description: desc,
      amountFen,
      attach: String(orderId),
    })

    db.update(schema.paymentOrders)
      .set({
        codeUrl,
        wxPrepayId: prepayId || null,
        updatedAt: now(),
      })
      .where(eq(schema.paymentOrders.id, orderId))
      .run()
  } catch (err: any) {
    db.update(schema.paymentOrders)
      .set({
        status: 'failed',
        errorMsg: err?.message || '创建微信支付失败',
        updatedAt: now(),
      })
      .where(eq(schema.paymentOrders.id, orderId))
      .run()
    throw err
  }

  const row = getPaymentOrderById(orderId)
  logTaskProgress('Payment', 'wechat-order-created', { orderId, orderNo, userId, yuan: pkg.yuan })
  return formatPaymentOrder(row!)
}

export function completePayment(params: {
  orderNo: string
  transactionId?: string
  source: 'notify' | 'query'
}): { ok: boolean; alreadyPaid?: boolean; order?: ReturnType<typeof formatPaymentOrder> } {
  const row = getPaymentOrderByOrderNo(params.orderNo)
  if (!row) return { ok: false }

  if (row.status === 'paid') {
    return { ok: true, alreadyPaid: true, order: formatPaymentOrder(row) }
  }

  const ts = now()
  const isMembership = isChannel10MembershipPackageId(row.packageId)
  let creditTransactionId: number | null = null

  if (row.credits > 0) {
    let validDays = STANDARD_RECHARGE_CREDIT_VALID_DAYS
    try {
      const payable = resolvePayablePackage(row.userId, row.packageId || '')
      validDays = payable.validDays
    } catch {
      /* 套餐已下架时仍按普通充值有效期入账 */
    }
    const grant = grantCreditsFromPayment(row.userId, row.credits, {
      orderNo: row.orderNo,
      provider: row.provider,
      amountYuan: row.amountFen / 100,
      transactionId: params.transactionId,
      source: params.source,
      validDays,
      packageId: row.packageId,
    })
    if (!grant.ok) {
      logTaskError('Payment', 'grant-failed', { orderNo: params.orderNo, error: grant.message })
      void import('./ops-notify.js').then(({ notifyRefundAnomaly }) => notifyRefundAnomaly({
        title: '充值入账失败',
        body: `订单 ${params.orderNo} · 用户 #${row.userId} · ${grant.message || 'grant failed'}`,
        fingerprint: `pay-grant-fail|${params.orderNo}`,
      })).catch(() => {})
      return { ok: false }
    }
    creditTransactionId = grant.transactionId ?? null
  } else if (!isMembership) {
    logTaskError('Payment', 'grant-failed', { orderNo: params.orderNo, error: '充值积分必须大于 0' })
    return { ok: false }
  }

  if (isMembership && row.packageId) {
    try {
      activateChannel10MembershipFromPayment({
        userId: row.userId,
        packageId: row.packageId,
        orderNo: row.orderNo,
        paidYuan: row.amountFen / 100,
      })
      grantChannel10MembershipMonthlyIfDue(row.userId, {
        reason: 'payment_activation',
        force: false,
      })
    } catch (err: any) {
      logTaskError('Payment', 'membership-activate-failed', {
        orderNo: params.orderNo,
        error: err?.message || String(err),
      })
      return { ok: false }
    }
  }

  if (row.packageId && isAgentPackageId(row.packageId)) {
    try {
      activateAgentFromPayment({
        userId: row.userId,
        packageId: row.packageId,
        paidYuan: row.amountFen / 100,
      })
    } catch (err: any) {
      logTaskError('Payment', 'agent-activate-failed', {
        orderNo: params.orderNo,
        error: err?.message || String(err),
      })
      return { ok: false }
    }
  }

  db.update(schema.paymentOrders)
    .set({
      status: 'paid',
      wxTransactionId: params.transactionId || row.wxTransactionId,
      creditTransactionId,
      paidAt: ts,
      updatedAt: ts,
      errorMsg: null,
    })
    .where(eq(schema.paymentOrders.id, row.id))
    .run()

  const next = getPaymentOrderById(row.id)!
  logTaskSuccess('Payment', `${row.provider}-paid`, {
    orderNo: params.orderNo,
    userId: row.userId,
    credits: row.credits,
    membership: isMembership,
    transactionId: params.transactionId,
  })
  void import('./ops-notify.js').then(({ notifyRechargePaid }) => notifyRechargePaid({
    userId: row.userId,
    orderNo: row.orderNo,
    credits: row.credits,
    amountYuan: row.amountFen / 100,
    provider: row.provider,
    packageId: row.packageId,
  })).catch(() => {})
  return { ok: true, order: formatPaymentOrder(next) }
}

/** @deprecated use completePayment */
export function completeWechatPayment(params: {
  orderNo: string
  transactionId?: string
  source: 'notify' | 'query'
}) {
  return completePayment(params)
}

export async function createAlipayRechargeOrder(userId: number, packageId: string, returnBase?: string) {
  const pkg = resolvePayablePackage(userId, packageId)

  const ts = now()
  const orderNo = generateOrderNo()
  const amountFen = yuanToFen(pkg.yuan)

  const res = db.insert(schema.paymentOrders).values({
    orderNo,
    userId,
    provider: 'alipay',
    packageId: pkg.id,
    amountYuan: pkg.yuan,
    amountFen,
    credits: pkg.credits,
    status: 'pending',
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const orderId = Number(res.lastInsertRowid)

  try {
    const publicBase = String(returnBase || process.env.PUBLIC_BASE_URL || 'https://ai.weikuaiche.cn').trim().replace(/\/+$/, '')
    const subject = pkg.kind === 'channel10_membership'
      ? `鲸灵科技-开通会员${pkg.label}`
      : (pkg.kind === 'agent' ? `鲸灵科技-代理预存${pkg.label}` : `鲸灵科技-积分充值${pkg.label}`)
    const { payUrl } = createAlipayPagePayOrder({
      outTradeNo: orderNo,
      subject,
      amountYuan: pkg.yuan,
      returnUrl: `${publicBase}/recharge?order_id=${orderId}`,
    })

    db.update(schema.paymentOrders)
      .set({
        codeUrl: payUrl,
        updatedAt: now(),
      })
      .where(eq(schema.paymentOrders.id, orderId))
      .run()
  } catch (err: any) {
    db.update(schema.paymentOrders)
      .set({
        status: 'failed',
        errorMsg: err?.message || '创建支付宝支付失败',
        updatedAt: now(),
      })
      .where(eq(schema.paymentOrders.id, orderId))
      .run()
    throw err
  }

  const row = getPaymentOrderById(orderId)
  logTaskProgress('Payment', 'alipay-order-created', { orderId, orderNo, userId, yuan: pkg.yuan })
  return formatPaymentOrder(row!)
}

export async function refreshPaymentOrder(orderId: number, userId: number) {
  const row = getPaymentOrderById(orderId)
  if (!row || row.userId !== userId) throw new Error('订单不存在')
  if (row.status === 'paid') return formatPaymentOrder(row)

  if (row.provider === 'wechat') {
    const remote = await queryWechatOrder(row.orderNo)
    if (remote.tradeState === 'SUCCESS') {
      const result = completePayment({
        orderNo: row.orderNo,
        transactionId: remote.transactionId,
        source: 'query',
      })
      return result.order || formatPaymentOrder(getPaymentOrderById(orderId)!)
    }
    if (remote.tradeState === 'CLOSED' || remote.tradeState === 'PAYERROR') {
      db.update(schema.paymentOrders)
        .set({ status: 'closed', updatedAt: now(), errorMsg: remote.tradeState })
        .where(eq(schema.paymentOrders.id, orderId))
        .run()
    }
    return formatPaymentOrder(getPaymentOrderById(orderId)!)
  }

  if (row.provider === 'alipay') {
    const remote = await queryAlipayOrder(row.orderNo)
    if (remote.tradeStatus === 'TRADE_SUCCESS' || remote.tradeStatus === 'TRADE_FINISHED') {
      const result = completePayment({
        orderNo: row.orderNo,
        transactionId: remote.transactionId,
        source: 'query',
      })
      return result.order || formatPaymentOrder(getPaymentOrderById(orderId)!)
    }
    if (remote.tradeStatus === 'TRADE_CLOSED') {
      db.update(schema.paymentOrders)
        .set({ status: 'closed', updatedAt: now(), errorMsg: remote.tradeStatus })
        .where(eq(schema.paymentOrders.id, orderId))
        .run()
    }
    return formatPaymentOrder(getPaymentOrderById(orderId)!)
  }

  throw new Error('不支持的支付方式')
}

/** @deprecated use refreshPaymentOrder */
export async function refreshWechatPaymentOrder(orderId: number, userId: number) {
  return refreshPaymentOrder(orderId, userId)
}
