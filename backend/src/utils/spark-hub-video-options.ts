import { db, schema } from '../db/index.js'
import { getConfigById } from '../services/ai.js'
import { isPlaceholderApiKey } from './official-volcengine-video.js'
import {
  SPARK_HUB_DEFAULT_ASPECT_RATIO,
  SPARK_HUB_DEFAULT_RESOLUTION,
  SPARK_HUB_DEFAULT_VIDEO_MODEL,
  SPARK_HUB_DURATION_BOUNDS,
  SPARK_HUB_ENABLED_VIDEO_MODELS,
  SPARK_HUB_REF_LIMITS,
  SPARK_HUB_RESOLUTIONS,
  buildSparkHubCreditCostMatrix,
  isSparkHubProvider,
  isSparkHubVideoModel,
  normalizeSparkHubVideoModel,
  resolveSparkHubUserCreditCost,
  sparkHubDurationBounds,
  sparkHubRefLimits,
  sparkHubResolutionsForModel,
  sparkHubVideoCreditAction,
  sparkHubVideoModelLabel,
} from '../constants/spark-hub.js'
export { isSparkHubVideoModel, normalizeSparkHubVideoModel }

export function listSparkHubVideoConfigRows() {
  return db.select().from(schema.aiServiceConfigs)
    .all()
    .filter(row => row.serviceType === 'video' && isSparkHubProvider(row.provider))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0) || (b.id || 0) - (a.id || 0))
}

export function findSparkHubVideoConfigRow() {
  const rows = listSparkHubVideoConfigRows()
  return rows.find(row => row.isActive) || rows[0] || null
}

export function findSparkHubVideoConfig() {
  const row = findSparkHubVideoConfigRow()
  return row ? getConfigById(row.id, { includeInactive: true }) : null
}

export function isSparkHubConfigId(configId: unknown) {
  const id = Number(configId)
  if (!Number.isFinite(id)) return false
  return listSparkHubVideoConfigRows().some(row => row.id === id)
}

export function isSparkHubVideoRequest(body: Record<string, unknown>) {
  if (body.spark_hub === true || body.spark_hub === 1 || body.spark_hub === '1') return true
  if (body.shanghaiopc === true || body.shanghaiopc === 1 || body.shanghaiopc === '1') return true
  if (!isSparkHubVideoModel(String(body.model || ''))) return false
  if (body.config_id != null && !isSparkHubConfigId(body.config_id)) return false
  return true
}

export function resolveSparkHubVideoConfigId(body: Record<string, unknown>): number | null {
  if (!isSparkHubVideoRequest(body)) return null
  if (body.config_id != null) {
    const id = Number(body.config_id)
    if (Number.isFinite(id) && isSparkHubConfigId(id)) return id
  }
  return findSparkHubVideoConfigRow()?.id ?? null
}

export function assertSparkHubApiKey(config: { apiKey?: string | null; name?: string | null } | null | undefined) {
  if (!config || isPlaceholderApiKey(config.apiKey)) {
    const name = config?.name ? `「${config.name}」` : '通道10 配置'
    throw new Error(`${name}的 API Key 未配置或无效，请在「设置 → AI 配置」中填写 API Key（shanghaiopc_ak）`)
  }
}

function refKey(value: unknown) {
  return String(value || '').trim().split('?')[0].split('#')[0].toLowerCase()
}

function looksLikeVideoPath(key: string) {
  return /\.(mp4|mov|webm|mkv|m4v|avi)$/.test(key)
}

