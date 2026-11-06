/**
 * APIMart Flow Music（音乐通道一）
 * - 提交: POST /v1/music/generations  model=flowmusic
 * - 轮询: GET /v1/music/tasks/:task_id
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { downloadFile } from '../utils/storage.js'
import { getAudioDurationSeconds } from '../utils/audio-duration.js'
import { tryRefundCharge } from '../utils/credit-charge.js'
import { logTaskProgress, logTaskWarn } from '../utils/task-logger.js'
import { joinProviderUrl } from './adapters/url.js'
import {
  isRetryableApimartFetchError,
  isRetryableApimartHttpStatus,
  listApimartApiBases,
  APIMART_DEFAULT_BASE_URL,
} from '../constants/apimart.js'
import {
  APIMART_FLOWMUSIC_DEFAULT_LENGTH_SEC,
  APIMART_FLOWMUSIC_MODEL,
  APIMART_FLOWMUSIC_PROVIDER,
  clampApimartFlowMusicLength,
  isChannelOneMusicProvider,
  normalizeApimartFlowMusicVersion,
  type ApimartFlowMusicVersion,
} from '../constants/apimart-flowmusic.js'
import {
  isApimartSunoConfigured,
  resolveApimartSunoConfig,
} from './apimart-suno.js'
import type { AIConfig } from './ai.js'

export interface FlowMusicGenerateInput {
  prompt: string
  custom?: boolean
  instrumental?: boolean
  version?: string | null
  title?: string | null
  style?: string | null
  lengthSec?: number | null
}

export interface FlowMusicClip {
  title?: string
  duration?: number
  lyrics?: string
  audio_url?: string
  image_url?: string
  audio_path?: string
  cover_path?: string
  wav_url?: string
}

function nowIso() {
  return new Date().toISOString()
}

export function isApimartFlowMusicConfigured(): boolean {
  return isApimartSunoConfigured()
}

export function assertApimartFlowMusicConfigured() {
  if (!isApimartFlowMusicConfigured()) {
    throw new Error(
      'APIMart 未配置：请在「设置 → AI 服务」添加并启用 APIMart（图片或文本通道均可，Key 通用）',
    )
  }
}

async function apimartFetchJson(
  config: AIConfig,
  build: (baseUrl: string) => { url: string; method: string; body?: unknown },
  logLabel: string,
): Promise<any> {
  const bases = listApimartApiBases(config)
  let lastError = 'APIMart 所有域名均不可达'

  for (let i = 0; i < bases.length; i += 1) {
    const baseUrl = bases[i]
    const req = build(baseUrl)
    try {
      const response = await fetch(req.url, {
        method: req.method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: req.body != null ? JSON.stringify(req.body) : undefined,
        signal: AbortSignal.timeout(120_000),
      })
      const text = await response.text()
      let result: any
      try {
        result = text ? JSON.parse(text) : {}
      } catch {
        result = { raw: text.slice(0, 800) }
      }

      if (!response.ok) {
        const message = result?.error?.message
          || result?.message
          || `API error ${response.status}: ${text.slice(0, 400)}`
        if (i < bases.length - 1 && isRetryableApimartHttpStatus(response.status)) {
          lastError = message
          logTaskWarn('FlowMusic', `${logLabel}-mirror-retry`, {
            baseUrl,
            status: response.status,
            attempt: i + 1,
          })
          continue
        }
        throw new Error(message)
      }

      return result
    } catch (error: any) {
      const message = String(error?.message || error)
      if (i < bases.length - 1 && isRetryableApimartFetchError(error)) {
        lastError = message
        logTaskWarn('FlowMusic', `${logLabel}-mirror-retry`, {
          baseUrl,
          error: message,
          attempt: i + 1,
        })
        continue
      }
      throw error instanceof Error ? error : new Error(message)
    }
  }

  throw new Error(lastError)
}

function buildSubmitBody(input: FlowMusicGenerateInput) {
  const custom = Boolean(input.custom)
  const instrumental = Boolean(input.instrumental)
  const version: ApimartFlowMusicVersion = normalizeApimartFlowMusicVersion(input.version)
  const promptText = String(input.prompt || '').trim()
  const styleText = String(input.style || '').trim()
  const title = String(input.title || '').trim()
  const length = clampApimartFlowMusicLength(input.lengthSec ?? APIMART_FLOWMUSIC_DEFAULT_LENGTH_SEC)

  const body: Record<string, unknown> = {
    model: APIMART_FLOWMUSIC_MODEL,
    length,
  }
  if (version === 'lyria-3.5') {
    body.version = 'lyria-3.5'
  }
  if (title) body.title = title.slice(0, 200)

  if (instrumental) {
    const sound = custom
      ? (styleText || promptText || title)
      : (promptText || styleText || title)
    if (!sound) throw new Error('纯音乐请填写风格/场景描述')
    body.sound_prompt = sound.slice(0, 2000)
  } else if (custom) {
    if (!promptText) throw new Error('自定义模式请填写歌词，或勾选纯音乐')
    body.lyrics = promptText.slice(0, 3500)
    body.sound_prompt = (styleText || title || '流行, 电影感, 适合短剧').slice(0, 2000)
  } else {
    if (!promptText) throw new Error('请输入配乐提示词')
    body.sound_prompt = promptText.slice(0, 2000)
  }

  return body
}

export async function submitFlowMusicGeneration(input: FlowMusicGenerateInput): Promise<{ taskId: string }> {
  const config = resolveApimartSunoConfig()
  const body = buildSubmitBody(input)

  const result = await apimartFetchJson(
    config,
    (baseUrl) => ({
      url: joinProviderUrl(baseUrl || APIMART_DEFAULT_BASE_URL, '/v1', '/music/generations'),
      method: 'POST',
      body,
    }),
    'submit',
  )

  const taskId = result?.data?.[0]?.task_id
    || result?.data?.task_id
    || result?.task_id
  if (!taskId) {
    throw new Error(`Flow Music 未返回 task_id: ${JSON.stringify(result).slice(0, 400)}`)
  }
  return { taskId: String(taskId) }
}

export async function pollFlowMusicTask(taskId: string): Promise<{
  status: string
  progress?: number
  music: FlowMusicClip[]
  error?: string
}> {
  const config = resolveApimartSunoConfig()
  const result = await apimartFetchJson(
    config,
    (baseUrl) => ({
      url: joinProviderUrl(baseUrl || APIMART_DEFAULT_BASE_URL, '/v1', `/music/tasks/${encodeURIComponent(taskId)}`),
      method: 'GET',
    }),
    'poll',
  )

  const payload = result?.data || result
  const status = String(payload?.status || result?.status || '').toLowerCase()
  const progress = Number(payload?.progress ?? result?.progress)
  const musicRaw = payload?.result?.music
    || payload?.data?.result?.music
    || result?.result?.music
    || []
  const music: FlowMusicClip[] = Array.isArray(musicRaw)
    ? musicRaw.map((item: any) => {
      const durationRaw = item?.duration_seconds ?? item?.duration
      const duration = Number(durationRaw)
      return {
        title: item?.title ? String(item.title) : undefined,
        duration: Number.isFinite(duration) ? duration : undefined,
        lyrics: item?.lyrics != null ? String(item.lyrics) : undefined,
        audio_url: item?.audio_url
          ? String(item.audio_url)
          : (item?.wav_url ? String(item.wav_url) : undefined),
        wav_url: item?.wav_url ? String(item.wav_url) : undefined,
        image_url: item?.image_url ? String(item.image_url) : undefined,
      }
    })
    : []

  const error = payload?.error?.message || result?.error?.message || undefined
  return {
    status,
    progress: Number.isFinite(progress) ? progress : undefined,
    music,
    error: error ? String(error) : undefined,
  }
}

async function sleep(ms: number) {
  await new Promise(resolve => setTimeout(resolve, ms))
}

export async function waitForFlowMusicTask(
  taskId: string,
  opts: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<FlowMusicClip[]> {
  const intervalMs = opts.intervalMs ?? 4000
  const timeoutMs = opts.timeoutMs ?? 8 * 60_000
  const started = Date.now()

  while (Date.now() - started < timeoutMs) {
    const poll = await pollFlowMusicTask(taskId)
    if (poll.status === 'completed' || poll.status === 'success') {
      if (!poll.music.length) throw new Error('Flow Music 完成但未返回音轨')
      return poll.music
    }
    if (poll.status === 'failed' || poll.status === 'error') {
      throw new Error(poll.error || 'Flow Music 生成失败')
    }
    await sleep(intervalMs)
  }
  throw new Error('Flow Music 生成超时，请稍后在历史中刷新查看')
}

async function downloadClips(clips: FlowMusicClip[]): Promise<FlowMusicClip[]> {
  const out: FlowMusicClip[] = []
  for (const clip of clips) {
    const next: FlowMusicClip = { ...clip }
    const url = clip.audio_url || clip.wav_url
    if (url) {
      try {
        next.audio_path = await downloadFile(url, 'music')
        next.duration = await getAudioDurationSeconds(next.audio_path) || clip.duration
      } catch (err: any) {
        logTaskWarn('FlowMusic', 'download-audio-failed', { error: err?.message || String(err) })
      }
    }
    if (clip.image_url) {
      try {
        next.cover_path = await downloadFile(clip.image_url, 'music/covers')
      } catch {
        /* cover optional */
      }
    }
    out.push(next)
  }
  return out
}

