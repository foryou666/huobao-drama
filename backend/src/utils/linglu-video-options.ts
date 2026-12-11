import { isPlaceholderApiKey } from './official-volcengine-video.js'
import { findLingluVideoConfigRow } from '../services/linglu-keys.js'
import {
  LINGLU_DEFAULT_VIDEO_MODEL,
  LINGLU_ENABLED_VIDEO_MODELS,
  isLingluVideoModel,
  lingluBillingUnit,
  lingluModelSpec,
  lingluUserYuan,
  lingluVideoModelLabel,
  resolveLingluUserCreditCost,
  resolveLingluUserCreditCostPerSecond,
  LINGLU_VIDEO_MODELS,
} from '../constants/linglu.js'
import { getSpecialOfferPolicy } from '../services/special-offer-settings.js'

export function isLingluConfigId(configId: unknown) {
  const id = Number(configId)
  if (!Number.isFinite(id)) return false
  return findLingluVideoConfigRow()?.id === id
}

export function isLingluVideoRequest(body: Record<string, unknown>) {
  if (body.linglu === true || body.linglu === 1 || body.linglu === '1') return true
  if (!isLingluVideoModel(String(body.model || ''))) return false
  if (body.config_id != null && !isLingluConfigId(body.config_id)) return false
  return true
}

export function resolveLingluVideoConfigId(body: Record<string, unknown>): number | null {
  if (!isLingluVideoRequest(body)) return null
  return findLingluVideoConfigRow()?.id ?? null
}

export function assertLingluApiKey(config: { apiKey?: string | null } | null | undefined) {
  if (!config || isPlaceholderApiKey(config.apiKey)) {
    throw new Error('活动通道 API Key 未配置，请管理员在「设置 → 活动通道」中填写')
  }
}

export function getSpecialOfferVideoOptionsPayload() {
  const policy = getSpecialOfferPolicy()
  const allowed = new Set(policy.models)
  const configId = findLingluVideoConfigRow()?.id ?? null
  const models = LINGLU_ENABLED_VIDEO_MODELS.filter(model => allowed.has(model)).map((model) => {
    const spec = lingluModelSpec(model)
    const billing = lingluBillingUnit(model)
    const costs: Record<string, number> = {}
    const matrix: Record<string, Record<number, number>> = {}
    const perSecondByRes: Record<string, number> = {}
    for (const res of spec.resolutions) {
      if (billing === 'per_second') {
        const perSec = resolveLingluUserCreditCostPerSecond(model, res) || 0
        perSecondByRes[res] = perSec
        costs[res] = perSec
        const byDuration: Record<number, number> = {}
        for (const sec of spec.seconds) {
          byDuration[sec] = resolveLingluUserCreditCost(model, res, sec)
        }
        matrix[res] = byDuration
      } else {
        const cost = resolveLingluUserCreditCost(model, res)
        costs[res] = cost
        const byDuration: Record<number, number> = {}
        for (const sec of spec.seconds) byDuration[sec] = cost
        matrix[res] = byDuration
      }
    }
    const defaultCost = billing === 'per_second'
      ? resolveLingluUserCreditCost(model, spec.defaultResolution, spec.defaultSeconds)
      : (costs[spec.defaultResolution] || 0)
    const priceText = billing === 'per_second'
      ? spec.resolutions
        .map(res => `${res} ${lingluUserYuan(model, res, 1)}元/秒`)
        .join(' / ')
      : spec.resolutions
        .map(res => `${res} ${lingluUserYuan(model, res)}元`)
        .join(' / ')
    return {
      id: model,
      label: lingluVideoModelLabel(model),
      billing_unit: billing === 'per_second' ? 'second' : 'flat',
      credit_cost: defaultCost,
      credit_cost_flat: billing === 'flat' ? defaultCost : null,
      credit_cost_per_second: billing === 'per_second'
        ? (perSecondByRes[spec.defaultResolution] || null)
        : null,
      credit_cost_480p: costs['480p'] ?? null,
      credit_cost_720p: costs['720p'] ?? null,
      credit_cost_768p: costs['768p'] ?? null,
      credit_cost_1080p: costs['1080p'] ?? null,
      credit_cost_2k: costs['2k'] ?? null,
      credit_cost_4k: costs['4k'] ?? null,
      credit_cost_matrix: matrix,
      duration_min: spec.seconds[0],
      duration_max: spec.seconds[spec.seconds.length - 1],
      duration_default: spec.defaultSeconds,
      duration_options: [...spec.seconds],
      resolutions: [...spec.resolutions],
      default_resolution: spec.defaultResolution,
      aspect_ratios: [...spec.aspects],
      default_aspect_ratio: spec.defaultAspect,
      image_required: spec.imageRequired,
      ref_limits: { ...spec.refLimits },
      description: describeModel(model, spec.label, priceText, billing),
    }
  })
  const defaultModel = models.some(item => item.id === LINGLU_DEFAULT_VIDEO_MODEL)
    ? LINGLU_DEFAULT_VIDEO_MODEL
    : (models[0]?.id || LINGLU_DEFAULT_VIDEO_MODEL)
  return {
    special_offer: true,
    provider: 'linglu',
    config_id: configId,
    default_model: defaultModel,
    billing_unit: 'flat',
    models,
  }
}

function describeModel(
  model: string,
  label: string,
  priceText: string,
  billing: 'flat' | 'per_second',
): string {
  if (model === LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU) {
    return `${label} · 1.5元/条（150积分）`
  }
  if (model === LINGLU_VIDEO_MODELS.MINIMAX_H3_PER_VIDEO) {
    return `${label} · ${priceText}/条`
  }
  if (billing === 'per_second') {
    return `${label} · ${priceText}（上游+10%）`
  }
  if (/magi/i.test(label)) {
    return `${label} · ${priceText}/条（上游+10%）`
  }
  return `${label} · ${priceText}/条`
}
