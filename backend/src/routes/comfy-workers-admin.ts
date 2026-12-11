import { Hono } from 'hono'
import { badRequest, success } from '../utils/response.js'
import { denyUnlessAdmin, getAuthUser } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import {
  ensureComfyWorkerApiKey,
  getComfyWorkerAuthStatus,
  rotateComfyWorkerApiKey,
  setComfyWorkerAuthRequired,
} from '../services/comfy-worker-auth.js'

const app = new Hono()

/** GET /admin/comfy-workers — 密钥状态（脱敏，不含明文） */
app.get('/', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  ensureComfyWorkerApiKey()
  return success(c, getComfyWorkerAuthStatus())
})

/**
 * POST /admin/comfy-workers/rotate-key
 * 生成新密钥并返回明文一次。步骤1可先调这个拿到密钥，且默认不强制校验。
 */
app.post('/rotate-key', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const user = getAuthUser(c)
  const key = rotateComfyWorkerApiKey()
  logActivity(user, {
    action: 'comfy_workers.rotate_key',
    summary: '轮换 Comfy 工作节点统一密钥',
    resourceType: 'comfy_workers',
  })
  return success(c, {
    ...getComfyWorkerAuthStatus(),
    api_key: key,
    note: '请立即写入本地 apikey.txt；此接口之后只返回脱敏值',
  })
})

/**
 * POST /admin/comfy-workers/auth-required
 * body: { required: true|false }
 * 步骤3再开强制校验；开启前须确认三台 worker 都已配置密钥。
 */
app.post('/auth-required', async (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const user = getAuthUser(c)
  let body: any = {}
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }
  if (typeof body.required !== 'boolean') {
    return badRequest(c, 'required 须为 boolean')
  }
  ensureComfyWorkerApiKey()
  setComfyWorkerAuthRequired(body.required)
  logActivity(user, {
    action: 'comfy_workers.auth_required',
    summary: body.required ? '开启 Comfy worker 强制密钥校验' : '关闭 Comfy worker 强制密钥校验',
    resourceType: 'comfy_workers',
    metadata: { required: body.required },
  })
  return success(c, getComfyWorkerAuthStatus())
})

export default app
