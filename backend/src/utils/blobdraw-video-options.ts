import { db, schema } from '../db/index.js'
import { getConfigById } from '../services/ai.js'
import { isPlaceholderApiKey } from './official-volcengine-video.js'
import {
  BLOBDRAW_DEFAULT_ASPECT_RATIO,
  BLOBDRAW_DEFAULT_VIDEO_MODEL,
  BLOBDRAW_ENABLED_VIDEO_MODELS,
  BLOBDRAW_REF_LIMITS,
  BLOBDRAW_VIDEO_MODELS,
  blobdrawAspectRatios,
  blobdrawDefaultResolution,
  blobdrawDurationSpec,
  blobdrawRefLimits,
  blobdrawResolutions,
  blobdrawVideoCreditAction,
  blobdrawVideoModelLabel,
  buildBlobdrawCreditCostMatrix,
  isBlobdrawProvider,
  isBlobdrawVideoModel,
  normalizeBlobdrawVideoModel,
  resolveBlobdrawUserCreditCost,
} from '../constants/blobdraw.js'
import {
  resolveSpecialOffer2UserCreditCost,
  specialOffer2PerSecondRate,
} from '../constants/special-offer-policy.js'
import { getSpecialOfferPolicy } from '../services/special-offer-settings.js'

export { isBlobdrawVideoModel, normalizeBlobdrawVideoModel }

export function listBlobdrawVideoConfigRows() {
  return db.select().from(schema.aiServiceConfigs)
    .all()
    .filter(row => row.serviceType === 'video' && isBlobdrawProvider(row.provider))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0) || (b.id || 0) - (a.id || 0))
}

export function findBlobdrawVideoConfigRow() {
  const rows = listBlobdrawVideoConfigRows()
  return rows.find(row => row.isActive) || rows[0] || null
}

export function findBlobdrawVideoConfig() {
  const row = findBlobdrawVideoConfigRow()
  return row ? getConfigById(row.id, { includeInactive: true }) : null
}

export function isBlobdrawConfigId(configId: unknown) {
  const id = Number(configId)
  if (!Number.isFinite(id)) return false
  return listBlobdrawVideoConfigRows().some(row => row.id === id)
}

export function isBlobdrawVideoRequest(body: Record<string, unknown>) {
  // 通道12（comfy_h3）会复用前端 blobdrawMode UI，请求里可能误带 blobdraw=true；
  // 一旦声明了 comfy_h3，就不当作通道11。
  if (body.comfy_h3 === true || body.comfy_h3 === 1 || body.comfy_h3 === '1') return false
  if (body.comfyH3 === true || body.comfyH3 === 1 || body.comfyH3 === '1') return false
  if (body.blobdraw === true || body.blobdraw === 1 || body.blobdraw === '1') return true
  if (body.iblob === true || body.iblob === 1 || body.iblob === '1') return true
  if (!isBlobdrawVideoModel(String(body.model || ''))) return false
  if (body.config_id != null && !isBlobdrawConfigId(body.config_id)) return false
  return true
}

export function resolveBlobdrawVideoConfigId(body: Record<string, unknown>): number | null {
  if (!isBlobdrawVideoRequest(body)) return null
  if (body.config_id != null) {
    const id = Number(body.config_id)
    if (Number.isFinite(id) && isBlobdrawConfigId(id)) return id
  }
  return findBlobdrawVideoConfigRow()?.id ?? null
}

export function assertBlobdrawApiKey(config: { apiKey?: string | null; name?: string | null } | null | undefined) {
  if (!config || isPlaceholderApiKey(config.apiKey)) {
    const name = config?.name ? `「${config.name}」` : '通道11 配置'
    throw new Error(`${name}的 API Key 未配置或无效，请联系管理员配置 BLOBDRAW_API_KEY`)
  }
}

export function resolveBlobdrawCreditAction(model?: string | null) {
  return blobdrawVideoCreditAction(model)
}

