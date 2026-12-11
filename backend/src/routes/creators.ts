import { Hono } from 'hono'
import { badRequest, success } from '../utils/response.js'
import { denyUnlessAdmin, getAuthUser } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import {
  creatorProgramMeta,
  getCreatorProfile,
  listListedCreatorWorks,
  joinCreator,
  listCreatorRevenue,
  listCreatorSourceVideos,
  listAllCreatorRevenues,
  listCreatorWorksForAdmin,
  listMyCreatorWorks,
  markCreatorRevenuePaid,
  reviewCreatorWork,
  saveCreatorProgramSettings,
  getCreatorProgramSettings,
  submitCreatorWork,
} from '../services/creators.js'
import {
  createExperienceCoupon,
  listExperienceCoupons,
  revokeExperienceCoupon,
} from '../services/experience-coupons.js'

const app = new Hono()

app.get('/meta', (c) => success(c, creatorProgramMeta()))

app.get('/listed', (c) => success(c, {
  items: listListedCreatorWorks().map((work) => ({
    id: work.id,
    title: work.title,
    creator_name: work.creator_name,
    duration_sec: work.duration_sec,
    public_url: work.public_url,
  })),
}))

app.get('/me', (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  return success(c, { profile: getCreatorProfile(user.id) })
})

app.post('/join', async (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  const body = await c.req.json().catch(() => ({}))
  try {
    const profile = joinCreator(user.id, {
      realName: body.real_name,
      idNumber: body.id_number,
      phone: body.phone,
      wechat: body.wechat,
      payoutAccount: body.payout_account,
      payoutName: body.payout_name,
      bio: body.bio,
      agreed: body.agreed,
    })
    logActivity(user, { action: 'creator.join', summary: '创作者入驻', resourceType: 'creator_profile', resourceId: user.id })
    return success(c, { profile })
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '入驻失败')
  }
})

app.get('/sources', (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  try {
    return success(c, { items: listCreatorSourceVideos(user.id) })
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '读取失败')
  }
})

app.get('/works', (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  try {
    return success(c, { items: listMyCreatorWorks(user.id) })
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '读取失败')
  }
})

app.post('/works', async (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  const body = await c.req.json().catch(() => ({}))
  try {
    const work = submitCreatorWork(user.id, {
      sourceKind: body.source_kind,
      sourceId: body.source_id,
      title: body.title,
    })
    return success(c, work)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '提交失败')
  }
})

app.get('/revenue', (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  try {
    return success(c, listCreatorRevenue(user.id))
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '读取失败')
  }
})

const admin = new Hono()

admin.get('/settings', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, getCreatorProgramSettings())
})

admin.put('/settings', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  const saved = saveCreatorProgramSettings(body)
  logActivity(getAuthUser(c), { action: 'creator.settings', summary: '更新创作者分成比例' })
  return success(c, saved)
})

admin.get('/works', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { items: listCreatorWorksForAdmin(String(c.req.query('status') || '')) })
})

admin.post('/works/:id/review', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  const action = body.action === 'list' ? 'list' : 'reject'
  try {
    const work = reviewCreatorWork(Number(c.req.param('id')), action, body.reason)
    return success(c, work)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '处理失败')
  }
})

admin.get('/revenues', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { items: listAllCreatorRevenues() })
})

admin.post('/revenues/:id/paid', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  markCreatorRevenuePaid(Number(c.req.param('id')))
  return success(c, { ok: true })
})

admin.get('/coupons', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { items: listExperienceCoupons() })
})

admin.post('/coupons', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({}))
  try {
    const coupon = createExperienceCoupon({
      code: body.code,
      product: body.product,
      yuanOff: body.yuan_off,
      maxUses: body.max_uses,
      userId: body.user_id,
      note: body.note,
      expiresAt: body.expires_at,
      createdBy: user?.id,
    })
    return success(c, coupon)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '发券失败')
  }
})

admin.post('/coupons/:id/revoke', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  revokeExperienceCoupon(Number(c.req.param('id')))
  return success(c, { ok: true })
})

export { admin as creatorAdmin }
export default app
