import { and, eq, inArray, lt } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  COMFY_H3_COMPAT_WORKER_ID_HEADER,
  COMFY_MINIMAX_CHANNEL,
  COMFY_MINIMAX_CLAIM_STALE_MS,
  COMFY_MINIMAX_IMAGE_MODEL,
  COMFY_MINIMAX_JOB_EXPIRE_MS,
  COMFY_MINIMAX_MAX_REFERENCE_IMAGES,
  COMFY_MINIMAX_PROVIDER,
  COMFY_MINIMAX_TASK_PREFIX,
  COMFY_MINIMAX_TASK_QUEUED,
  COMFY_MINIMAX_WORKER_ID_HEADER,
  comfyMinimaxAspectFromSize,
  comfyMinimaxClaimTaskId,
  isComfyMinimaxProvider,
  parseComfyMinimaxClaimedAt,
  parseComfyMinimaxSize,
} from '../constants/comfy-minimax.js'
import { now } from '../utils/response.js'
import { failImageGeneration } from '../utils/generation-failure.js'
import { completeImageGenerationFromBuffer } from './image-generation.js'
import { logTaskError, logTaskProgress, logTaskSuccess, logTaskWarn } from '../utils/task-logger.js'

type ImageRow = typeof schema.imageGenerations.$inferSelect
const OPEN_STATUSES = ['processing', 'pending']

export function readComfyMinimaxWorkerId(c: { req: { header: (name: string) => string | undefined } }) {
  return c.req.header(COMFY_MINIMAX_WORKER_ID_HEADER)
    || c.req.header(COMFY_H3_COMPAT_WORKER_ID_HEADER)
    || 'worker'
}

function publicBaseUrl() {
  return String(process.env.APP_PUBLIC_URL || process.env.PUBLIC_APP_URL || 'https://ai.weikuaiche.cn').replace(/\/+$/, '')
}

function toWorkerFetchUrl(raw?: string | null): string | null {
  const v = String(raw || '').trim()
  if (!v) return null
  if (v.startsWith('http://') || v.startsWith('https://') || v.startsWith('data:')) return v
  const path = v.startsWith('/') ? v : `/${v}`
  return `${publicBaseUrl()}${path}`
}

function collectImageUrls(record: ImageRow): string[] {
  if (!record.referenceImages) return []
  let refs: unknown = []
  try {
    refs = JSON.parse(record.referenceImages)
  } catch {
    return []
  }
  if (!Array.isArray(refs)) return []
  const urls = refs.map(item => toWorkerFetchUrl(String(item || ''))).filter((u): u is string => !!u)
  return [...new Set(urls)].slice(0, COMFY_MINIMAX_MAX_REFERENCE_IMAGES)
}

function isOpenRow(row: ImageRow) {
  return isComfyMinimaxProvider(row.provider) && OPEN_STATUSES.includes(String(row.status || ''))
}

function isQueuedTaskId(taskId?: string | null) {
  const tid = String(taskId || '')
  return !tid || tid.startsWith(COMFY_MINIMAX_TASK_QUEUED)
}

function listOpenRows() {
  return db.select().from(schema.imageGenerations)
    .where(and(
      eq(schema.imageGenerations.provider, COMFY_MINIMAX_PROVIDER),
      inArray(schema.imageGenerations.status, OPEN_STATUSES),
    ))
    .all()
}

export function enqueueComfyMinimaxImageGeneration(id: number) {
  db.update(schema.imageGenerations)
    .set({ taskId: COMFY_MINIMAX_TASK_QUEUED, status: 'processing', updatedAt: now() })
    .where(eq(schema.imageGenerations.id, id))
    .run()
  logTaskProgress('ImageTask', 'comfy-minimax-queued', { id })
}

function requeueStaleClaims() {
  const cutoff = Date.now() - COMFY_MINIMAX_CLAIM_STALE_MS
  for (const row of listOpenRows()) {
    const claimedAt = parseComfyMinimaxClaimedAt(row.taskId)
    if (claimedAt == null) continue
    const updatedMs = Date.parse(String(row.updatedAt || '')) || 0
    if (claimedAt < cutoff && updatedMs > 0 && updatedMs < cutoff) {
      db.update(schema.imageGenerations)
        .set({ taskId: COMFY_MINIMAX_TASK_QUEUED, updatedAt: now() })
        .where(eq(schema.imageGenerations.id, row.id))
        .run()
      logTaskWarn('ImageTask', 'comfy-minimax-requeue', { id: row.id })
    }
  }
}

