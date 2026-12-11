/**
 * 通道11 · BlobDraw 视频
 * 文档: https://www.iblob.cc/#/api-docs
 * POST /generations  → 202 + data.id
 * GET  /generation-tasks/{id}
 * POST /generation-tasks/{id}/cancel
 */
import { randomUUID } from 'crypto'
import type {
  VideoProviderAdapter,
  ProviderRequest,
  AIConfig,
  VideoGenerationRecord,
  VideoGenResponse,
  VideoPollResponse,
} from './types'
import { joinProviderUrl } from './url'
import {
  BLOBDRAW_DEFAULT_BASE_URL,
  BLOBDRAW_GENERATIONS_PATH,
  BLOBDRAW_TASKS_PATH,
  blobdrawUpstreamModelId,
  noteBlobdrawLiveModelId,
  matchStoredBlobdrawModel,
  BLOBDRAW_MODELS_PATH,
  normalizeBlobdrawAspectRatio,
  normalizeBlobdrawDuration,
  normalizeBlobdrawResolution,
  normalizeBlobdrawVideoModel,
} from '../../constants/blobdraw.js'
import { takeBlobdrawPreparedAssets } from '../blobdraw-assets.js'

function resolveBaseUrl(config: AIConfig) {
  return String(config.baseUrl || BLOBDRAW_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
}

function authHeaders(config: AIConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-API-Key': String(config.apiKey || ''),
  }
}

function extractOutputUrl(data: any): string {
  if (!data || typeof data !== 'object') return ''
  const output = data.output ?? data.result ?? data
  const candidates = [
    output?.video_url,
    output?.videoUrl,
    output?.url,
    Array.isArray(output?.videos) ? output.videos[0] : null,
    Array.isArray(output?.files) ? (output.files[0]?.url || output.files[0]) : null,
    Array.isArray(output) ? (output[0]?.url || output[0]?.video_url || output[0]) : null,
    data?.video_url,
    data?.videoUrl,
    data?.url,
  ]
  for (const item of candidates) {
    const url = String(item || '').trim()
    if (url.startsWith('http://') || url.startsWith('https://')) return url
  }
  return ''
}

/** 提交前拉一次上游型号表，把即将上新的 name 解析成 model_id */
export async function refreshBlobdrawLiveModelIds(apiKey: string) {
  const key = String(apiKey || '').trim()
  if (!key) return
  const url = joinProviderUrl(BLOBDRAW_DEFAULT_BASE_URL, '', BLOBDRAW_MODELS_PATH)
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'X-API-Key': key },
  })
  if (!res.ok) return
  const json = await res.json().catch(() => null)
  const items = json?.data?.items || json?.data || []
  if (!Array.isArray(items)) return
  for (const item of items) {
    const status = item?.status
    if (status != null && Number(status) === 0) continue
    const name = String(item?.name || item?.model || '').trim()
    const displayName = String(item?.display_name || item?.displayName || '').trim()
    const id = Number(item?.id)
    if (!name || !Number.isFinite(id) || id <= 0) continue
    noteBlobdrawLiveModelId(name, id)
    const matched = matchStoredBlobdrawModel(name) || matchStoredBlobdrawModel(displayName)
    if (matched && matched.toLowerCase() !== name.toLowerCase()) {
      noteBlobdrawLiveModelId(matched, id, false)
    }
    if (displayName && displayName.toLowerCase() !== name.toLowerCase()) {
      noteBlobdrawLiveModelId(displayName, id, false)
    }
  }
}

export class BlobdrawVideoAdapter implements VideoProviderAdapter {
  provider = 'blobdraw'

