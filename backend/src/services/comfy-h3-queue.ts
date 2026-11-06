import { and, eq, inArray, like, lt } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  COMFY_H3_CLAIM_STALE_MS,
  COMFY_H3_JOB_EXPIRE_MS,
  COMFY_H3_PROVIDER,
  COMFY_H3_REF_LIMITS,
  COMFY_H3_TASK_PREFIX,
  COMFY_H3_TASK_QUEUED,
  COMFY_H3_VIDEO_MODEL,
  COMFY_H3_VIRTUAL_CONFIG_ID,
  COMFY_H3_WORKER_ID_HEADER,
  comfyH3ClaimTaskId,
  isComfyH3Provider,
  parseComfyH3ClaimedAt,
} from '../constants/comfy-h3.js'
import { now } from '../utils/response.js'
import { expireVideoGeneration, failVideoGeneration } from '../utils/generation-failure.js'
import { saveUploadedFile } from '../utils/storage.js'
import { trySyncStaticToOss } from '../utils/oss-entity-sync.js'
import { ensureVideoPoster } from '../utils/video-poster.js'
import { logTaskError, logTaskProgress, logTaskSuccess, logTaskWarn } from '../utils/task-logger.js'

export function buildComfyH3VirtualConfig(model?: string | null) {
  return {
    id: COMFY_H3_VIRTUAL_CONFIG_ID,
    provider: COMFY_H3_PROVIDER,
    baseUrl: 'worker://comfy-h3',
    apiKey: 'local',
    model: model || COMFY_H3_VIDEO_MODEL,
    settings: {},
  }
}

export function readComfyH3WorkerId(c: { req: { header: (name: string) => string | undefined } }) {
  return c.req.header(COMFY_H3_WORKER_ID_HEADER) || 'worker'
}

function publicBaseUrl() {
  return String(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || 'https://ai.weikuaiche.cn').replace(/\/+$/, '')
}

function toWorkerFetchUrl(raw?: string | null): string | null {
  const v = String(raw || '').trim()
  if (!v) return null
  if (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('data:')) return v
  if (v.startsWith('asset://')) return v
  const path = v.startsWith('/') ? v : `/${v}`
  return `${publicBaseUrl()}${path}`
}

function collectRefUrlsByType(
  record: typeof schema.videoGenerations.$inferSelect,
  type: 'image' | 'video' | 'audio',
): string[] {
  const urls: string[] = []
  const push = (raw?: string | null) => {
    const next = toWorkerFetchUrl(raw)
    if (next) urls.push(next)
  }
  if (type === 'image') {
    push(record.imageUrl)
    push(record.firstFrameUrl)
    if (record.referenceImageUrls) {
      try {
        const parsed = JSON.parse(record.referenceImageUrls)
        if (Array.isArray(parsed)) parsed.forEach((item) => push(String(item)))
      } catch { /* ignore */ }
    }
  }
  if (record.referencePayload) {
    try {
      const refs = JSON.parse(record.referencePayload)
      if (Array.isArray(refs)) {
        for (const ref of refs) {
          if (String(ref?.type || '').toLowerCase() === type) push(String(ref?.url || ''))
        }
      }
    } catch { /* ignore */ }
  }
  const limit = type === 'image'
    ? COMFY_H3_REF_LIMITS.images
    : type === 'video'
      ? COMFY_H3_REF_LIMITS.videos
      : COMFY_H3_REF_LIMITS.audios
  return [...new Set(urls)].slice(0, limit)
}

function collectImageUrls(record: typeof schema.videoGenerations.$inferSelect): string[] {
  return collectRefUrlsByType(record, 'image')
}

function isOpenComfyH3Row(row: typeof schema.videoGenerations.$inferSelect) {
  if (!isComfyH3Provider(row.provider) && row.model !== COMFY_H3_VIDEO_MODEL) return false
  const status = String(row.status || '')
  if (status !== 'processing' && status !== 'pending') return false
  return true
}

