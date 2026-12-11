import { Hono } from 'hono'
import { denyUnlessAdmin, type AuthVariables } from '../middleware/auth.js'
import {
  createHomeCampaign,
  deleteHomeCampaign,
  getHomeCampaign,
  listHomeCampaigns,
  updateHomeCampaign,
} from '../services/home-campaigns.js'
import { badRequest, created, notFound, success } from '../utils/response.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.get('/admin', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { items: listHomeCampaigns(false) })
})

app.get('/', (c) => {
  return success(c, { items: listHomeCampaigns(true) })
})

app.get('/:id', (c) => {
  const item = getHomeCampaign(Number(c.req.param('id')))
  if (!item || !item.published) return notFound(c, '活动不存在')
  return success(c, item)
})

app.post('/', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') return badRequest(c, '请填写活动内容')
  const result = createHomeCampaign(body)
  if ('error' in result) return badRequest(c, result.error)
  return created(c, result.item)
})

app.put('/:id', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') return badRequest(c, '请填写活动内容')
  const result = updateHomeCampaign(Number(c.req.param('id')), body)
  if ('error' in result) return badRequest(c, result.error)
  return success(c, result.item)
})

app.delete('/:id', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  if (!deleteHomeCampaign(Number(c.req.param('id')))) return notFound(c, '活动不存在')
  return success(c, { ok: true })
})

export default app
