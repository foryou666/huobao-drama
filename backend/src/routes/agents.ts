import { Hono } from 'hono'
import { badRequest, success } from '../utils/response.js'
import { denyUnlessAdmin, getAuthUser } from '../middleware/auth.js'
import { getAgentAccount, getAgentTiers, saveAgentTiers } from '../services/agents.js'

const app = new Hono()

app.get('/meta', (c) => success(c, { tiers: getAgentTiers() }))

app.get('/me', (c) => {
  const user = getAuthUser(c)
  if (!user) return badRequest(c, '未登录')
  return success(c, { account: getAgentAccount(user.id) })
})

const admin = new Hono()

admin.get('/', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  return success(c, { tiers: getAgentTiers() })
})

admin.put('/', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const body = await c.req.json().catch(() => null)
  return success(c, { tiers: saveAgentTiers(body) })
})

export { admin as agentAdmin }
export default app
