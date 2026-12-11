/**
 * MCP / WorkBuddy：积分不足时创建微信扫码充值单，并生成可直接展示的二维码图。
 */
import fs from 'fs'
import path from 'path'
import QRCode from 'qrcode'
import { createWechatRechargeOrder, getPaymentOrderById, formatPaymentOrder } from './payment-orders.js'
import { listVisibleRechargePackages } from './recharge-access.js'
import { isWechatPayConfigured } from './wechat-pay.js'
import { getAbsolutePath } from '../utils/storage.js'
import { mcpMediaUrl, mcpPublicBaseUrl } from '../mcp/internal-client.js'

export function isInsufficientCreditsMessage(message?: string | null, code?: number | null) {
  if (Number(code) === 402) return true
  const text = String(message || '')
  return /积分不足|余额不足|需要\s*\d+\s*积分|当前余额/.test(text)
}

export function listMcpRechargePackages(userId: number, role?: string | null) {
  // MCP 扫码充值先出常規档；双11专区仍可走网页
  return listVisibleRechargePackages(userId, role)
    .filter((p) => p.zone !== 'double11')
    .map((p) => ({
      id: p.id,
      label: p.label,
      yuan: p.yuan,
      credits: p.credits,
      bonus_label: p.bonusLabel || null,
      camp_only: !!p.campOnly,
      zone: p.zone || 'standard',
      credit_valid_days: p.creditValidDays || null,
    }))
}

function pickDefaultPackageId(userId: number, role?: string | null, preferred?: string | null) {
  const items = listMcpRechargePackages(userId, role)
  const pref = String(preferred || '').trim()
  if (pref && items.some((i) => i.id === pref)) return pref
  // 可见档位里选最便宜的一档（实战营可能看到 200）
  const sorted = [...items].sort((a, b) => a.yuan - b.yuan)
  return sorted[0]?.id || 'p980'
}

async function writeQrPng(codeUrl: string, orderId: number): Promise<string> {
  const rel = `static/payments/qr-${orderId}.png`
  const abs = getAbsolutePath(rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  await QRCode.toFile(abs, codeUrl, {
    type: 'png',
    width: 420,
    margin: 2,
    errorCorrectionLevel: 'M',
  })
  return rel
}

export async function createMcpWechatRecharge(opts: {
  userId: number
  role?: string | null
  packageId?: string | null
}) {
  if (!isWechatPayConfigured()) {
    throw new Error('微信支付尚未配置完成，请联系管理员或打开网页充值页')
  }
  const packageId = pickDefaultPackageId(opts.userId, opts.role, opts.packageId)
  const order = await createWechatRechargeOrder(opts.userId, packageId)
  const codeUrl = String(order.code_url || '').trim()
  if (!codeUrl) throw new Error('未获取到微信支付二维码，请稍后重试或打开网页充值')

  const qrRel = await writeQrPng(codeUrl, order.id)
  const qrUrl = mcpMediaUrl(qrRel)
  return {
    ...order,
    package_id: packageId,
    qr_image_path: qrRel,
    qr_image_url: qrUrl,
    recharge_page_url: `${mcpPublicBaseUrl()}/recharge`,
    user_hint:
      `积分不足。请用微信扫描下方二维码完成充值（${order.amount_yuan} 元 / ${order.credits} 积分）。` +
      `付完可用 query_recharge_order 查到账，或再说一声「继续」。勿把 code_url 原文念给用户。`,
  }
}

export function getMcpRechargeOrderForUser(orderId: number, userId: number) {
  const row = getPaymentOrderById(orderId)
  if (!row || row.userId !== userId) return null
  const formatted = formatPaymentOrder(row)
  const qrRel = `static/payments/qr-${orderId}.png`
  const abs = getAbsolutePath(qrRel)
  return {
    ...formatted,
    qr_image_url: fs.existsSync(abs) ? mcpMediaUrl(qrRel) : null,
    recharge_page_url: `${mcpPublicBaseUrl()}/recharge`,
  }
}

/** 积分不足时尽量附带一笔扫码单，失败则只返回套餐列表 */
export async function attachRechargeOffer(opts: {
  userId: number
  role?: string | null
  message?: string | null
  code?: number | null
}) {
  if (!isInsufficientCreditsMessage(opts.message, opts.code)) return null
  const packages = listMcpRechargePackages(opts.userId, opts.role)
  try {
    const order = await createMcpWechatRecharge({
      userId: opts.userId,
      role: opts.role,
    })
    return {
      need_recharge: true as const,
      message: opts.message || '积分不足',
      packages,
      order,
      agent_hint:
        '请把 order.user_hint 用人话告诉用户，并展示 order.qr_image_url 二维码图（或 MCP 返回的 image）。' +
        '付完后调 query_recharge_order；到账后再继续刚才的出片。禁止让用户去别的支付渠道瞎找。',
    }
  } catch (err: any) {
    return {
      need_recharge: true as const,
      message: opts.message || '积分不足',
      packages,
      order: null,
      recharge_page_url: `${mcpPublicBaseUrl()}/recharge`,
      error: err?.message || '创建充值二维码失败',
      agent_hint:
        '积分不足，但二维码创建失败。请把套餐列表告诉用户，并给出 recharge_page_url 让用户打开网页充值。',
    }
  }
}
