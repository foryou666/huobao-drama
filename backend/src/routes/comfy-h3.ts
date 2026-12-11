import { Hono } from 'hono'
import { badRequest, notFound, success } from '../utils/response.js'
import {
  claimNextComfyH3Job,
  completeComfyH3Job,
  failComfyH3Job,
  heartbeatComfyH3Job,
  readComfyH3WorkerId,
} from '../services/comfy-h3-queue.js'
import { comfyWorkerAuthMiddleware } from '../services/comfy-worker-auth.js'

const app = new Hono()
app.use('*', comfyWorkerAuthMiddleware)

app.get('/health', (c) => {
  return success(c, { ok: true, channel: 12 })
})

app.post('/jobs/claim', (c) => {
  const job = claimNextComfyH3Job(readComfyH3WorkerId(c))
  return success(c, { job })
})

app.post('/jobs/:id/heartbeat', (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  const ok = heartbeatComfyH3Job(id, readComfyH3WorkerId(c))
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
    return badRequest(c, '请以 multipart 上传 video 文件')
  }
  const file = body.video as any
  if (!file) return badRequest(c, '缺少 video 文件')
  let buf: ArrayBuffer
  let filename = 'comfy-h3.mp4'
  if (typeof file.arrayBuffer === 'function') {
    buf = await file.arrayBuffer()
    filename = file.name || filename
  } else if (Buffer.isBuffer(file)) {
    buf = new Uint8Array(file).slice().buffer
  } else {
    return badRequest(c, '缺少 video 文件')
  }
  if (!buf.byteLength) return badRequest(c, '空视频文件')
  try {
    const result = await completeComfyH3Job(id, buf, filename)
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
    failComfyH3Job(id, String(body.error || body.message || 'ComfyUI 生成失败'))
    return success(c, { ok: true })
  } catch (err: any) {
    return badRequest(c, err?.message || '标记失败出错')
  }
})

export default app
