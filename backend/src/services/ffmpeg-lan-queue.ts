/**
 * 局域网 ffmpeg 队列：服务器只排队和收成片，不在本机转码。
 * 协议与通道12 相同：worker 来领，做完 multipart 回传。
 */
import fs from 'fs'
import path from 'path'
import { and, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { getAbsolutePath, saveUploadedFile } from '../utils/storage.js'
import { ensureLocalMediaPath } from '../utils/media-path.js'
import { trySyncStaticToOss } from '../utils/oss-entity-sync.js'
import { logTaskError, logTaskProgress, logTaskSuccess } from '../utils/task-logger.js'

export const FFMPEG_LAN_PROVIDER = 'ffmpeg-lan'
const TASK_QUEUED = 'ffmpeg-lan:queued'
const CLAIM_STALE_MS = 45 * 60 * 1000

function claimTaskId(workerId: string) {
  const id = String(workerId || 'worker').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'worker'
  return `ffmpeg-lan:claimed:${Date.now()}:${id}`
}

function claimedAt(taskId?: string | null): number | null {
  const m = String(taskId || '').match(/^ffmpeg-lan:claimed:(\d+)/)
  return m ? Number(m[1]) : null
}

type JobSpec = {
  op: string
  sources: string[]
  start_sec: number
  duration_sec: number
  band_ratio: number
  threshold: number
  times: number[]
  loop: boolean
  output_dir: string
  output_name: string
}

const OPS = new Set(['concat', 'cut', 'mux', 'scene-detect', 'blur-band', 'audio-extract', 'frames', 'rea-decompose', 'rea-prompts', 'rea-prompts-vlm', 'rea-prompts-lines', 'rea-prompts-grammar', 'rea-prompts-grammar2', 'rea-prompts-grammar3', 'rea-prompts-grammar4', 'rea-prompts-keep', 'rea-prompts-ready'])

function safeDir(value: unknown, fallback: string) {
  const dir = String(value || fallback).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  if (!dir || dir.includes('..') || !/^[a-z0-9/_-]+$/i.test(dir)) return fallback
  return dir
}

function parseSpec(raw?: string | null): JobSpec {
  let data: any = []
  try { data = JSON.parse(String(raw || '[]')) } catch { data = [] }
  if (Array.isArray(data)) {
    return {
      op: 'concat',
      sources: data.map((item) => String(item || '').trim()).filter(Boolean),
      start_sec: 0,
      duration_sec: 0,
      band_ratio: 0,
      threshold: 0.32,
      times: [],
      loop: false,
      output_dir: 'merged',
      output_name: '',
    }
  }
  const op = String(data?.op || 'concat')
  const name = String(data?.output_name || '')
  return {
    op: OPS.has(op) ? op : 'concat',
    sources: Array.isArray(data?.sources) ? data.sources.map((item: unknown) => String(item || '').trim()).filter(Boolean) : [],
    start_sec: Number(data?.start_sec) || 0,
    duration_sec: Number(data?.duration_sec) || 0,
    band_ratio: Number(data?.band_ratio) || 0,
    threshold: Number(data?.threshold) || 0.32,
    times: Array.isArray(data?.times) ? data.times.map(Number).filter((n: number) => Number.isFinite(n)).slice(0, 80) : [],
    loop: data?.loop === true,
    output_dir: safeDir(data?.output_dir, 'merged'),
    output_name: /^[a-zA-Z0-9._-]+$/.test(name) ? name : '',
  }
}

function parseOps(header?: string | null) {
  const list = String(header || '').split(',').map((item) => item.trim()).filter((item) => OPS.has(item))
  return new Set(list.length ? list : ['concat'])
}

function requeueStaleClaims() {
  const cutoff = Date.now() - CLAIM_STALE_MS
  const rows = db.select().from(schema.videoMerges)
    .where(and(
      eq(schema.videoMerges.provider, FFMPEG_LAN_PROVIDER),
      eq(schema.videoMerges.status, 'processing'),
    ))
    .all()
  for (const row of rows) {
    const at = claimedAt(row.taskId)
    if (at != null && at < cutoff) {
      db.update(schema.videoMerges)
        .set({ status: 'pending', taskId: TASK_QUEUED, errorMsg: null })
        .where(eq(schema.videoMerges.id, row.id))
        .run()
    }
  }
}

export function enqueueFfmpegConcat(input: {
  episodeId: number
  dramaId: number
  title: string
  sources: string[]
}) {
  const sources = input.sources.map((item) => String(item || '').trim()).filter(Boolean)
  if (!sources.length) throw new Error('没有可拼接的镜头')
  const res = db.insert(schema.videoMerges).values({
    episodeId: input.episodeId,
    dramaId: input.dramaId,
    title: input.title,
    provider: FFMPEG_LAN_PROVIDER,
    model: 'concat',
    status: 'pending',
    scenes: JSON.stringify(sources),
    taskId: TASK_QUEUED,
    createdAt: now(),
  }).run()
  const id = Number(res.lastInsertRowid)
  logTaskProgress('MergeTask', 'ffmpeg-lan-queued', { id, clips: sources.length, episodeId: input.episodeId })
  return id
}

export function enqueueFfmpegOp(input: {
  episodeId?: number | null
  dramaId?: number | null
  title: string
  spec: {
    op: string
    sources: string[]
    start_sec?: number
    duration_sec?: number
    band_ratio?: number
    threshold?: number
    times?: number[]
    loop?: boolean
    output_dir?: string
    output_name?: string
  }
}) {
  const sources = input.spec.sources.map((item) => String(item || '').trim()).filter(Boolean)
  if (!sources.length) throw new Error('没有可处理的视频')
  const spec = { ...input.spec, sources }
  const res = db.insert(schema.videoMerges).values({
    episodeId: input.episodeId ?? null,
    dramaId: input.dramaId ?? null,
    title: input.title,
    provider: FFMPEG_LAN_PROVIDER,
    model: OPS.has(spec.op) ? spec.op : 'concat',
    status: 'pending',
    scenes: JSON.stringify(spec),
    taskId: TASK_QUEUED,
    createdAt: now(),
  }).run()
  const id = Number(res.lastInsertRowid)
  logTaskProgress('MergeTask', 'ffmpeg-lan-queued', { id, op: spec.op, clips: sources.length })
  return id
}

function payload(row: typeof schema.videoMerges.$inferSelect) {
  const spec = parseSpec(row.scenes)
  const inputs = spec.sources.map((item, index) => ({
    index,
    url: /^https?:\/\//i.test(item) ? item : null,
    key: item,
  }))
  const base = {
    id: row.id,
    kind: spec.op,
    episode_id: row.episodeId,
    drama_id: row.dramaId,
    title: row.title,
    start_sec: spec.start_sec,
    duration_sec: spec.duration_sec,
    band_ratio: spec.band_ratio,
    threshold: spec.threshold,
    times: spec.times,
    loop: spec.loop,
  }
  if (spec.op === 'concat') return { ...base, sources: inputs }
  return { ...base, inputs }
}

export function claimNextFfmpegLanJob(workerId: string, opsHeader?: string | null) {
  requeueStaleClaims()
  const supported = parseOps(opsHeader)
  const rows = db.select().from(schema.videoMerges)
    .where(and(
      eq(schema.videoMerges.provider, FFMPEG_LAN_PROVIDER),
      eq(schema.videoMerges.status, 'pending'),
    ))
    .all()
    .filter((row) => String(row.taskId || '') === TASK_QUEUED && supported.has(parseSpec(row.scenes).op))
    .sort((a, b) => a.id - b.id)
  const next = rows[0]
  if (!next) return null
  const taskId = claimTaskId(workerId)
  db.update(schema.videoMerges)
    .set({ status: 'processing', taskId, errorMsg: null })
    .where(and(eq(schema.videoMerges.id, next.id), eq(schema.videoMerges.status, 'pending')))
    .run()
  const [fresh] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, next.id)).all()
  if (!fresh || fresh.taskId !== taskId) return null
  logTaskProgress('MergeTask', 'ffmpeg-lan-claimed', { id: fresh.id, workerId })
  return payload(fresh)
}