  buildGenerateRequest(config: AIConfig, record: VideoGenerationRecord): ProviderRequest {
    const model = normalizeBlobdrawVideoModel(record.model)
    const prepared = takeBlobdrawPreparedAssets(record.id) || {
      image_asset_ids: [],
      video_asset_ids: [],
      audio_asset_ids: [],
      mode: '文生视频',
    }
    const body: Record<string, unknown> = {
      type: 'video',
      model_id: blobdrawUpstreamModelId(model),
      prompt: String(record.prompt || '').slice(0, 10000),
      idempotency_key: `blobdraw-${record.id || 0}-${randomUUID()}`,
      mode: prepared.mode,
      resolution: normalizeBlobdrawResolution(record.resolution, model),
      aspect_ratio: normalizeBlobdrawAspectRatio(record.aspectRatio, model),
      duration: normalizeBlobdrawDuration(record.duration, model),
    }
    if (prepared.image_asset_ids.length) body.image_asset_ids = prepared.image_asset_ids
    if (prepared.video_asset_ids.length) body.video_asset_ids = prepared.video_asset_ids
    if (prepared.audio_asset_ids.length) body.audio_asset_ids = prepared.audio_asset_ids

    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', BLOBDRAW_GENERATIONS_PATH),
      method: 'POST',
      headers: authHeaders(config),
      body,
    }
  }

  parseGenerateResponse(result: any): VideoGenResponse {
    const code = result?.code
    if (code != null && Number(code) !== 0) {
      throw new Error(String(result?.message || result?.error || '创建视频任务失败'))
    }
    const data = result?.data ?? result
    const taskId = data?.id ?? data?.task_id ?? data?.taskId
    if (taskId == null || String(taskId).trim() === '') {
      throw new Error('视频任务未返回编号')
    }
    return { isAsync: true, taskId: String(taskId) }
  }

  buildPollRequest(config: AIConfig, taskId: string): ProviderRequest {
    const id = encodeURIComponent(String(taskId).trim())
    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', `${BLOBDRAW_TASKS_PATH}/${id}`),
      method: 'GET',
      headers: authHeaders(config),
      body: undefined,
    }
  }

  buildCancelRequest(config: AIConfig, taskId: string): ProviderRequest {
    const id = encodeURIComponent(String(taskId).trim())
    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', `${BLOBDRAW_TASKS_PATH}/${id}/cancel`),
      method: 'POST',
      headers: authHeaders(config),
      body: {},
    }
  }

  parsePollResponse(result: any): VideoPollResponse {
    if (result == null || typeof result !== 'object') {
      return { status: 'pending' }
    }
    const code = result?.code
    if (code != null && Number(code) !== 0) {
      const message = String(result?.message || result?.error || '')
      if (/not found|不存在|404/i.test(message)) return { status: 'pending' }
      return { status: 'failed', error: message || '查询任务失败' }
    }
    const data = result?.data ?? result
    const status = String(data?.status || '').trim().toLowerCase()
    const videoUrl = extractOutputUrl(data)
    const error = [
      data?.error_message,
      data?.errorMessage,
      data?.error,
      data?.message,
      result?.error_message,
      result?.error,
    ]
      .map((item) => String(item || '').trim())
      .find((text) => text && !/^(ok|success|succeeded)$/i.test(text)) || ''

    if (status === 'succeeded' || status === 'success' || status === 'completed' || status === 'done') {
      return { status: 'completed', videoUrl: videoUrl || undefined }
    }
    if (status === 'failed' || status === 'failure' || status === 'error') {
      return { status: 'failed', error: error || '视频生成失败' }
    }
    if (status === 'cancelled' || status === 'canceled') {
      return { status: 'cancelled', error: error || '任务已取消' }
    }
    if (status === 'running' || status === 'processing' || status === 'in_progress' || status === 'generating') {
      return { status: 'processing' }
    }
    if (status === 'queued' || status === 'waiting' || status === 'created' || status === 'submitted') {
      return { status: 'pending' }
    }
    if (videoUrl) return { status: 'completed', videoUrl }
    return { status: 'pending' }
  }

  extractVideoUrl(result: any): string | null {
    const data = result?.data ?? result
    return extractOutputUrl(data) || null
  }
}
