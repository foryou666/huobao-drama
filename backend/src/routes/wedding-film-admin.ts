import { Hono } from 'hono'
import { badRequest, success } from '../utils/response.js'
import { denyUnlessAdmin, getAuthUser } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import { getWeddingFilmSettings, saveWeddingFilmSettings, activeFilmJimengAccountLabel } from '../services/wedding-film-settings.js'

const app = new Hono()

app.get('/', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { ...getWeddingFilmSettings(), active_jimeng_label: activeFilmJimengAccountLabel() })
})

app.put('/', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') return badRequest(c, '请提交设置')
  const saved = saveWeddingFilmSettings(body)
  const user = getAuthUser(c)
  logActivity(user, {
    action: 'wedding_film.settings',
    summary: '更新婚礼微电影价格和画质',
    resourceType: 'wedding_film_settings',
  })
  return success(c, { ...saved, active_jimeng_label: activeFilmJimengAccountLabel() })
})

export default app
