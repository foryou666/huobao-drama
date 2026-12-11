/**
 * 通道10 · 星火社区 Seedance 视频
 * 文档: https://operation.spark-hub.cn/api-doc
 * POST /task/create_task
 * GET  /task/query_task/<task_id>
 * Header: X-API-Key: <key>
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
import { buildSparkHubTaskPayload } from '../../utils/spark-hub-content.js'
import {
  SPARK_HUB_CREATE_PATH,
  SPARK_HUB_DEFAULT_BASE_URL,
  SPARK_HUB_QUERY_PATH,
  sparkHubShouldGenerateAudio,
} from '../../constants/spark-hub.js'
import {
  sanitizeUserFacingProviderError,
  UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE,
} from '../../utils/provider-error-sanitize.js'

function resolveBaseUrl(config: AIConfig) {
  return String(config.baseUrl || SPARK_HUB_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
}

function authHeaders(config: AIConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-API-Key': String(config.apiKey || ''),
  }
}

function mapBizError(code: unknown, message: string): Error {
  const c = Number(code)
  if (c === 409) return new Error(UPSTREAM_BALANCE_SHORTAGE_USER_MESSAGE)
  if (c === 405) return new Error('上游模型队列已满，请稍后重试')
  if (c === 406) return new Error('指定模型当前不可用')
  if (c === 412) return new Error('该模型尚未开通 API 调用，请联系管理员')
  if (c === 401 || c === 413) return new Error('通道10 API Key 无效或账号已停用')
  return new Error(sanitizeUserFacingProviderError(message || `上游错误(${code})`))
}

export class SparkHubVideoAdapter implements VideoProviderAdapter {
  provider = 'spark_hub'

  buildGenerateRequest(config: AIConfig, record: VideoGenerationRecord): ProviderRequest {
    const refs = parseVideoContentRefs(record.referencePayload)
    let referenceImageUrls: string[] | null = null
    if (record.referenceImageUrls) {
      try {
        referenceImageUrls = JSON.parse(record.referenceImageUrls)
      } catch {
        referenceImageUrls = null
      }
    }

    const settings = (config.settings || {}) as Record<string, unknown>
    const body = buildSparkHubTaskPayload({
      model: record.model,
      prompt: record.prompt || '',
      seconds: record.duration ?? 5,
      aspectRatio: record.aspectRatio || '9:16',
      resolution: String(settings.resolution || record.resolution || '720p'),
      // 婚礼/一键复刻：关声音，避免参考片版权配乐触发上游拒绝
      generateAudio: sparkHubShouldGenerateAudio(record.style)
        && settings.generate_audio !== false
        && settings.generateAudio !== false,
      referenceMode: record.referenceMode,
      imageUrl: record.imageUrl,
      firstFrameUrl: record.firstFrameUrl,
      lastFrameUrl: record.lastFrameUrl,
      referenceImageUrls,
      contentRefs: refs,
    })

    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', SPARK_HUB_CREATE_PATH),
      method: 'POST',
      headers: authHeaders(config),
      body,
    }
  }

  parseGenerateResponse(result: any): VideoGenResponse {
    const code = result?.code
    if (code != null && Number(code) !== 200) {
      throw mapBizError(code, String(result?.error || result?.message || result?.msg || '创建视频任务失败'))
    }
    const data = result?.data ?? result
    const taskId = data?.task_id ?? data?.taskId ?? data?.id
    if (taskId == null || String(taskId).trim() === '') {
      throw new Error('视频任务未返回 task_id')
    }
    return { isAsync: true, taskId: String(taskId) }
  }

  buildPollRequest(config: AIConfig, taskId: string): ProviderRequest {
    const id = encodeURIComponent(String(taskId).trim())
    return {
      url: joinProviderUrl(resolveBaseUrl(config), '', `${SPARK_HUB_QUERY_PATH}/${id}`),
      method: 'GET',
      headers: authHeaders(config),
      body: undefined,
    }
  }

  parsePollResponse(result: any): VideoPollResponse {
    const code = result?.code
    if (code != null && Number(code) !== 200) {
      return {
        status: 'failed',
        error: sanitizeUserFacingProviderError(String(result?.error || result?.message || '查询任务失败')),
      }
    }
    const data = result?.data ?? result
    const status = String(data?.status || '').trim().toLowerCase()
    const videos = data?.result?.videos
    const videoUrl = Array.isArray(videos)
      ? String(videos.find((u: unknown) => String(u || '').trim()) || '').trim()
      : String(data?.video_url || data?.videoUrl || '').trim()
    const error = String(data?.error || data?.message || result?.error || '').trim()

    if (status === 'completed' || status === 'succeeded' || status === 'success') {
      return { status: 'completed', videoUrl: videoUrl || undefined }
    }
    if (status === 'failed' || status === 'failure' || status === 'error') {
      return { status: 'failed', error: sanitizeUserFacingProviderError(error || '视频生成失败') }
    }
    if (status === 'running' || status === 'processing' || status === 'in_progress') {
      return { status: 'processing' }
    }
    if (status === 'queued' || status === 'pending' || status === 'waiting') {
      return { status: 'pending' }
    }
    if (videoUrl) return { status: 'completed', videoUrl }
    return { status: 'pending' }
  }

  extractVideoUrl(result: any): string | null {
    const data = result?.data ?? result
    const videos = data?.result?.videos
    if (Array.isArray(videos) && videos[0]) return String(videos[0])
    return data?.video_url || data?.videoUrl || null
  }
}
