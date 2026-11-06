import { Hono } from 'hono'
import { denyUnlessAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import {
  createUpstreamErrorMap,
  deleteUpstreamErrorMap,
  listEnabledUpstreamErrorMaps,
  listUpstreamErrorMaps,
  previewUpstreamErrorMap,
  reorderUpstreamErrorMaps,
  toApiUpstreamErrorMap,
  updateUpstreamErrorMap,
} from '../services/upstream-error-map.js'
import { badRequest, created, success } from '../utils/response.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.get('/active', (c) => {
  return success(c, { items: listEnabledUpstreamErrorMaps() })
})

app.get('/', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { items: listUpstreamErrorMaps().map(toApiUpstreamErrorMap) })
})

app.post('/preview', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  return success(c, previewUpstreamErrorMap(String(body.sample || body.text || '')))
})

app.post('/reorder', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const items = reorderUpstreamErrorMaps(Array.isArray(body.ids) ? body.ids : [])
    logActivity(getAuthUser(c), {
      action: 'settings.upstream_error_map.reorder',
      summary: `调整上游错误对应表顺序（${items.length} 条）`,
      resourceType: 'upstream_error_map',
    })
    return success(c, { items: items.map(toApiUpstreamErrorMap) })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

app.post('/', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => ({}))
  try {
    const row = createUpstreamErrorMap(body)
    logActivity(getAuthUser(c), {
      action: 'settings.upstream_error_map.create',
      summary: `新增上游错误对应：${row.matchText.slice(0, 40)}`,
      resourceType: 'upstream_error_map',
      resourceId: row.id,
    })
    return created(c, toApiUpstreamErrorMap(row))
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

app.put('/:id', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return badRequest(c, 'id 无效')
  const body = await c.req.json().catch(() => ({}))
  try {
    const row = updateUpstreamErrorMap(id, body)
    logActivity(getAuthUser(c), {
      action: 'settings.upstream_error_map.update',
      summary: `更新上游错误对应 #${id}`,
      resourceType: 'upstream_error_map',
      resourceId: id,
    })
    return success(c, toApiUpstreamErrorMap(row))
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

app.delete('/:id', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const id = Number(c.req.param('id'))
  if (!Number.isInteger(id) || id <= 0) return badRequest(c, 'id 无效')
  try {
    deleteUpstreamErrorMap(id)
    logActivity(getAuthUser(c), {
      action: 'settings.upstream_error_map.delete',
      summary: `删除上游错误对应 #${id}`,
      resourceType: 'upstream_error_map',
      resourceId: id,
    })
    return success(c, { id })
  } catch (err: any) {
    return badRequest(c, err.message)
  }
})

export default app
