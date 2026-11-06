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
import {
  SPECIAL_OFFER_CREDITS_PER_SECOND,
  SPECIAL_OFFER_YUAN_PER_SECOND,
  buildSpecialOfferCreditCostMatrix,
  resolveSpecialOfferUserCreditCost,
} from '../constants/special-offer-channel.js'
import { getSpecialOfferPolicy } from '../services/special-offer-settings.js'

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

/** 特价通道：仅后台勾选的型号与清晰度，价表统一 0.19 元/秒（19 积分/秒） */
export function getSpecialOfferVideoOptionsPayload() {
  const base = getSparkHubVideoOptionsPayload()
  const policy = getSpecialOfferPolicy()
  const rate = SPECIAL_OFFER_CREDITS_PER_SECOND
  const allowed = new Set(policy.models)
  const models = SPARK_HUB_ENABLED_VIDEO_MODELS.filter(model => allowed.has(model)).map((model) => {
    const bounds = sparkHubDurationBounds(model)
    const limits = sparkHubRefLimits(model)
    const cost5 = resolveSpecialOfferUserCreditCost(bounds.defaultSec, model)
    return {
      id: model,
      label: sparkHubVideoModelLabel(model),
      credit_cost: cost5,
      credit_cost_480p: cost5,
      credit_cost_720p: null,
      credit_cost_1080p: null,
      credit_cost_matrix: filterMatrixResolutions(buildSpecialOfferCreditCostMatrix(model), ['480p']),
      credit_cost_per_second: rate,
      duration_min: bounds.min,
      duration_max: bounds.max,
      duration_default: bounds.defaultSec,
      resolutions: ['480p'],
      default_resolution: '480p',
      ref_limits: { ...limits },
      description: `${sparkHubVideoModelLabel(model)} · ${SPECIAL_OFFER_YUAN_PER_SECOND} 元/秒（${rate} 积分/秒）· 最长 ${bounds.max}s`,
    }
  })
  const defaultModel = models.some(item => item.id === SPARK_HUB_DEFAULT_VIDEO_MODEL)
    ? SPARK_HUB_DEFAULT_VIDEO_MODEL
    : (models[0]?.id || SPARK_HUB_DEFAULT_VIDEO_MODEL)
  return {
    ...base,
    special_offer: true,
    default_model: defaultModel,
    resolutions: ['480p'],
    credit_cost_per_second: rate,
    yuan_per_second: SPECIAL_OFFER_YUAN_PER_SECOND,
    models,
  }
}

function filterMatrixResolutions(
  matrix: Record<string, Record<number, number>>,
  resolutions: string[],
): Record<string, Record<number, number>> {
  const allowed = new Set(resolutions)
  const out: Record<string, Record<number, number>> = {}
  for (const [res, byDuration] of Object.entries(matrix)) {
    if (allowed.has(res)) out[res] = byDuration
  }
  return out
}
