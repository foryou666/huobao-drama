import { getAppMeta, setAppMeta } from '../db/index.js'
import {
  FUNSHION_DEFAULT_RESOLUTION_RATES,
  FUNSHION_ENABLED_VIDEO_MODELS,
  FUNSHION_VIDEO_MODELS,
  funshionResolutionsForModel,
  funshionVideoModelLabel,
  resolveFunshionVideoCreditAction,
} from '../constants/funshion-web.js'

export const FUNSHION_RESOLUTION_RATES_META_KEY = 'funshion_resolution_credit_rates_v1'

type FunshionRateMap = Record<string, Record<string, number>>

function cloneDefaultRates(): FunshionRateMap {
  const out: FunshionRateMap = {}
  for (const id of FUNSHION_ENABLED_VIDEO_MODELS) {
    out[id] = { ...(FUNSHION_DEFAULT_RESOLUTION_RATES[id] || { '480p': 60 }) }
  }
  return out
}

function parseStoredRates(raw?: string | null): FunshionRateMap | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as FunshionRateMap
  } catch {
    return null
  }
}

function sanitizeRates(input?: FunshionRateMap | null): FunshionRateMap {
  const next = cloneDefaultRates()
  if (!input || typeof input !== 'object') return next
  for (const id of FUNSHION_ENABLED_VIDEO_MODELS) {
    const allowed = funshionResolutionsForModel(id)
    const row = input[id]
    if (!row || typeof row !== 'object') continue
    for (const res of allowed) {
      const n = Math.round(Number(row[res]))
      if (Number.isFinite(n) && n > 0) next[id][res] = n
    }
  }
  return next
}

export function getFunshionResolutionCreditRates(): FunshionRateMap {
  return sanitizeRates(parseStoredRates(getAppMeta(FUNSHION_RESOLUTION_RATES_META_KEY)))
}

export function saveFunshionResolutionCreditRates(input?: FunshionRateMap | null): FunshionRateMap {
  const next = sanitizeRates(input)
  setAppMeta(FUNSHION_RESOLUTION_RATES_META_KEY, JSON.stringify(next))
  return next
}

export function listFunshionPricingPayload() {
  const rates = getFunshionResolutionCreditRates()
  const models = FUNSHION_ENABLED_VIDEO_MODELS.map(id => {
    const resolutions = funshionResolutionsForModel(id)
    const modelRates = rates[id] || {}
    const samples5s: Record<string, number> = {}
    for (const res of resolutions) {
      const unit = Number(modelRates[res]) || 0
      samples5s[res] = Math.max(1, unit * 5)
    }
    return {
      id,
      label: funshionVideoModelLabel(id),
      credit_action: resolveFunshionVideoCreditAction(id),
      resolutions,
      rates: modelRates,
      samples_5s: samples5s,
    }
  })
  return {
    models,
    defaults: cloneDefaultRates(),
    sample_seconds: 5,
    models_order: [
      FUNSHION_VIDEO_MODELS.SEEDANCE_2_0_FAST,
      FUNSHION_VIDEO_MODELS.SEEDANCE_2_0,
      FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI,
    ],
  }
}
