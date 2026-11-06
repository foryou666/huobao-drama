/**
 * 火山官方字幕擦除精细版客户端（AI MediaKit）
 * POST https://amk.cn-beijing.volces.com/api/v1/tools/erase-video-subtitle-pro
 * GET  https://amk.cn-beijing.volces.com/api/v1/tasks/{task_id}
 *
 * 鉴权：MEDIAKIT_API_KEY（控制台 AI MediaKit → API Key）
 * 方舟 ark- Key / RunningHub Key 均不可用。
 */
import { db, schema } from '../db/index.js'
import {
  VOLC_LAS_API_BASE,
  VOLC_LAS_OPERATOR_ID,
  VOLC_LAS_OPERATOR_VERSION,
  VOLC_LAS_POLL_PATH,
  VOLC_LAS_SUBMIT_PATH,
  VOLC_MEDIAKIT_API_BASE,
  VOLC_MEDIAKIT_ERASE_PRO_PATH,
  VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PATH,
  VOLC_MEDIAKIT_QUERY_TASK_PATH,
} from '../constants/volc-subtitle-erase.js'
import { isPlaceholderApiKey } from '../utils/official-volcengine-video.js'
import type { SubtitleEraseEncodeMode } from '../constants/runninghub-subtitle-erase.js'

export type VolcOfficialEraseMode = 'Subtitle' | 'Text'

export interface VolcOfficialEraseConfig {
  apiKey: string
  apiBase: string
  backend: 'mediakit' | 'las'
  source: 'env' | 'database'
}

export interface VolcOfficialTaskStatus {
  taskId: string
  status: string
  videoUrl?: string | null
  errorMessage?: string | null
  raw?: unknown
}

function trimKey(raw?: string | null) {
  return String(raw || '').trim()
}

function readEnvKey(): { apiKey: string; backend: 'mediakit' | 'las' } | null {
  const mediakit = trimKey(
    process.env.MEDIAKIT_API_KEY
    || process.env.VOLC_MEDIAKIT_API_KEY
    || process.env.VOLC_SUBTITLE_ERASE_API_KEY
    || process.env['hanqiaoyuanai-mediakit']
    || process.env.HANQIAOYUANAI_MEDIAKIT
  )
  if (!mediakit || isPlaceholderApiKey(mediakit)) {
    // 兼容 deploy/.env 里任意 *mediakit* 命名（如 hanqiaoyuanai-mediakit）
    for (const [name, value] of Object.entries(process.env)) {
      if (!/mediakit/i.test(name)) continue
      const key = trimKey(value)
      if (key && !isPlaceholderApiKey(key)) {
        return { apiKey: key, backend: 'mediakit' }
      }
    }
  } else {
    return { apiKey: mediakit, backend: 'mediakit' }
  }
  const las = trimKey(process.env.LAS_API_KEY || process.env.VOLC_LAS_API_KEY)
  if (las && !isPlaceholderApiKey(las)) {
    return { apiKey: las, backend: 'las' }
  }
  return null
}

function readDbKey(): { apiKey: string; backend: 'mediakit' | 'las' } | null {
  const rows = db.select().from(schema.aiServiceConfigs).all()
  const preferred = rows
    .filter(r => {
      const provider = String(r.provider || '').toLowerCase()
      const name = String(r.name || '').toLowerCase()
      return (
        provider.includes('mediakit')
        || provider.includes('las_subtitle')
        || provider.includes('volc_subtitle')
        || name.includes('mediakit')
        || name.includes('字幕擦除')
        || name.includes('去字幕精细')
      )
    })
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || (b.id || 0) - (a.id || 0))

  for (const row of preferred) {
    const key = trimKey(row.apiKey)
    if (!key || isPlaceholderApiKey(key)) continue
    const provider = String(row.provider || '').toLowerCase()
    const backend = provider.includes('las') ? 'las' : 'mediakit'
    return { apiKey: key, backend }
  }
  return null
}

export function resolveVolcOfficialSubtitleEraseConfig(): VolcOfficialEraseConfig {
  const env = readEnvKey()
  if (env) {
    return {
      apiKey: env.apiKey,
      backend: env.backend,
      apiBase: env.backend === 'las'
        ? (trimKey(process.env.VOLC_LAS_API_BASE) || VOLC_LAS_API_BASE)
        : (trimKey(process.env.MEDIAKIT_ENDPOINT || process.env.VOLC_MEDIAKIT_API_BASE) || VOLC_MEDIAKIT_API_BASE),
      source: 'env',
    }
  }
  const dbCfg = readDbKey()
  if (dbCfg) {
    return {
      apiKey: dbCfg.apiKey,
      backend: dbCfg.backend,
      apiBase: dbCfg.backend === 'las' ? VOLC_LAS_API_BASE : VOLC_MEDIAKIT_API_BASE,
      source: 'database',
    }
  }
  throw new Error(
    '火山精细版未配置：请在 backend/.env 设置 MEDIAKIT_API_KEY（AI MediaKit API Key，'
    + '控制台 https://console.volcengine.com/imp/ai-mediakit/settings），'
    + '方舟 ark- Key 不能用于本接口',
  )
}

