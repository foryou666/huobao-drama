/**
 * 对外开放 · 灵鹿兼容视频 API
 * 前缀：/api/v1/open
 * 鉴权：Authorization: Bearer yg_…
 *
 * 对齐上游路径：
 *   GET  /v1/models
 *   POST /v1/videos
 *   GET  /v1/videos/:id
 *   POST /v1/media/tasks
 *   GET  /v1/media/tasks/:id
 */
import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { createMiddleware } from 'hono/factory'
import { db, schema } from '../db/index.js'
import { getClientIp } from '../utils/client-ip.js'
import { signUserToken, type AuthUser } from '../middleware/auth.js'
import { isAgentAccessToken, resolveAgentToken } from '../services/agent-api-keys.js'
import { getUserBalance } from '../services/credits.js'
import { findLingluVideoConfigRow } from '../services/linglu-keys.js'
import { getInternalApiBase, getPublicBaseUrl } from '../services/partners.js'
import {
  listOpenLingluModels,
  mapLingluRequestToInternal,
  OPEN_LINGLU_HEADER,
  serializeOpenLingluVideo,
} from '../services/open-linglu.js'
import {
  buildOpenLingluDocsMarkdown,
  buildOpenLingluLlmsTxt,
  buildOpenLingluModelsMarkdown,
} from '../services/open-linglu-docs.js'

type OpenVars = { openUser: AuthUser; agentTokenId: number }

const app = new Hono<{ Variables: OpenVars }>()

function parseBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

function jsonError(c: any, status: number, message: string, code?: string) {
  return c.json({
    error: {
      message,
      code: code || (status === 401 ? 'unauthorized' : status === 402 ? 'insufficient_credits' : 'error'),
      type: 'open_linglu_error',
    },
  }, status)
}

function isLoopbackIp(ip?: string | null) {
  const v = String(ip || '').trim().toLowerCase()
  return !v
    || v === '127.0.0.1'
    || v === '::1'
    || v === 'localhost'
    || v.startsWith('127.')
    || v === '::ffff:127.0.0.1'
}

const requireAgentKey = createMiddleware<{ Variables: OpenVars }>(async (c, next) => {
  const raw = parseBearer(c.req.header('Authorization'))
  if (!raw) return jsonError(c, 401, '缺少 Authorization: Bearer yg_…（请在开放平台生成 Access Key）')
  if (!isAgentAccessToken(raw)) {
    return jsonError(c, 401, '请使用本站 Access Key（yg_ 前缀），不要使用上游灵鹿 Key')
  }
  const ctx = resolveAgentToken(raw)
  if (!ctx) return jsonError(c, 401, 'Access Key 无效或已吊销')
  c.set('openUser', ctx.user)
  c.set('agentTokenId', ctx.token.id)
  await next()
})

/** 发现页（无需鉴权） */
app.get('/', (c) => {
  const base = `${getPublicBaseUrl()}/api/v1/open`
  const site = getPublicBaseUrl()
  return c.json({
    name: 'Yingguang Open API',
    compatible_with: 'linglu /v1/videos + /v1/media/tasks',
    base_url: base,
    auth: 'Authorization: Bearer yg_…（开放平台生成 Access Key）',
    docs: {
      web: `${site}/docs`,
      markdown: `${base}/docs.md`,
      models_markdown: `${base}/docs/models.md`,
      llms: `${base}/llms.txt`,
    },
    endpoints: {
      models: `GET ${base}/v1/models`,
      me: `GET ${base}/v1/me`,
      videos: `POST ${base}/v1/videos`,
      video: `GET ${base}/v1/videos/{id}`,
      media_tasks: `POST ${base}/v1/media/tasks`,
      media_task: `GET ${base}/v1/media/tasks/{id}`,
    },
    notes: [
      '请求体字段对齐灵鹿：model / prompt / seconds / resolution / aspect_ratio / image_urls / video_urls / audio_urls / inputs',
      '扣费为本站积分（100 积分 = 1 元），价格见 GET /v1/models',
      'preset 由本站固定写入 discount，客户端可省略',
      'HappyWan 需基础会员及以上；其它活动模型按价目扣费',
    ],
  })
})

/** 公开文档 Markdown（无需鉴权，对齐上游 /docs.md） */
app.get('/docs.md', (c) => {
  c.header('Content-Type', 'text/markdown; charset=utf-8')
  c.header('Cache-Control', 'public, max-age=60')
  return c.body(buildOpenLingluDocsMarkdown())
})

app.get('/llms.txt', (c) => {
  c.header('Content-Type', 'text/plain; charset=utf-8')
  c.header('Cache-Control', 'public, max-age=60')
  return c.body(buildOpenLingluLlmsTxt())
})

app.get('/docs/models.md', (c) => {
  c.header('Content-Type', 'text/markdown; charset=utf-8')
  c.header('Cache-Control', 'public, max-age=60')
  return c.body(buildOpenLingluModelsMarkdown())
})

/** 公开模型 JSON（含刊例积分价，无需 Key） */
app.get('/docs/models.json', (c) => {
  c.header('Cache-Control', 'public, max-age=60')
  return c.json({ object: 'list', data: listOpenLingluModels() })
})