export async function processComfyH3VideoGeneration(id: number) {
  const [record] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!record) return
  if (record.status === 'completed' || record.status === 'failed' || record.status === 'cancelled' || record.status === 'expired') {
    return
  }
  if (!String(record.taskId || '').startsWith(COMFY_H3_TASK_PREFIX)) {
    db.update(schema.videoGenerations)
      .set({ taskId: COMFY_H3_TASK_QUEUED, status: 'processing', updatedAt: now() })
      .where(eq(schema.videoGenerations.id, id))
      .run()
  }
  logTaskProgress('VideoTask', 'comfy-h3-queued', { id })
}

function requeueStaleClaims() {
  const rows = db.select().from(schema.videoGenerations)
    .where(and(
      eq(schema.videoGenerations.provider, COMFY_H3_PROVIDER),
      inArray(schema.videoGenerations.status, ['processing', 'pending']),
      like(schema.videoGenerations.taskId, 'comfy-h3:claimed:%'),
    ))
    .all()
  const cutoff = Date.now() - COMFY_H3_CLAIM_STALE_MS
  for (const row of rows) {
    const claimedAt = parseComfyH3ClaimedAt(row.taskId)
    const updatedMs = Date.parse(String(row.updatedAt || '')) || 0
    const staleByClaim = claimedAt != null && claimedAt < cutoff
    const staleByHeartbeat = updatedMs > 0 && updatedMs < cutoff
    if (staleByClaim && staleByHeartbeat) {
      db.update(schema.videoGenerations)
        .set({ taskId: COMFY_H3_TASK_QUEUED, updatedAt: now() })
        .where(eq(schema.videoGenerations.id, row.id))
        .run()
      logTaskWarn('VideoTask', 'comfy-h3-requeue', { id: row.id })
    }
  }
}

export function expireStaleComfyH3Jobs() {
  requeueStaleClaims()
  const cutoffIso = new Date(Date.now() - COMFY_H3_JOB_EXPIRE_MS).toISOString()
  const rows = db.select().from(schema.videoGenerations)
    .where(and(
      eq(schema.videoGenerations.provider, COMFY_H3_PROVIDER),
      inArray(schema.videoGenerations.status, ['processing', 'pending']),
      lt(schema.videoGenerations.createdAt, cutoffIso),
    ))
    .all()
  for (const row of rows) {
    const mins = Math.round(COMFY_H3_JOB_EXPIRE_MS / 60000)
    expireVideoGeneration(row.id, `通道12 排队超时（局域网节点未在 ${mins} 分钟内回传）`)
    logTaskWarn('VideoTask', 'comfy-h3-expired', { id: row.id })
  }
}

function jobPayload(record: typeof schema.videoGenerations.$inferSelect) {
  return {
    id: record.id,
    prompt: record.prompt,
    model: record.model || COMFY_H3_VIDEO_MODEL,
    duration: record.duration,
    aspect_ratio: record.aspectRatio,
    resolution: record.resolution,
    image_urls: collectRefUrlsByType(record, 'image'),
    video_urls: collectRefUrlsByType(record, 'video'),
    audio_urls: collectRefUrlsByType(record, 'audio'),
    created_at: record.createdAt,
    task_id: record.taskId,
    expire_at: new Date(Date.parse(String(record.createdAt || '')) + COMFY_H3_JOB_EXPIRE_MS).toISOString(),
  }
}

export function getComfyH3QueueStats() {
  const open = db.select().from(schema.videoGenerations)
    .where(and(
      eq(schema.videoGenerations.provider, COMFY_H3_PROVIDER),
      inArray(schema.videoGenerations.status, ['processing', 'pending']),
    ))
    .all()
  const queued = open.filter(r => String(r.taskId || '').startsWith('comfy-h3:queued') || !r.taskId)
  const claimed = open.filter(r => String(r.taskId || '').startsWith('comfy-h3:claimed:'))
  return {
    pending: queued.length,
    claimed: claimed.length,
    open: open.length,
    expire_minutes: Math.round(COMFY_H3_JOB_EXPIRE_MS / 60000),
  }
}