export function heartbeatFfmpegLanJob(id: number, workerId: string) {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER || row.status !== 'processing') return false
  if (!String(row.taskId || '').startsWith('ffmpeg-lan:claimed:')) return false
  db.update(schema.videoMerges)
    .set({ taskId: claimTaskId(workerId) })
    .where(eq(schema.videoMerges.id, id))
    .run()
  return true
}

export async function resolveFfmpegLanSource(id: number, index: number): Promise<string> {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER || row.status !== 'processing') {
    throw new Error('任务不在领取状态')
  }
  const rel = parseSpec(row.scenes).sources[index]
  if (!rel || /^https?:\/\//i.test(rel)) throw new Error('这一段不在服务器上')
  const abs = path.resolve(getAbsolutePath(rel))
  const root = path.resolve(getAbsolutePath('static'))
  const fromRoot = path.relative(root, abs)
  if (!fromRoot || fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) throw new Error('路径不允许')
  if (fs.existsSync(abs)) return abs
  // 本地已清理 → 从 OSS 拉回再交给局域网 worker
  const fallback = await ensureLocalMediaPath(rel)
  if (!fallback) throw new Error('源片不存在')
  return fallback
}

export async function completeFfmpegLanJob(id: number, data: ArrayBuffer, filename: string) {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER) throw new Error('任务不存在')
  if (row.status !== 'processing') throw new Error('任务已结束，无法回传')
  const spec = parseSpec(row.scenes)
  const relative = spec.output_name
    ? writeNamedFile(data, spec.output_dir, spec.output_name)
    : await saveUploadedFile(data, spec.output_dir, filename || `lan-${id}.mp4`, {
      dramaId: row.dramaId ?? undefined,
    })
  const ts = now()
  db.update(schema.videoMerges)
    .set({
      status: 'completed',
      mergedUrl: relative,
      taskId: `ffmpeg-lan:done:${id}`,
      errorMsg: null,
      completedAt: ts,
    })
    .where(eq(schema.videoMerges.id, id))
    .run()
  if (row.episodeId) {
    db.update(schema.episodes)
      .set({ videoUrl: relative, updatedAt: ts })
      .where(eq(schema.episodes.id, row.episodeId))
      .run()
  }
  await trySyncStaticToOss(relative, row.dramaId).catch(() => {})
  logTaskSuccess('MergeTask', 'ffmpeg-lan-complete', { id, output: relative })
  return { id, local_path: relative }
}