/** 通道10 提交前拒绝超限。适配层的 slice 只是兜底，不能再静默丢掉第 10 张图。 */
export function assertSparkHubReferencesAllowed(body: Record<string, unknown>) {
  const model = normalizeSparkHubVideoModel(String(body.model || ''))
  const limits = sparkHubRefLimits(model)
  const label = sparkHubVideoModelLabel(model)
  const images = new Set<string>()
  const videos = new Set<string>()
  const audios = new Set<string>()

  const push = (bucket: Set<string>, value: unknown) => {
    const key = refKey(value)
    if (!key) return
    bucket.add(key)
  }

  const refs = Array.isArray(body.content_refs) ? body.content_refs : []
  for (const item of refs) {
    const row = item as Record<string, unknown>
    const type = String(row?.type || '').toLowerCase()
    if (type === 'video') push(videos, row?.url)
    else if (type === 'audio') push(audios, row?.url)
    else if (type === 'image') push(images, row?.url)
  }
  if (Array.isArray(body.reference_image_urls)) {
    for (const url of body.reference_image_urls) {
      const key = refKey(url)
      if (key && !looksLikeVideoPath(key)) images.add(key)
    }
  }
  for (const url of [body.image_url, body.first_frame_url, body.last_frame_url]) {
    const key = refKey(url)
    if (key && !looksLikeVideoPath(key) && !videos.has(key)) images.add(key)
  }
  for (const key of videos) images.delete(key)

  if (images.size > limits.images) {
    throw new Error(`${label}最多 ${limits.images} 张参考图，当前 ${images.size} 张`)
  }
  if (videos.size > limits.videos) {
    throw new Error(`${label}最多 ${limits.videos} 个参考视频，当前 ${videos.size} 个`)
  }
  if (audios.size > limits.audios) {
    throw new Error(`${label}最多 ${limits.audios} 个参考音频，当前 ${audios.size} 个`)
  }
  const maxTotal = 'max_total' in limits ? Number(limits.max_total) : null
  const total = images.size + videos.size + audios.size
  if (maxTotal != null && total > maxTotal) {
    throw new Error(`${label}参考素材合计最多 ${maxTotal} 个（图+视频+音频），当前 ${total} 个`)
  }
}

export function resolveSparkHubCreditAction(model?: string | null) {
  return sparkHubVideoCreditAction(model)
}

export function listSparkHubModelOptions() {
  return SPARK_HUB_ENABLED_VIDEO_MODELS.map((model) => {
    const bounds = sparkHubDurationBounds(model)
    const limits = sparkHubRefLimits(model)
    const resolutions = [...sparkHubResolutionsForModel(model)]
    const cost480 = resolveSparkHubUserCreditCost(model, bounds.defaultSec, '480p')
    const cost720 = resolveSparkHubUserCreditCost(model, bounds.defaultSec, '720p')
    const cost1080 = resolutions.includes('1080p')
      ? resolveSparkHubUserCreditCost(model, bounds.defaultSec, '1080p')
      : null
    const resHint = cost1080 != null
      ? `${cost480}/${cost720}/${cost1080} 积分（480p/720p/1080p）`
      : `${cost480}/${cost720} 积分（480p/720p）`
    return {
      id: model,
      label: sparkHubVideoModelLabel(model),
      credit_cost: cost720,
      credit_cost_480p: cost480,
      credit_cost_720p: cost720,
      credit_cost_1080p: cost1080,
      credit_cost_matrix: buildSparkHubCreditCostMatrix(model),
      duration_min: bounds.min,
      duration_max: bounds.max,
      duration_default: bounds.defaultSec,
      resolutions,
      default_resolution: SPARK_HUB_DEFAULT_RESOLUTION,
      ref_limits: { ...limits },
      description: `${sparkHubVideoModelLabel(model)} · 5s 约 ${resHint} · 最长 ${bounds.max}s`,
    }
  })
}

export function getSparkHubVideoOptionsPayload() {
  const row = findSparkHubVideoConfigRow()
  const configured = !!(row && row.apiKey && !isPlaceholderApiKey(row.apiKey) && row.isActive)
  return {
    configured,
    config_id: row?.id ?? null,
    provider: 'spark_hub',
    default_model: SPARK_HUB_DEFAULT_VIDEO_MODEL,
    default_aspect_ratio: SPARK_HUB_DEFAULT_ASPECT_RATIO,
    default_resolution: SPARK_HUB_DEFAULT_RESOLUTION,
    duration_min: SPARK_HUB_DURATION_BOUNDS.min,
    duration_max: SPARK_HUB_DURATION_BOUNDS.max,
    duration_default: SPARK_HUB_DURATION_BOUNDS.defaultSec,
    resolutions: [...SPARK_HUB_RESOLUTIONS],
    ref_limits: SPARK_HUB_REF_LIMITS,
    models: listSparkHubModelOptions(),
  }
}