export function hasVolcOfficialSubtitleEraseConfig(): boolean {
  try {
    resolveVolcOfficialSubtitleEraseConfig()
    return true
  } catch {
    return false
  }
}

function joinUrl(base: string, path: string) {
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

async function readJsonSafe(resp: Response): Promise<any> {
  const text = await resp.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text }
  }
}

function extractError(payload: any, status: number): string {
  if (!payload) return `HTTP ${status}`
  const nested = payload.error
  if (nested && typeof nested === 'object') {
    const msg = String(nested.message || nested.error || nested.msg || '').trim()
    if (msg) return msg
  }
  const msg = String(
    payload.error_msg
    || payload.errorMessage
    || payload.message
    || payload.msg
    || (typeof payload.error === 'string' ? payload.error : '')
    || '',
  ).trim()
  if (msg) return msg
  const meta = payload.metadata
  if (meta && typeof meta === 'object') {
    const m = String(meta.error_msg || meta.errorMessage || '').trim()
    if (m) return m
  }
  return `HTTP ${status}`
}

function findVideoUrl(value: unknown, depth = 0): string | null {
  if (depth > 6 || value == null) return null
  if (typeof value === 'string') {
    const s = value.trim()
    if (/^https?:\/\//i.test(s) && /\.(mp4|mov|webm|m4v)(\?|$)/i.test(s)) return s
    if (/^https?:\/\//i.test(s) && /video|mp4|tos-cn|volces|vod/i.test(s)) return s
    return null
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findVideoUrl(item, depth + 1)
      if (found) return found
    }
    return null
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>
    for (const key of ['video_url', 'videoUrl', 'output_video_url', 'outputUrl', 'url', 'download_url']) {
      const found = findVideoUrl(obj[key], depth + 1)
      if (found) return found
    }
    for (const nested of Object.values(obj)) {
      const found = findVideoUrl(nested, depth + 1)
      if (found) return found
    }
  }
  return null
}

export function toVolcOfficialMode(eraseType: 'subtitle' | 'text'): VolcOfficialEraseMode {
  return eraseType === 'text' ? 'Text' : 'Subtitle'
}

export function toVolcOfficialEncodeMode(mode: SubtitleEraseEncodeMode): 'Quality' | 'Size' {
  return mode === 'size' ? 'Size' : 'Quality'
}

export class VolcOfficialSubtitleEraseClient {
  constructor(
    private readonly apiKey: string,
    private readonly apiBase: string,
    private readonly backend: 'mediakit' | 'las' = 'mediakit',
  ) {}

  static fromConfig(cfg = resolveVolcOfficialSubtitleEraseConfig()) {
    return new VolcOfficialSubtitleEraseClient(cfg.apiKey, cfg.apiBase, cfg.backend)
  }

  private authHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }
  }

  async submit(opts: {
    videoUrl: string
    mode?: VolcOfficialEraseMode
    encodeMode?: 'Quality' | 'Size'
    clientToken?: string
  }): Promise<{ taskId: string }> {
    const videoUrl = String(opts.videoUrl || '').trim()
    if (!videoUrl) throw new Error('video_url 不能为空')

    if (this.backend === 'las') {
      return this.submitLas(opts)
    }
    return this.submitMediaKit(opts)
  }

  private async submitMediaKit(opts: {
    videoUrl: string
    mode?: VolcOfficialEraseMode
    encodeMode?: 'Quality' | 'Size'
    clientToken?: string
  }): Promise<{ taskId: string }> {
    const body: Record<string, unknown> = {
      video_url: opts.videoUrl,
      mode: opts.mode || 'Subtitle',
      output_encode_mode: opts.encodeMode || 'Quality',
    }
    if (opts.clientToken) body.client_token = String(opts.clientToken).slice(0, 64)

    const url = joinUrl(this.apiBase, VOLC_MEDIAKIT_ERASE_PRO_PATH)
    const resp = await fetch(url, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
    const payload = await readJsonSafe(resp)
    if (!resp.ok || payload?.success === false) {
      throw new Error(extractError(payload, resp.status) || '提交火山精细版去字幕失败')
    }
    const taskId = String(payload?.task_id || payload?.taskId || '').trim()
    if (!taskId) throw new Error(extractError(payload, resp.status) || '提交成功但未返回 task_id')
    return { taskId }
  }

  /**
   * 画质增强（大模型版 / 生成式）
   * POST /api/v1/tools/enhance-video-generative
   */
  async submitEnhanceGenerative(opts: {
    videoUrl: string
    resolution?: '720p' | '1080p' | '2k'
    bitrateLevel?: 'low' | 'medium' | 'high'
    fps?: number | null
    clientToken?: string
  }): Promise<{ taskId: string }> {
    if (this.backend === 'las') {
      throw new Error('画质增强大模型版仅支持 AI MediaKit API Key，不支持 LAS')
    }
    const videoUrl = String(opts.videoUrl || '').trim()
    if (!videoUrl) throw new Error('video_url 不能为空')
    const body: Record<string, unknown> = {
      video_url: videoUrl,
      resolution: opts.resolution || '1080p',
      bitrate_level: opts.bitrateLevel || 'medium',
    }
    const fps = Number(opts.fps)
    if (Number.isFinite(fps) && fps >= 15 && fps <= 120) body.fps = fps
    if (opts.clientToken) body.client_token = String(opts.clientToken).slice(0, 64)

    const url = joinUrl(this.apiBase, VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PATH)
    const resp = await fetch(url, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
    const payload = await readJsonSafe(resp)
    if (!resp.ok || payload?.success === false) {
      throw new Error(extractError(payload, resp.status) || '提交火山画质增强（大模型版）失败')
    }
    const taskId = String(payload?.task_id || payload?.taskId || '').trim()
    if (!taskId) throw new Error(extractError(payload, resp.status) || '提交成功但未返回 task_id')
    return { taskId }
  }

  private async submitLas(opts: {
    videoUrl: string
    mode?: VolcOfficialEraseMode
    encodeMode?: 'Quality' | 'Size'
    clientToken?: string
  }): Promise<{ taskId: string }> {
    const data: Record<string, unknown> = {
      video_url: opts.videoUrl,
      mode: opts.mode || 'Subtitle',
      output_encode_mode: opts.encodeMode || 'Quality',
    }
    if (opts.clientToken) data.client_token = String(opts.clientToken).slice(0, 64)
    const body = {
      operator_id: VOLC_LAS_OPERATOR_ID,
      operator_version: VOLC_LAS_OPERATOR_VERSION,
      data,
    }
    const url = joinUrl(this.apiBase, VOLC_LAS_SUBMIT_PATH)
    const resp = await fetch(url, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
    const payload = await readJsonSafe(resp)
    const taskId = String(
      payload?.task_id
      || payload?.taskId
      || payload?.data?.task_id
      || payload?.metadata?.task_id
      || '',
    ).trim()
    const failed = !resp.ok
      || String(payload?.metadata?.task_status || '').toUpperCase() === 'FAILED'
      || !taskId
    if (failed) {
      throw new Error(extractError(payload, resp.status) || '提交火山 LAS 去字幕失败')
    }
    return { taskId }
  }

  async query(taskId: string): Promise<VolcOfficialTaskStatus> {
    const id = String(taskId || '').trim()
    if (!id) throw new Error('task_id 不能为空')
    if (this.backend === 'las') return this.queryLas(id)
    return this.queryMediaKit(id)
  }

  private async queryMediaKit(taskId: string): Promise<VolcOfficialTaskStatus> {
    const url = joinUrl(this.apiBase, `${VOLC_MEDIAKIT_QUERY_TASK_PATH}/${encodeURIComponent(taskId)}`)
    const resp = await fetch(url, {
      method: 'GET',
      headers: this.authHeaders(),
      signal: AbortSignal.timeout(30_000),
    })
    const payload = await readJsonSafe(resp)
    if (!resp.ok) {
      throw new Error(extractError(payload, resp.status) || '查询任务失败')
    }
    const status = String(payload?.status || '').trim() || 'running'
    const videoUrl = findVideoUrl(payload?.result) || findVideoUrl(payload)
    const errorMessage = status.toLowerCase() === 'failed' || status.toLowerCase() === 'canceled'
      ? extractError(payload, resp.status)
      : null
    return {
      taskId: String(payload?.task_id || taskId),
      status,
      videoUrl,
      errorMessage,
      raw: payload,
    }
  }

  private async queryLas(taskId: string): Promise<VolcOfficialTaskStatus> {
    const url = joinUrl(this.apiBase, VOLC_LAS_POLL_PATH)
    const resp = await fetch(url, {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({
        operator_id: VOLC_LAS_OPERATOR_ID,
        operator_version: VOLC_LAS_OPERATOR_VERSION,
        task_id: taskId,
      }),
      signal: AbortSignal.timeout(30_000),
    })
    const payload = await readJsonSafe(resp)
    if (!resp.ok) {
      throw new Error(extractError(payload, resp.status) || '查询 LAS 任务失败')
    }
    const metaStatus = String(payload?.metadata?.task_status || payload?.status || '').trim()
    const status = /success|succeeded|completed/i.test(metaStatus)
      ? 'completed'
      : /fail|error|cancel/i.test(metaStatus)
        ? 'failed'
        : (metaStatus || 'running')
    return {
      taskId,
      status,
      videoUrl: findVideoUrl(payload?.data) || findVideoUrl(payload?.result) || findVideoUrl(payload),
      errorMessage: status === 'failed' ? extractError(payload, resp.status) : null,
      raw: payload,
    }
  }
}