function writeNamedFile(data: ArrayBuffer, dir: string, name: string) {
  const root = path.resolve(getAbsolutePath('static'))
  const abs = path.resolve(root, dir, name)
  const fromRoot = path.relative(root, abs)
  if (!fromRoot || fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) throw new Error('路径不允许')
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, Buffer.from(data))
  return `static/${dir}/${name}`.replace(/\\/g, '/')
}

export async function saveFfmpegLanFrame(id: number, data: ArrayBuffer, filename: string) {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER) throw new Error('任务不存在')
  if (row.status !== 'processing') throw new Error('任务已结束，无法回传')
  if (parseSpec(row.scenes).op !== 'frames') throw new Error('这个任务不收帧')
  if (!data.byteLength) throw new Error('空帧')
  const relative = await saveUploadedFile(data, 'frames/repaint', filename || `frame-${id}.jpg`, {
    dramaId: row.dramaId ?? undefined,
  })
  return { path: relative }
}

export function saveFfmpegLanBreakdown(id: number, data: Buffer) {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER) throw new Error('任务不存在')
  if (row.status !== 'processing') throw new Error('任务已结束，无法回传')
  const spec = parseSpec(row.scenes)
  if (!String(spec.op).startsWith('rea-')) throw new Error('这个任务不收拆片结果')
  if (!data.byteLength) throw new Error('空的拆片结果')
  if (data.byteLength > 30_000_000) throw new Error('拆片结果过大')
  JSON.parse(data.toString('utf8'))
  const relative = `static/ffmpeg-lan/rea/${id}.json`
  const abs = getAbsolutePath(relative)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, data)
  return { path: relative }
}

function clipReaAssets(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null
  const sceneRaw = (raw as any).scene
  const scene = sceneRaw && typeof sceneRaw === 'object'
    ? { name: String(sceneRaw.name || '').slice(0, 40), image_prompt: String(sceneRaw.image_prompt || '').slice(0, 800) }
    : null
  const characters = (Array.isArray((raw as any).characters) ? (raw as any).characters : []).slice(0, 12).map((item: any) => ({
    name: String(item?.name || '').slice(0, 20),
    image_prompt: String(item?.image_prompt || '').slice(0, 800),
    shots: Array.isArray(item?.shots) ? item.shots.map(Number).filter((n: number) => Number.isFinite(n)).slice(0, 40) : [],
  })).filter((item: { name: string }) => item.name)
  if (!scene && !characters.length) return null
  return { scene, characters }
}