export function claimNextComfyH3Job(workerId: string) {
  requeueStaleClaims()
  const rows = db.select().from(schema.videoGenerations)
    .where(and(
      eq(schema.videoGenerations.provider, COMFY_H3_PROVIDER),
      inArray(schema.videoGenerations.status, ['processing', 'pending']),
    ))
    .all()
    .filter(row => {
      const tid = String(row.taskId || '')
      return !tid || tid === COMFY_H3_TASK_QUEUED || tid.startsWith('comfy-h3:queued')
    })
    .sort((a, b) => a.id - b.id)

  const next = rows[0]
  if (!next) return null

  const claimId = comfyH3ClaimTaskId(workerId)
  db.update(schema.videoGenerations)
    .set({ taskId: claimId, status: 'processing', updatedAt: now() })
    .where(and(
      eq(schema.videoGenerations.id, next.id),
      inArray(schema.videoGenerations.status, ['processing', 'pending']),
    ))
    .run()
  const [fresh] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, next.id)).all()
  if (!fresh || String(fresh.taskId) !== claimId) return null
  logTaskProgress('VideoTask', 'comfy-h3-claimed', { id: fresh.id, workerId })
  return jobPayload(fresh)
}

export function heartbeatComfyH3Job(id: number, workerId: string) {
  const [row] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!row || !isOpenComfyH3Row(row)) return false
  const tid = String(row.taskId || '')
  if (!tid.startsWith('comfy-h3:claimed:')) return false
  if (workerId && tid.split(':').pop() && !tid.endsWith(workerId) && !tid.includes(`:${workerId}`)) {
    // still allow heartbeat if claimed
  }
  db.update(schema.videoGenerations)
    .set({ updatedAt: now() })
    .where(eq(schema.videoGenerations.id, id))
    .run()
  return true
}

function shouldApplyVideoToStoryboard(storyboardId: number, generationId: number): boolean {
  const rows = db.select({ id: schema.videoGenerations.id })
    .from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.storyboardId, storyboardId))
    .all()
  if (!rows.length) return true
  const latestId = Math.max(...rows.map(r => r.id))
  return generationId >= latestId
}

export async function completeComfyH3Job(id: number, data: ArrayBuffer, filename: string) {
  const [record] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!record) throw new Error('任务不存在')
  if (!isOpenComfyH3Row(record)) throw new Error('任务已结束，无法回传')

  const relative = await saveUploadedFile(data, 'videos', filename || 'comfy-h3.mp4', {
    dramaId: record.dramaId ?? undefined,
  })
  const ts = now()
  db.update(schema.videoGenerations)
    .set({
      videoUrl: relative,
      localPath: relative,
      status: 'completed',
      completedAt: ts,
      updatedAt: ts,
      taskId: `comfy-h3:done:${id}`,
      errorMsg: null,
    })
    .where(eq(schema.videoGenerations.id, id))
    .run()

  const sbId = record.storyboardId ?? null
  if (sbId && shouldApplyVideoToStoryboard(sbId, id)) {
    db.update(schema.storyboards)
      .set({ videoUrl: relative, duration: record.duration || undefined, updatedAt: ts })
      .where(eq(schema.storyboards.id, sbId))
      .run()
  }
  await trySyncStaticToOss(relative, record.dramaId).catch(() => {})
  await ensureVideoPoster(relative).catch(() => {})
  logTaskSuccess('VideoTask', 'comfy-h3-complete', { id, localPath: relative })
  return { id, local_path: relative }
}

export function failComfyH3Job(id: number, errorMsg: string) {
  const [record] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  if (!record) throw new Error('任务不存在')
  if (!isOpenComfyH3Row(record)) throw new Error('任务已结束')
  failVideoGeneration(id, errorMsg || '局域网 ComfyUI 生成失败')
  logTaskError('VideoTask', 'comfy-h3-fail', { id, error: errorMsg })
}

let expireTimer: ReturnType<typeof setInterval> | null = null

export function startComfyH3QueueWorker() {
  if (expireTimer) return
  expireStaleComfyH3Jobs()
  expireTimer = setInterval(() => {
    try {
      expireStaleComfyH3Jobs()
    } catch (err: any) {
      logTaskWarn('VideoTask', 'comfy-h3-expire-tick', { error: err?.message || String(err) })
    }
  }, 60_000)
  if (typeof expireTimer === 'object' && expireTimer && 'unref' in expireTimer) {
    expireTimer.unref()
  }
}
