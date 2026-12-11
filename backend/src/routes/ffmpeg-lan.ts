import fs from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { fileURLToPath } from 'url'
import { Hono } from 'hono'
import { badRequest, notFound, success } from '../utils/response.js'
import { comfyWorkerAuthMiddleware } from '../services/comfy-worker-auth.js'
import { COMFY_H3_WORKER_ID_HEADER } from '../constants/comfy-h3.js'
import {
  claimNextFfmpegLanJob,
  completeFfmpegLanJob,
  completeFfmpegLanJson,
  saveFfmpegLanBreakdown,
  failFfmpegLanJob,
  heartbeatFfmpegLanJob,
  resolveFfmpegLanSource,
  saveFfmpegLanFrame,
} from '../services/ffmpeg-lan-queue.js'

const app = new Hono()
app.use('*', comfyWorkerAuthMiddleware)

function workerId(c: { req: { header: (name: string) => string | undefined } }) {
  return c.req.header(COMFY_H3_WORKER_ID_HEADER) || c.req.header('x-ffmpeg-lan-worker-id') || 'worker'
}

const WORKER_SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workers/ffmpeg-lan-worker.mjs')
const REA_WORKER_SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../workers/rea-video-worker.mjs')

app.get('/health', (c) => success(c, { ok: true, kind: 'ffmpeg-lan' }))

app.get('/worker.mjs', (c) => {
  if (!fs.existsSync(WORKER_SCRIPT)) return notFound(c, '脚本不存在')
  const body = fs.readFileSync(WORKER_SCRIPT)
  return new Response(body, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
})

app.get('/rea-video-worker.mjs', (c) => {
  if (!fs.existsSync(REA_WORKER_SCRIPT)) return notFound(c, '脚本不存在')
  const body = fs.readFileSync(REA_WORKER_SCRIPT)
  return new Response(body, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
})

app.post('/jobs/claim', (c) => {
  const job = claimNextFfmpegLanJob(workerId(c), c.req.header('x-ffmpeg-lan-ops'))
  return success(c, { job })
})

app.post('/jobs/:id/heartbeat', (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  const ok = heartbeatFfmpegLanJob(id, workerId(c))
  if (!ok) return notFound(c, '任务不在领取状态')
  return success(c, { ok: true })
})

app.get('/jobs/:id/sources/:index', async (c) => {
  const id = Number(c.req.param('id'))
  const index = Number(c.req.param('index'))
  if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(index) || index < 0) return badRequest(c, 'invalid id')
  try {
    const abs = await resolveFfmpegLanSource(id, index)
    const webStream = Readable.toWeb(fs.createReadStream(abs)) as ReadableStream
    return new Response(webStream, {
      headers: { 'Content-Type': 'video/mp4' },
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '读源片失败')
  }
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
  let filename = `lan-${id}.mp4`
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
    const result = await completeFfmpegLanJob(id, buf, filename)
    return success(c, result)
  } catch (err: any) {
    return badRequest(c, err?.message || '回传失败')
  }
})

app.post('/jobs/:id/frames', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  let body: Record<string, unknown>
  try {
    body = await c.req.parseBody({ all: true })
  } catch {
    return badRequest(c, '请以 multipart 上传 frame 文件')
  }
  const file = body.frame as any
  if (!file || typeof file.arrayBuffer !== 'function') return badRequest(c, '缺少 frame 文件')
  const buf = await file.arrayBuffer()
  if (!buf.byteLength) return badRequest(c, '空帧')
  try {
    const result = await saveFfmpegLanFrame(id, buf, file.name || `frame-${id}.jpg`)
    return success(c, result)
  } catch (err: any) {
    return badRequest(c, err?.message || '回传失败')
  }
})

app.post('/jobs/:id/breakdown', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  let body: Record<string, unknown>
  try {
    body = await c.req.parseBody({ all: true })
  } catch {
    return badRequest(c, '请以 multipart 上传 breakdown 文件')
  }
  const file = body.breakdown as any
  if (!file || typeof file.arrayBuffer !== 'function') return badRequest(c, '缺少 breakdown 文件')
  const buf = Buffer.from(await file.arrayBuffer())
  try {
    return success(c, saveFfmpegLanBreakdown(id, buf))
  } catch (err: any) {
    return badRequest(c, err?.message || '回传失败')
  }
})

app.post('/jobs/:id/result', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  let body: unknown = {}
  try { body = await c.req.json() } catch { body = {} }
  try {
    return success(c, completeFfmpegLanJson(id, body))
  } catch (err: any) {
    return badRequest(c, err?.message || '回传失败')
  }
})

app.post('/jobs/:id/fail', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, 'invalid id')
  let body: any = {}
  try { body = await c.req.json() } catch { body = {} }
  try {
    failFfmpegLanJob(id, String(body.error || body.message || '成片处理失败'))
    return success(c, { ok: true })
  } catch (err: any) {
    return badRequest(c, err?.message || '标记失败出错')
  }
})

export default app
