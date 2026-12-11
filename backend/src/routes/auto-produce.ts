import { Hono } from 'hono'
import { badRequest, created, success } from '../utils/response.js'
import { getAuthUser } from '../middleware/auth.js'
import { CREDIT_ACTIONS, CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import { chargeCredits, refundCreditTransaction } from '../services/credits.js'
import { getEnterprisePromoSettings, quoteWeddingPackage } from '../services/wedding-film-settings.js'
import { consumeExperienceCoupon, quoteExperienceCoupon, releaseExperienceCoupon } from '../services/experience-coupons.js'
import { recordCreatorUse } from '../services/creators.js'
import { applyAgentDiscount } from '../services/agents.js'
import {
  createAutoProduceJob,
  getAutoProduceJob,
  listAutoProduceJobs,
} from '../services/auto-produce.js'

const app = new Hono()

/** POST /auto-produce/jobs — 创建一键出片任务 */
app.post('/jobs', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const title = String(body.title || '').trim()
  const scriptText = String(body.script_text || body.scriptText || '').trim()
  if (!title) return badRequest(c, '请填写项目名称')
  if (!scriptText) return badRequest(c, '请粘贴剧本内容')

  const billAsEnterprise = body.bill_as === 'enterprise' || body.billAs === 'enterprise'
  const quality = body.quality === 'hd' ? 'hd' : 'standard'
  let billing: { transactionId: number; yuan: number; couponId?: number | null; creatorWorkId?: number | null } | null = null
  if (billAsEnterprise) {
    const user = getAuthUser(c)
    if (!user) return badRequest(c, '未登录')
    const settings = getEnterprisePromoSettings()
    if (!settings.enabled) return badRequest(c, '企业微短剧暂未开放')
    const packageSec = Number(body.package_sec ?? body.packageSec ?? body.duration_sec ?? body.durationSec)
    const quote = quoteWeddingPackage(packageSec, quality, settings)
    if (!quote.ok) return badRequest(c, quote.message)
    const previewMax = settings.tiers.find((tier) => tier.max_sec <= 30.05)?.max_sec || 30
    let couponId: number | null = null
    let payable = quote.yuan
    try {
      const coupon = quoteExperienceCoupon({
        code: body.coupon_code,
        userId: user.id,
        product: 'enterprise',
        preview30: packageSec <= previewMax + 0.05,
        priceYuan: quote.yuan,
      })
      payable = coupon.payable
      couponId = coupon.couponId
      if (couponId) consumeExperienceCoupon(couponId)
    } catch (err) {
      return badRequest(c, err instanceof Error ? err.message : '体验券不可用')
    }
    const agent = applyAgentDiscount(user.id, payable)
    payable = agent.yuan
    const charge = chargeCredits(user.id, CREDIT_ACTIONS.ENTERPRISE_PROMO, {
      flatCost: payable * CREDITS_PER_YUAN,
      summary: '企业微短剧',
      resourceType: 'enterprise_promo',
      metadata: {
        package_sec: packageSec,
        quality,
        price_yuan: payable,
        list_price_yuan: quote.yuan,
      },
    })
    if (!charge.ok) {
      releaseExperienceCoupon(couponId)
      return badRequest(c, charge.message || '积分不足')
    }
    const creatorWorkId = Number(body.creator_work_id || 0)
    billing = {
      transactionId: charge.transactionId || 0,
      yuan: payable,
      couponId,
      creatorWorkId: creatorWorkId > 0 ? creatorWorkId : null,
    }
  }

  try {
    const job = createAutoProduceJob(c, {
      title,
      script_text: scriptText,
      billing,
      options: {
        clipCount: body.clip_count ?? body.clipCount,
        durationSec: body.duration_sec ?? body.durationSec,
        aspectRatio: body.aspect_ratio ?? body.aspectRatio,
        dialogueLock: body.dialogue_lock ?? body.dialogueLock,
        generateImages: body.generate_images ?? body.generateImages,
        directorStyle: body.director_style ?? body.directorStyle,
        quality: quality,
        storefrontUrl: body.storefront_url ?? body.storefrontUrl,
        productImageUrl: body.product_image_url ?? body.productImageUrl,
      },
    })
    if (billing?.creatorWorkId) {
      const user = getAuthUser(c)
      if (user) {
        try {
          recordCreatorUse({
            workId: billing.creatorWorkId,
            buyerUserId: user.id,
            orderKind: 'enterprise',
            orderId: job.id,
            paidYuan: billing.yuan,
          })
        } catch { /* 分成没记上不影响出片 */ }
      }
    }
    return created(c, { ...job, price_yuan: billing?.yuan ?? null })
  } catch (err: any) {
    releaseExperienceCoupon(billing?.couponId)
    if (billing?.transactionId) {
      refundCreditTransaction(billing.transactionId, {
        summary: '企业微短剧失败退回',
        metadata: { reason: err?.message || '创建任务失败' },
      })
    }
    return badRequest(c, err?.message || '创建任务失败')
  }
})

/** GET /auto-produce/jobs — 我的任务列表 */
app.get('/jobs', async (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20)))
  return success(c, { items: listAutoProduceJobs(user.id, limit) })
})

/** GET /auto-produce/jobs/:id */
app.get('/jobs/:id', async (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  const job = getAutoProduceJob(c.req.param('id'), user.id)
  if (!job) return badRequest(c, '任务不存在')
  return success(c, job)
})

export default app
