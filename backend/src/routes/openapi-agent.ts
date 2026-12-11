/**
 * LibTV 对齐的 Agent-IM OpenAPI
 * 前缀：/api/v1/openapi
 * 鉴权：Bearer yg_… 或 wo_…（OAuth）或用户 JWT
 */
import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { resolveAuthUserDetailed, type AuthUser } from '../middleware/auth.js'
import { success, badRequest, unauthorized, created } from '../utils/response.js'
import {
  changeProject,
  createOrContinueSession,
  ensureProjectBindingDramaId,
  listSessionResultUrls,
  querySession,
} from '../services/agent-im.js'
import { saveUploadedFile } from '../utils/storage.js'
import { trySyncUploadImageToOss } from '../utils/oss-entity-sync.js'
import { createReferenceUploadAsset } from '../services/asset-library.js'
import { publicMediaUrl } from '../services/partners.js'

type Vars = { user: AuthUser }

function parseBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return null
  return header.slice(7).trim() || null
}

const requireAgentAuth = createMiddleware<{ Variables: Vars }>(async (c, next) => {
  const raw = parseBearer(c.req.header('Authorization'))
  if (!raw) return unauthorized(c, '缺少 Authorization: Bearer <Access Key 或 OAuth Token>')
  const result = await resolveAuthUserDetailed(raw)
  if (!result.ok) {
    if (result.reason === 'frozen') return unauthorized(c, '账号已冻结')
    return unauthorized(c, 'Token 无效或已过期')
  }
  c.set('user', result.user)
  await next()
})

const app = new Hono<{ Variables: Vars }>()
app.use('/*', requireAgentAuth)

/** POST /openapi/session — 创建会话 / 发消息 */
app.post('/session', async (c) => {
  const user = c.get('user')
  let body: Record<string, unknown> = {}
  try { body = await c.req.json() } catch { /* empty */ }
  try {
    const data = await createOrContinueSession(user, {
      sessionId: String(body.sessionId || body.session_id || ''),
      message: String(body.message || ''),
    })
    return success(c, {
      projectUuid: data.projectUuid,
      sessionId: data.sessionId,
      projectUrl: data.projectUrl,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || String(err))
  }
})

/** GET /openapi/session/:sessionId */
app.get('/session/:sessionId', async (c) => {
  const user = c.get('user')
  const sessionId = c.req.param('sessionId')
  const afterSeq = Number(c.req.query('afterSeq') || c.req.query('after_seq') || 0)
  try {
    const data = await querySession(user, sessionId, Number.isFinite(afterSeq) ? afterSeq : 0)
    return success(c, {
      messages: data.messages,
      projectUuid: data.projectUuid,
      projectUrl: data.projectUrl,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || String(err))
  }
})

/** POST /openapi/session/change-project */
app.post('/session/change-project', (c) => {
  const user = c.get('user')
  try {
    const data = changeProject(user)
    return success(c, {
      projectUuid: data.projectUuid,
      projectUrl: data.projectUrl,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || String(err))
  }
})

/** GET /openapi/session/:sessionId/results — 列出结果 URL（对齐 download_results） */
app.get('/session/:sessionId/results', (c) => {
  const user = c.get('user')
  try {
    return success(c, listSessionResultUrls(user, c.req.param('sessionId')))
  } catch (err: any) {
    return badRequest(c, err?.message || String(err))
  }
})

/** POST /openapi/file/upload 与 /openapi/upload */
async function handleUpload(c: any) {
  const user = c.get('user') as AuthUser
  const body = await c.req.parseBody()
  const file = body['file']
  if (!file || !(file instanceof File)) return badRequest(c, 'file is required')

  const mime = String(file.type || '').toLowerCase()
  const name = String(file.name || '').toLowerCase()
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)
  const isVideo = mime.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(name)
  if (!isImage && !isVideo) return badRequest(c, '仅支持图片或视频')
  if (file.size > 200 * 1024 * 1024) return badRequest(c, '文件须小于 200MB')

  const dramaId = ensureProjectBindingDramaId(user.id)
  const buffer = await file.arrayBuffer()
  const path = await saveUploadedFile(buffer, 'uploads', file.name)
  let ossUrl: string | null = null
  try {
    if (isImage) ossUrl = await trySyncUploadImageToOss(path, dramaId)
  } catch { /* keep local */ }

  if (isImage) {
    try {
      createReferenceUploadAsset({
        dramaId: dramaId || null,
        localPath: path,
        originalName: file.name,
        userId: user.id,
      })
    } catch { /* ignore */ }
  }

  const url = publicMediaUrl(ossUrl || `/${path}`) || `/${path}`
  return created(c, { url })
}

app.post('/file/upload', handleUpload)
app.post('/upload', handleUpload)

export default app