app.use('/v1/*', requireAgentKey)

app.get('/v1/me', (c) => {
  const user = c.get('openUser')
  const row = findLingluVideoConfigRow()
  return c.json({
    id: user.id,
    username: user.username,
    display_name: user.displayName,
    role: user.role,
    credits_balance: getUserBalance(user.id),
    credits_per_yuan: 100,
    upstream_configured: !!row,
  })
})

app.get('/v1/models', (c) => {
  const user = c.get('openUser')
  return c.json({
    object: 'list',
    data: listOpenLingluModels({ userId: user?.id }),
  })
})

async function forwardCreate(c: any, body: Record<string, unknown>) {
  const user = c.get('openUser') as AuthUser
  let forward: Record<string, unknown>
  try {
    forward = mapLingluRequestToInternal(body)
  } catch (err: any) {
    return jsonError(c, 400, err?.message || '请求无效', 'invalid_request')
  }
  if (!String(forward.prompt || '').trim()) {
    return jsonError(c, 400, 'prompt 不能为空', 'invalid_request')
  }

  const jwt = await signUserToken(user)
  const url = `${getInternalApiBase()}/api/v1/videos`
  const internalToken = openLingluInternalToken()
  let upstream: Response
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        [OPEN_LINGLU_HEADER]: '1',
        'X-Open-Linglu-Token': internalToken,
      },
      body: JSON.stringify(forward),
    })
  } catch (err: any) {
    return jsonError(c, 502, `内部提交失败: ${err?.message || err}`, 'upstream_error')
  }

  const text = await upstream.text()
  let json: any
  try { json = JSON.parse(text) } catch { json = { raw: text } }

  if (upstream.status === 402 || json?.code === 402) {
    return jsonError(c, 402, json?.message || '积分不足', 'insufficient_credits')
  }
  if (upstream.status === 403 || json?.code === 403) {
    return jsonError(c, 403, json?.message || '无权使用该模型', 'forbidden')
  }
  if (!upstream.ok || (json?.code && json.code >= 400)) {
    return jsonError(
      c,
      upstream.status >= 400 ? upstream.status : 400,
      json?.message || text.slice(0, 400) || '提交失败',
      'submit_failed',
    )
  }

  const data = json?.data ?? json
  const id = Number(data?.id)
  if (!Number.isFinite(id) || id <= 0) {
    return jsonError(c, 502, '未返回有效任务 id', 'upstream_error')
  }
  const [row] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!row) {
    return c.json({
      id: String(id),
      object: 'video',
      status: data?.status || 'processing',
      model: data?.model || forward.model,
    }, 201)
  }
  return c.json(serializeOpenLingluVideo(row), 201)
}

app.post('/v1/videos', async (c) => {
  let body: Record<string, unknown>
  try {
    body = await c.req.json()
  } catch {
    return jsonError(c, 400, 'invalid json', 'invalid_request')
  }
  return forwardCreate(c, body)
})

app.post('/v1/media/tasks', async (c) => {
  let body: Record<string, unknown>
  try {
    body = await c.req.json()
  } catch {
    return jsonError(c, 400, 'invalid json', 'invalid_request')
  }
  // 兼容 media/tasks 多一层 operation/kind
  if (!body.model && body.params && typeof body.params === 'object') {
    body = { ...body, ...(body.params as object) }
  }
  return forwardCreate(c, body)
})

function readOwnedVideo(c: any, idParam: string) {
  const user = c.get('openUser') as AuthUser
  const id = Number(idParam)
  if (!Number.isFinite(id) || id <= 0) return { error: jsonError(c, 400, 'invalid id', 'invalid_request') }
  const [row] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!row || row.deletedAt) return { error: jsonError(c, 404, '任务不存在', 'not_found') }
  if (Number(row.userId) !== Number(user.id) && String(user.role) !== 'admin') {
    return { error: jsonError(c, 403, '无权访问该任务', 'forbidden') }
  }
  return { row }
}

app.get('/v1/videos/:id', (c) => {
  const result = readOwnedVideo(c, c.req.param('id'))
  if ('error' in result && result.error) return result.error
  return c.json(serializeOpenLingluVideo(result.row!))
})

app.get('/v1/media/tasks/:id', (c) => {
  const result = readOwnedVideo(c, c.req.param('id'))
  if ('error' in result && result.error) return result.error
  return c.json(serializeOpenLingluVideo(result.row!))
})

function openLingluInternalToken() {
  return String(
    process.env.OPEN_LINGLU_INTERNAL_TOKEN
    || process.env.JWT_SECRET
    || 'yingguang-open-linglu',
  ).trim()
}

/** 供 videos 路由识别：标记头 + 内部 Token（兼容本机回环） */
export function isTrustedOpenLingluRequest(c: {
  req: { header: (name: string) => string | undefined }
}): boolean {
  if (String(c.req.header(OPEN_LINGLU_HEADER) || '') !== '1') return false
  const got = String(c.req.header('x-open-linglu-token') || '').trim()
  if (got && got === openLingluInternalToken()) return true
  return isLoopbackIp(getClientIp(c as any))
}

export default app
