import { Hono } from 'hono'
import { success, badRequest, forbidden, notFound } from '../utils/response.js'
import type { AuthVariables } from '../middleware/auth.js'
import { getAuthUser } from '../middleware/auth.js'
import {
  createWeddingFilmOrder,
  canUseWeddingFilm,
  getWeddingFilmOrder,
  listWeddingFilmOrders,
  weddingFilmMeta,
} from '../services/wedding-film.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.get('/meta', (c) => {
  return success(c, weddingFilmMeta(null))
})

app.get('/orders', (c) => {
  const user = getAuthUser(c)
  return success(c, { items: listWeddingFilmOrders(user.id) })
})

app.get('/orders/:id', (c) => {
  const user = getAuthUser(c)
  const order = getWeddingFilmOrder(Number(c.req.param('id')), user.id)
  if (!order) return notFound(c, '订单不存在')
  return success(c, order)
})

app.post('/orders', async (c) => {
  const user = getAuthUser(c)
  if (!canUseWeddingFilm(user.role)) {
    return forbidden(c, '婚礼微电影暂时关闭，本次不会扣积分')
  }
  const body = await c.req.json().catch(() => null) as {
    template_id?: string
    skill_id?: string
    groom_photo?: string
    bride_photo?: string
    groom_name?: string
    bride_name?: string
    music_mode?: string
    music_track?: string
    music_disclaimer_accepted?: boolean
    quality?: string
    order_mode?: string
    story?: string
    minutes?: number
    package_span?: string
    coupon_code?: string
  } | null
  if (!body) return badRequest(c, '请提交照片和样片 Skill')
  try {
    const order = await createWeddingFilmOrder({
      userId: user.id,
      role: user.role,
      templateId: String(body.skill_id || body.template_id || ''),
      groomPhoto: body.groom_photo,
      bridePhoto: body.bride_photo,
      groomName: body.groom_name,
      brideName: body.bride_name,
      musicMode: body.music_mode,
      musicTrack: body.music_track,
      musicDisclaimerAccepted: body.music_disclaimer_accepted,
      quality: body.quality,
      orderMode: body.order_mode,
      story: body.story,
      minutes: body.minutes,
      packageSpan: body.package_span,
      couponCode: body.coupon_code,
    })
    return success(c, order)
  } catch (err) {
    const message = err instanceof Error ? err.message : '提交失败'
    if (/积分不足/.test(message)) return badRequest(c, message)
    return badRequest(c, message)
  }
})

export default app