function updateRow(id: number, patch: Partial<typeof schema.musicGenerations.$inferInsert>) {
  db.update(schema.musicGenerations)
    .set({ ...patch, updatedAt: nowIso() })
    .where(eq(schema.musicGenerations.id, id))
    .run()
}

export async function processMusicGeneration(id: number) {
  const [row] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  if (!row) return
  if (row.status === 'completed' || row.status === 'failed') return

  updateRow(id, { status: 'processing', provider: APIMART_FLOWMUSIC_PROVIDER })
  logTaskProgress('FlowMusic', 'processing', { id })

  try {
    let taskId = row.remoteTaskId
    if (!taskId) {
      const submitted = await submitFlowMusicGeneration({
        prompt: row.prompt,
        custom: Boolean(row.customMode),
        instrumental: Boolean(row.instrumental),
        version: row.version,
        title: row.title,
        style: row.style,
      })
      taskId = submitted.taskId
      updateRow(id, {
        remoteTaskId: taskId,
        provider: APIMART_FLOWMUSIC_PROVIDER,
        version: normalizeApimartFlowMusicVersion(row.version),
      })
    }

    const clips = await waitForFlowMusicTask(taskId)
    const downloaded = await downloadClips(clips)
    const primary = downloaded.find(c => c.audio_path) || downloaded[0]
    if (!primary?.audio_path) {
      throw new Error('音轨下载失败，请重试')
    }

    updateRow(id, {
      status: 'completed',
      audioPath: primary.audio_path,
      coverPath: primary.cover_path || null,
      durationSec: primary.duration ?? null,
      clipsJson: JSON.stringify(downloaded),
      provider: APIMART_FLOWMUSIC_PROVIDER,
      errorMsg: null,
    })
    logTaskProgress('FlowMusic', 'completed', { id, clips: downloaded.length })
  } catch (err: any) {
    const message = String(err?.message || err || '生成失败')
    updateRow(id, { status: 'failed', errorMsg: message })
    if (row.creditTxId) {
      tryRefundCharge(row.creditTxId, {
        summary: 'Flow Music 配乐失败退款',
        resourceType: 'music_generation',
        resourceId: id,
        metadata: { reason: message },
      })
    }
    logTaskWarn('FlowMusic', 'failed', { id, error: message })
  }
}

export function resumePendingMusicGenerations() {
  const rows = db.select().from(schema.musicGenerations)
    .all()
    .filter(r => (r.status === 'pending' || r.status === 'processing')
      && isChannelOneMusicProvider(r.provider))
    .slice(0, 20)

  for (const row of rows) {
    void processMusicGeneration(row.id)
  }
  if (rows.length) {
    logTaskProgress('FlowMusic', 'resume-pending', { count: rows.length })
  }
}