export function expireStaleComfyMinimaxJobs() {
  requeueStaleClaims()
  const cutoffIso = new Date(Date.now() - COMFY_MINIMAX_JOB_EXPIRE_MS).toISOString()
  const rows = db.select().from(schema.imageGenerations)
    .where(and(
      eq(schema.imageGenerations.provider, COMFY_MINIMAX_PROVIDER),
      inArray(schema.imageGenerations.status, OPEN_STATUSES),
      lt(schema.imageGenerations.createdAt, cutoffIso),
    ))
    .all()
  const mins = Math.round(COMFY_MINIMAX_JOB_EXPIRE_MS / 60000)
  for (const row of rows) {
    failImageGeneration(row.id, `通道${COMFY_MINIMAX_CHANNEL} 排队超时（局域网节点未在 ${mins} 分钟内回传）`)
    logTaskWarn('ImageTask', 'comfy-minimax-expired', { id: row.id })
  }
}

function jobPayload(record: ImageRow) {
  const explicit = record.width && record.height
    ? { width: record.width, height: record.height }
    : null
  const size = explicit || parseComfyMinimaxSize(record.size)
  return {
    id: record.id,
    channel: COMFY_MINIMAX_CHANNEL,
    model: record.model || COMFY_MINIMAX_IMAGE_MODEL,
    prompt: record.prompt,
    negative_prompt: record.negativePrompt || null,
    seed: record.seed ?? null,
    aspect_ratio: size ? comfyMinimaxAspectFromSize(size.width, size.height) : null,
    resolution: record.quality || '1k',
    width: explicit?.width ?? null,
    height: explicit?.height ?? null,
    image_urls: collectImageUrls(record),
    created_at: record.createdAt,
    task_id: record.taskId,
    expire_at: new Date(Date.parse(String(record.createdAt || '')) + COMFY_MINIMAX_JOB_EXPIRE_MS).toISOString(),
  }
}

export function claimNextComfyMinimaxJob(workerId: string) {
  requeueStaleClaims()
  const next = listOpenRows()
    .filter(row => isQueuedTaskId(row.taskId))
    .sort((a, b) => a.id - b.id)[0]
  if (!next) return null

  const claimId = comfyMinimaxClaimTaskId(workerId)
  db.update(schema.imageGenerations)
    .set({ taskId: claimId, status: 'processing', updatedAt: now() })
    .where(and(
      eq(schema.imageGenerations.id, next.id),
      inArray(schema.imageGenerations.status, OPEN_STATUSES),
    ))
    .run()
  const [fresh] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, next.id)).all()
  if (!fresh || String(fresh.taskId) !== claimId) return null
  logTaskProgress('ImageTask', 'comfy-minimax-claimed', { id: fresh.id, workerId })
  return jobPayload(fresh)
}

export function heartbeatComfyMinimaxJob(id: number) {
  const [row] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  if (!row || !isOpenRow(row)) return false
  if (!String(row.taskId || '').startsWith('comfy-minimax:claimed:')) return false
  db.update(schema.imageGenerations)
    .set({ updatedAt: now() })
    .where(eq(schema.imageGenerations.id, id))
    .run()
  return true
}

export async function completeComfyMinimaxJob(id: number, data: ArrayBuffer, mimeType: string) {
  const [record] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  if (!record) throw new Error('任务不存在')
  if (!isOpenRow(record)) throw new Error('任务已结束，无法回传')

  db.update(schema.imageGenerations)
    .set({ taskId: `${COMFY_MINIMAX_TASK_PREFIX}done:${id}`, updatedAt: now() })
    .where(eq(schema.imageGenerations.id, id))
    .run()
  const localPath = await completeImageGenerationFromBuffer(id, COMFY_MINIMAX_PROVIDER, data, mimeType)
  logTaskSuccess('ImageTask', 'comfy-minimax-complete', { id, localPath })
  return { id, local_path: localPath }
}

export function failComfyMinimaxJob(id: number, errorMsg: string) {
  const [record] = db.select().from(schema.imageGenerations).where(eq(schema.imageGenerations.id, id)).all()
  if (!record) throw new Error('任务不存在')
  if (!isOpenRow(record)) throw new Error('任务已结束')
  failImageGeneration(id, errorMsg || '局域网 ComfyUI MiniMax H3-Image 生图失败')
  logTaskError('ImageTask', 'comfy-minimax-fail', { id, error: errorMsg })
}

let expireTimer: ReturnType<typeof setInterval> | null = null

export function startComfyMinimaxQueueWorker() {
  if (expireTimer) return
  expireStaleComfyMinimaxJobs()
  expireTimer = setInterval(() => {
    try {
      expireStaleComfyMinimaxJobs()
    } catch (err: any) {
      logTaskWarn('ImageTask', 'comfy-minimax-expire-tick', { error: err?.message || String(err) })
    }
  }, 60_000)
  if (typeof expireTimer === 'object' && expireTimer && 'unref' in expireTimer) {
    expireTimer.unref()
  }
}
