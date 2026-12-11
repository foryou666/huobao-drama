import { Hono } from 'hono'
import { badRequest, success } from '../utils/response.js'
import { denyUnlessAdmin, getAuthUser } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import {
  getEnterprisePromoSettings,
  saveEnterprisePromoSettings,
  activeFilmJimengAccountLabel,
} from '../services/wedding-film-settings.js'
import { listEnterprisePromoFilms } from '../services/auto-produce.js'

const app = new Hono()

function publicPricing() {
  const settings = getEnterprisePromoSettings()
  return {
    enabled: settings.enabled,
    tiers: settings.tiers,
    custom_sd_yuan_per_min: settings.custom_sd_yuan_per_min,
    custom_hd_yuan_per_min: settings.custom_hd_yuan_per_min,
    custom_max_minutes: settings.custom_max_minutes,
    credits_per_yuan: CREDITS_PER_YUAN,
  }
}

app.get('/meta', (c) => success(c, publicPricing()))

app.get('/mine', (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  return success(c, { items: listEnterprisePromoFilms(user.id) })
})

app.get('/', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { ...getEnterprisePromoSettings(), active_jimeng_label: activeFilmJimengAccountLabel() })
})

app.put('/', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') return badRequest(c, '请提交设置')
  const saved = saveEnterprisePromoSettings(body)
  const user = getAuthUser(c)
  logActivity(user, {
    action: 'enterprise_promo.settings',
    summary: '更新企业微短剧价格和画质',
    resourceType: 'enterprise_promo_settings',
  })
  return success(c, { ...saved, active_jimeng_label: activeFilmJimengAccountLabel() })
})

export default app
