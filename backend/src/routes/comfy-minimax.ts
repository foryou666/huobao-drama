import { Hono } from 'hono'
import { badRequest, notFound, success } from '../utils/response.js'
import {
  COMFY_MINIMAX_CHANNEL,
  COMFY_MINIMAX_IMAGE_MODEL,
  COMFY_MINIMAX_MAX_UPLOAD_BYTES,
} from '../constants/comfy-minimax.js'
import {
  claimNextComfyMinimaxJob,
  completeComfyMinimaxJob,
  failComfyMinimaxJob,
  heartbeatComfyMinimaxJob,
  readComfyMinimaxWorkerId,
} from '../services/comfy-minimax-queue.js'
import { comfyWorkerAuthMiddleware } from '../services/comfy-worker-auth.js'

const app = new Hono()
app.use('*', comfyWorkerAuthMiddleware)

const IMAGE_FILE_FIELDS = ['image', 'images', 'file']
const EXT_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

function resolveMimeType(file: any): string | null {
  const declared = String(file?.type || '').toLowerCase()
  if (declared.startsWith('image/')) return declared
  const ext = String(file?.name || '').split('.').pop()?.toLowerCase() || ''
  return EXT_MIME[ext] || (declared ? null : 'image/png')
}

app.get('/health', (c) => {
  return success(c, { ok: true, channel: COMFY_MINIMAX_CHANNEL, kind: 'image', model: COMFY_MINIMAX_IMAGE_MODEL })
})

app.post('/jobs/claim', (c) => {
  const job = claimNextComfyMinimaxJob(readComfyMinimaxWorkerId(c))
  return success(c, { job })
})

app.post('/jobs/:id/heartbeat', (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  const ok = heartbeatComfyMinimaxJob(id)
  if (!ok) return notFound(c, '任务不在领取状态')
  return success(c, { ok: true })
})

app.post('/jobs/:id/complete', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  let body: Record<string, unknown>
  try {
    body = await c.req.parseBody({ all: true })
  } catch {
    return badRequest(c, '请以 multipart 上传 image 文件')
  }
  let file: any = null
  for (const field of IMAGE_FILE_FIELDS) {
    const raw = body[field]
    const candidate = Array.isArray(raw) ? raw[0] : raw
    if (candidate && typeof candidate !== 'string') {
      file = candidate
      break
    }
  }
  if (!file) return badRequest(c, '缺少 image 文件')

  let buf: ArrayBuffer
  if (typeof file.arrayBuffer === 'function') {
    buf = await file.arrayBuffer()
  } else if (Buffer.isBuffer(file)) {
    buf = new Uint8Array(file).slice().buffer
  } else {
    return badRequest(c, '缺少 image 文件')
  }
  if (!buf.byteLength) return badRequest(c, '空图片文件')
  if (buf.byteLength > COMFY_MINIMAX_MAX_UPLOAD_BYTES) return badRequest(c, '图片文件过大')
  const mimeType = resolveMimeType(file)
  if (!mimeType) return badRequest(c, '仅支持 png / jpeg / webp 图片')

  try {
    const result = await completeComfyMinimaxJob(id, buf, mimeType)
    return success(c, result)
  } catch (err: any) {
    return badRequest(c, err?.message || '回传失败')
  }
})

app.post('/jobs/:id/fail', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  let body: any = {}
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }
  try {
    failComfyMinimaxJob(id, String(body.error || body.message || 'ComfyUI MiniMax H3-Image 生图失败'))
    return success(c, { ok: true })
  } catch (err: any) {
    return badRequest(c, err?.message || '标记失败出错')
  }
})

export default app