export function completeFfmpegLanJson(id: number, result: unknown) {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER) throw new Error('任务不存在')
  if (row.status !== 'processing') throw new Error('任务已结束，无法回传')
  const spec = parseSpec(row.scenes)
  let body: unknown = result
  if (spec.op === 'scene-detect') {
    const times = Array.isArray((result as any)?.times) ? (result as any).times.map(Number).filter((n: number) => Number.isFinite(n)).slice(0, 500) : []
    body = { times }
  } else if (spec.op === 'frames') {
    const frames = Array.isArray((result as any)?.frames) ? (result as any).frames : []
    const clean = frames.map((item: any) => ({
      time: Number(item?.time),
      path: String(item?.path || ''),
    })).filter((item: { time: number; path: string }) => Number.isFinite(item.time) && item.path.startsWith('static/frames/repaint/'))
    for (const item of clean) {
      const abs = path.resolve(getAbsolutePath(item.path))
      const root = path.resolve(getAbsolutePath('static'))
      const fromRoot = path.relative(root, abs)
      if (!fromRoot || fromRoot.startsWith('..') || path.isAbsolute(fromRoot) || !fs.existsSync(abs)) {
        throw new Error('帧不存在')
      }
    }
    body = { frames: clean }
  } else if (spec.op === 'rea-decompose' || spec.op === 'rea-prompts' || spec.op === 'rea-prompts-vlm' || spec.op === 'rea-prompts-lines' || spec.op === 'rea-prompts-grammar' || spec.op === 'rea-prompts-grammar2' || spec.op === 'rea-prompts-grammar3' || spec.op === 'rea-prompts-grammar4' || spec.op === 'rea-prompts-keep' || spec.op === 'rea-prompts-ready') {
    const rawGroups = Array.isArray((result as any)?.groups) ? (result as any).groups : []
    const breakdownPath = String((result as any)?.breakdown_path || '')
    body = {
      breakdown_path: breakdownPath.startsWith('static/ffmpeg-lan/rea/') && fs.existsSync(getAbsolutePath(breakdownPath)) ? breakdownPath : '',
      summary: String((result as any)?.summary || '').slice(0, 8000),
      shot_count: Number((result as any)?.shot_count) || 0,
      groups: rawGroups.slice(0, 40).map((item: any, index: number) => ({
        index,
        start_sec: Number(item?.start_sec) || 0,
        end_sec: Number(item?.end_sec) || 0,
        duration_sec: Number(item?.duration_sec) || 0,
        shots: Array.isArray(item?.shots) ? item.shots.map(Number).filter((n: number) => Number.isFinite(n)).slice(0, 80) : [],
        prompt: String(item?.prompt || '').slice(0, 4000),
      })),
      prompts: (Array.isArray((result as any)?.prompts) ? (result as any).prompts : []).slice(0, 40).map((item: any) => ({
        id: String(item?.id || ''),
        prompt: String(item?.prompt || '').slice(0, 4000),
        shots: Array.isArray(item?.shots) ? item.shots.map(Number).filter((n: number) => Number.isFinite(n)).slice(0, 80) : [],
      })),
      assets: clipReaAssets((result as any)?.assets),
    }
  } else {
    throw new Error('这个任务不收文本结果')
  }
  const encoded = JSON.stringify(body)
  if (encoded.length > 500_000) throw new Error('结果过大')
  db.update(schema.videoMerges)
    .set({
      status: 'completed',
      mergedUrl: encoded,
      taskId: `ffmpeg-lan:done:${id}`,
      errorMsg: null,
      completedAt: now(),
    })
    .where(eq(schema.videoMerges.id, id))
    .run()
  logTaskSuccess('MergeTask', 'ffmpeg-lan-result', { id, op: spec.op })
  return { id, ok: true }
}

export function failFfmpegLanJob(id: number, errorMsg: string) {
  const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
  if (!row || row.provider !== FFMPEG_LAN_PROVIDER) throw new Error('任务不存在')
  if (row.status === 'completed') throw new Error('任务已结束')
  db.update(schema.videoMerges)
    .set({
      status: 'failed',
      errorMsg: errorMsg || '成片处理失败',
      taskId: `ffmpeg-lan:failed:${id}`,
      completedAt: now(),
    })
    .where(eq(schema.videoMerges.id, id))
    .run()
  logTaskError('MergeTask', 'ffmpeg-lan-fail', { id, error: errorMsg })
}

export async function waitFfmpegLanJob(id: number, timeoutMs = 2 * 60 * 60 * 1000): Promise<string> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const [row] = db.select().from(schema.videoMerges).where(eq(schema.videoMerges.id, id)).all()
    if (!row) throw new Error('任务不存在')
    if (row.status === 'completed' && row.mergedUrl) return row.mergedUrl
    if (row.status === 'failed') throw new Error('成片处理失败')
    await new Promise((resolve) => setTimeout(resolve, 3000))
  }
  throw new Error('成片处理超时')
}
