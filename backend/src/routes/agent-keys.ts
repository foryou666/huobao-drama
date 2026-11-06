/**
 * 用户 Agent Access Key 管理（JWT 登录后创建/吊销；明文仅创建时返回一次）
 * 前缀：/api/v1/agent-keys
 */
import { Hono } from 'hono'
import { getAuthUser } from '../middleware/auth.js'
import { success, created, badRequest, notFound } from '../utils/response.js'
import {
  createAgentToken,
  listAgentTokensForUser,
  revokeAgentToken,
  serializeAgentToken,
} from '../services/agent-api-keys.js'

const app = new Hono()

app.get('/', (c) => {
  const user = getAuthUser(c)
  const items = listAgentTokensForUser(user.id).map(serializeAgentToken)
  return success(c, { items })
})

app.post('/', async (c) => {
  const user = getAuthUser(c)
  let body: Record<string, unknown> = {}
  try {
    body = await c.req.json()
  } catch { /* empty ok */ }
  const name = String(body.name || body.label || '').trim()
  const active = listAgentTokensForUser(user.id).filter(t => !t.revokedAt)
  if (active.length >= 10) {
    return badRequest(c, '每个账号最多 10 个有效 Access Key，请先吊销不用的密钥')
  }
  const { token, raw } = createAgentToken(user.id, name || undefined)
  return created(c, {
    ...serializeAgentToken(token),
    access_token: raw,
    hint: '请立即复制保存，关闭后无法再次查看完整密钥',
  })
})

app.delete('/:id', (c) => {
  const user = getAuthUser(c)
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, 'invalid id')
  const row = revokeAgentToken(user.id, id)
  if (!row) return notFound(c, '密钥不存在')
  return success(c, serializeAgentToken(row))
})

export default app
