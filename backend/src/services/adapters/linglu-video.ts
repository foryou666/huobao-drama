/**
 * 特价通道 · 灵鹿视频
 * Seedance 按条：POST /v1/videos · GET /v1/videos/{id}
 * Magi-2：POST /v1/media/tasks · GET /v1/media/tasks/{id}
 * Header: Authorization: Bearer <key>
 */
import type {
  VideoProviderAdapter,
  ProviderRequest,
  AIConfig,
  VideoGenerationRecord,
  VideoGenResponse,
  VideoPollResponse,
} from './types'
import { joinProviderUrl } from './url'
import { parseVideoContentRefs } from '../../utils/seedance-content.js'
import { publicMediaUrl } from '../partners.js'
import {
  LINGLU_DEFAULT_BASE_URL,
  LINGLU_DISCOUNT_PRESET,
  LINGLU_PROVIDER,
  lingluModelSpec,
  normalizeLingluAspect,
  normalizeLingluDuration,
  normalizeLingluResolution,
  normalizeLingluVideoModel,
} from '../../constants/linglu.js'
import { sanitizeUserFacingProviderError } from '../../utils/provider-error-sanitize.js'

function resolveBaseUrl(config: AIConfig) {
  return String(config.baseUrl || LINGLU_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
}

function authHeaders(config: AIConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${String(config.apiKey || '').trim()}`,
  }
}

function pushUrl(list: string[], value?: string | null) {
  const next = publicMediaUrl(value)
  if (!next || list.includes(next)) return
  list.push(next)
}

function collectRefs(record: VideoGenerationRecord) {
  const images: string[] = []
  const videos: string[] = []
  const audios: string[] = []
  if (record.referenceMode === 'single') pushUrl(images, record.imageUrl)
  if (record.referenceMode === 'first_last') {
    pushUrl(images, record.firstFrameUrl)
    pushUrl(images, record.lastFrameUrl)
  }
  if (record.referenceImageUrls) {
    try {
      const parsed = JSON.parse(record.referenceImageUrls)
      if (Array.isArray(parsed)) parsed.forEach(item => pushUrl(images, String(item || '')))
    } catch { /* ignore */ }
  }
  for (const ref of parseVideoContentRefs(record.referencePayload)) {
    if (ref.type === 'image') pushUrl(images, ref.url)
    else if (ref.type === 'video') pushUrl(videos, ref.url)
    else if (ref.type === 'audio') pushUrl(audios, ref.url)
  }
  return { images, videos, audios }
}

function readErrorMessage(result: any): string {
  const message = String(
    result?.error?.message
    || result?.message
    || result?.error
    || '',
  ).trim()
  const code = String(result?.error?.code || result?.code || '').trim()
  if (code === 'insufficient_balance' || /insufficient balance/i.test(message)) {
    return sanitizeUserFacingProviderError('insufficient_balance')
  }
  if (code === 'config_release_unconfigured') {
    return '活动通道上游模型未开通或已下线，请更换模型或联系管理员'
  }
  return sanitizeUserFacingProviderError(message || '灵鹿视频请求失败')
}

function buildMediaTaskInputs(refs: { images: string[]; videos: string[]; audios: string[] }) {
  const inputs: Array<{ kind: string; role: string; url: string }> = []
  for (const url of refs.images) inputs.push({ kind: 'image', role: 'reference', url })
  for (const url of refs.videos) inputs.push({ kind: 'video', role: 'reference', url })
  for (const url of refs.audios) inputs.push({ kind: 'audio', role: 'reference', url })
  return inputs
}

function extractMediaTaskUrl(result: any): string {
  const results = result?.results || result?.data?.results || result?.output?.results
  if (Array.isArray(results)) {
    for (const item of results) {
      const url = String(item?.url || item?.video_url || item?.videoUrl || item?.content?.url || '').trim()
      if (url) return url
    }
  }
  return String(
    result?.url
    || result?.video_url
    || result?.videoUrl
    || result?.output?.url
    || result?.metadata?.url
    || result?.data?.url
    || '',
  ).trim()
}

export class LingluVideoAdapter implements VideoProviderAdapter {
  provider = LINGLU_PROVIDER

  buildGenerateRequest(config: AIConfig, record: VideoGenerationRecord): ProviderRequest {
    const model = normalizeLingluVideoModel(record.model)
    const spec = lingluModelSpec(model)
    const refs = collectRefs(record)
    const seconds = normalizeLingluDuration(model, record.duration)
    const aspect = normalizeLingluAspect(model, record.aspectRatio)
    const resolution = normalizeLingluResolution(model, record.resolution)

    if (spec.api === 'media_tasks') {
      const body: Record<string, unknown> = {
        kind: 'video',
        operation: 'generate',
        model,
        preset: LINGLU_DISCOUNT_PRESET,
        prompt: String(record.prompt || '').trim(),
        seconds,
        aspect_ratio: aspect,
        resolution,
        // magi-2-per-video 文档要求 size；与 resolution 同传兼容
        size: resolution,
      }
      const inputs = buildMediaTaskInputs(refs)
      if (inputs.length) {
        body.inputs = inputs
        // 兼容部分网关仍认 urls 字段
        if (refs.images.length) body.image_urls = refs.images
        if (refs.videos.length) body.video_urls = refs.videos
        if (refs.audios.length) body.audio_urls = refs.audios
      }
      return {
        url: joinProviderUrl(resolveBaseUrl(config), '', '/v1/media/tasks'),
        method: 'POST',
        headers: authHeaders(config),
        body,
      }
    }

    const body: Record<string, unknown> = {
      model,
      // 活动按条 SKU 仅 discount 已发布；只放 query 仍会 409
      preset: LINGLU_DISCOUNT_PRESET,
      prompt: String(record.prompt || '').trim(),
      seconds,
      aspect_ratio: aspect,
      resolution,
    }
    if (refs.images.length) body.image_urls = refs.images
    if (refs.videos.length) body.video_urls = refs.videos
    if (refs.audios.length) body.audio_urls = refs.audios
    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', '/v1/videos'),
      method: 'POST',
      headers: authHeaders(config),
      body,
    }
  }

  parseGenerateResponse(result: any): VideoGenResponse {
    if (result?.error) throw new Error(readErrorMessage(result))
    const taskId = result?.id ?? result?.task_id ?? result?.taskId ?? result?.data?.id
    if (taskId == null || String(taskId).trim() === '') {
      throw new Error('视频任务未返回任务号')
    }
    return { isAsync: true, taskId: String(taskId) }
  }

  buildPollRequest(config: AIConfig, taskId: string): ProviderRequest {
    const raw = String(taskId || '').trim()
    if (raw.startsWith('media:')) {
      const real = encodeURIComponent(raw.slice('media:'.length))
      return {
        url: joinProviderUrl(resolveBaseUrl(config), '', `/v1/media/tasks/${real}`),
        method: 'GET',
        headers: authHeaders(config),
        body: undefined,
      }
    }
    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', `/v1/videos/${encodeURIComponent(raw)}`),
      method: 'GET',
      headers: authHeaders(config),
      body: undefined,
    }
  }

  parsePollResponse(result: any): VideoPollResponse {
    if (result?.error) {
      return { status: 'failed', error: readErrorMessage(result) }
    }
    const status = String(result?.status || result?.data?.status || '').trim().toLowerCase()
    const videoUrl = extractMediaTaskUrl(result)
    const error = String(
      result?.error?.message
      || result?.error
      || result?.message
      || result?.data?.error?.message
      || '',
    ).trim()
    if (
      status === 'completed'
      || status === 'succeeded'
      || status === 'success'
      || status === 'done'
    ) {
      return { status: 'completed', videoUrl: videoUrl || undefined }
    }
    if (
      status === 'failed'
      || status === 'failure'
      || status === 'error'
      || status === 'cancelled'
      || status === 'canceled'
    ) {
      return { status: 'failed', error: sanitizeUserFacingProviderError(error || '视频生成失败') }
    }
    if (videoUrl && !status) return { status: 'completed', videoUrl }
    if (status === 'processing' || status === 'running' || status === 'in_progress') {
      return { status: 'processing' }
    }
    return { status: 'pending' }
  }

  extractVideoUrl(result: any): string | null {
    const url = extractMediaTaskUrl(result)
    return url || null
  }
}

/** 包装：Magi media_tasks 任务号加前缀，供 poll 路由 */
export function wrapLingluTaskId(taskId: string, surface: 'videos' | 'media_tasks'): string {
  const id = String(taskId || '').trim()
  if (!id) return id
  if (surface === 'media_tasks' && !id.startsWith('media:')) return `media:${id}`
  return id
}