export function listBlobdrawModelOptions() {
  return BLOBDRAW_ENABLED_VIDEO_MODELS.map((model) => {
    const limits = blobdrawRefLimits(model)
    const cost = resolveBlobdrawUserCreditCost(model)
    const cost480 = resolveBlobdrawUserCreditCost(model, '480p')
    const cost720 = resolveBlobdrawUserCreditCost(model, '720p')
    const cost768 = resolveBlobdrawUserCreditCost(model, '768p')
    const cost1080 = resolveBlobdrawUserCreditCost(model, '1080p')
    const spec = blobdrawDurationSpec(model)
    const resolutions = [...blobdrawResolutions(model)]
    const defaultRes = blobdrawDefaultResolution(model)
    const priced = resolutions.map(res => ({
      res,
      cost: resolveBlobdrawUserCreditCost(model, res),
    }))
    const distinctPrices = new Set(priced.map(item => item.cost))
    const durationText = spec.options.length === 1
      ? `${spec.options[0]}s 固定`
      : `${spec.min}–${spec.max}s`
    const priceText = distinctPrices.size > 1
      ? `${priced.map(item => `${item.res} ${item.cost}`).join(' / ')} 积分/条`
      : `${cost} 积分/条`
    return {
      id: model,
      label: blobdrawVideoModelLabel(model),
      credit_cost: cost,
      credit_cost_480p: cost480,
      credit_cost_720p: cost720,
      credit_cost_768p: cost768,
      credit_cost_1080p: cost1080,
      credit_cost_flat: distinctPrices.size > 1 ? null : cost,
      aspect_ratios: [...blobdrawAspectRatios(model)],
      credit_cost_matrix: buildBlobdrawCreditCostMatrix(model),
      duration_min: spec.min,
      duration_max: spec.max,
      duration_default: spec.defaultSec,
      duration_options: [...spec.options],
      resolutions,
      default_resolution: defaultRes,
      ref_limits: { ...limits },
      default_option: model === BLOBDRAW_DEFAULT_VIDEO_MODEL,
      description: `${blobdrawVideoModelLabel(model)} · ${priceText} · ${durationText} · ${resolutions.join('/')} · ${limits.images}图/${limits.videos}视频/${limits.audios}音频 · 原生过人脸`,
    }
  })
}

export function getBlobdrawVideoOptionsPayload() {
  const row = findBlobdrawVideoConfigRow()
  const configured = !!(row && row.apiKey && !isPlaceholderApiKey(row.apiKey) && row.isActive)
  const defaultModel = BLOBDRAW_DEFAULT_VIDEO_MODEL
  return {
    configured,
    config_id: row?.id ?? null,
    provider: 'blobdraw',
    default_model: defaultModel,
    default_aspect_ratio: BLOBDRAW_DEFAULT_ASPECT_RATIO,
    default_resolution: blobdrawDefaultResolution(defaultModel),
    duration_min: blobdrawDurationSpec(defaultModel).min,
    duration_max: blobdrawDurationSpec(defaultModel).max,
    duration_default: blobdrawDurationSpec(defaultModel).defaultSec,
    duration_options: [...blobdrawDurationSpec(defaultModel).options],
    resolutions: [...blobdrawResolutions(defaultModel)],
    ref_limits: BLOBDRAW_REF_LIMITS[defaultModel],
    models: listBlobdrawModelOptions(),
  }
}

/** 特价通道2：同通道11 上游，价格 = 上游成本 × (1 + 加价%)，不限条数 */
export function getSpecialOffer2VideoOptionsPayload() {
  const base = getBlobdrawVideoOptionsPayload()
  const policy = getSpecialOfferPolicy()
  const markup = policy.special2_markup_percent
  const models = policy.special2_models.map((model) => {
    const limits = blobdrawRefLimits(model)
    const spec = blobdrawDurationSpec(model)
    const resolutions = [...blobdrawResolutions(model)]
    const defaultRes = blobdrawDefaultResolution(model)
    const perSecond = specialOffer2PerSecondRate(model, markup)
    const sample = resolveSpecialOffer2UserCreditCost(model, spec.defaultSec, markup)
    const matrix: Record<string, Record<number, number>> = {}
    const byDuration: Record<number, number> = {}
    for (const sec of spec.options) {
      byDuration[sec] = resolveSpecialOffer2UserCreditCost(model, sec, markup)
    }
    for (const res of resolutions) matrix[res] = { ...byDuration }
    const durationText = spec.options.length === 1
      ? `${spec.options[0]}s 固定`
      : `${spec.min}–${spec.max}s`
    const priceText = perSecond != null
      ? `${perSecond} 积分/秒`
      : `${sample} 积分/条`
    return {
      id: model,
      label: blobdrawVideoModelLabel(model),
      billing_unit: perSecond != null ? 'second' : 'flat',
      credit_cost: perSecond != null ? null : sample,
      credit_cost_flat: perSecond != null ? null : sample,
      credit_cost_per_second: perSecond,
      credit_cost_480p: perSecond != null ? null : sample,
      credit_cost_720p: perSecond != null ? null : sample,
      credit_cost_768p: perSecond != null ? null : sample,
      credit_cost_matrix: matrix,
      duration_min: spec.min,
      duration_max: spec.max,
      duration_default: spec.defaultSec,
      duration_options: [...spec.options],
      resolutions,
      default_resolution: defaultRes,
      ref_limits: { ...limits },
      default_option: model === BLOBDRAW_VIDEO_MODELS.SD25_BB_A,
      description: `${blobdrawVideoModelLabel(model)} · ${priceText} · ${durationText} · ${defaultRes}`,
    }
  })
  const defaultModel = models.some(item => item.id === BLOBDRAW_VIDEO_MODELS.SD25_BB_A)
    ? BLOBDRAW_VIDEO_MODELS.SD25_BB_A
    : (models[0]?.id || BLOBDRAW_DEFAULT_VIDEO_MODEL)
  return {
    ...base,
    special_offer_2: true,
    configured: base.configured && policy.special2_enabled,
    default_model: defaultModel,
    models,
  }
}
