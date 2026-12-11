/**
 * 婚礼微电影对外价格与画质。用户只看到标清 / 高清和一口价。
 * 标清、高清实际走哪条上游，只在管理后台保存。
 */
import { getAppMeta, setAppMeta } from '../db/index.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import { JIMENG_VIDEO_MODELS } from '../constants/jimeng-web.js'
import {
  type EnterpriseIndustryScript,
  normalizeEnterpriseIndustryScripts,
} from '../constants/enterprise-industry-scripts.js'
import { getActiveJimengSessionId, getJimengWebSession } from './jimeng-web-session.js'

const META_KEY = 'wedding_film_settings_v1'
const ENTERPRISE_META_KEY = 'enterprise_promo_settings_v1'

export type WeddingQualityId = 'standard' | 'hd'

export interface WeddingPriceTier {
  max_sec: number
  sd_yuan: number
  hd_yuan: number
}

export interface WeddingFilmSettings {
  enabled: boolean
  min_source_sec: number
  segment_max_sec: number
  /** 管理端可见。用户页面不返回。固定通道4。 */
  upstream_channel: '4'
  /** 跟随通道4当前启用的上游账号，不改分到其它号。 */
  upstream_account: 'active'
  /** 管理端可见。用户页面不返回。 */
  model: string
  sd_resolution: '480p' | '720p'
  hd_resolution: '480p' | '720p'
  tiers: WeddingPriceTier[]
  custom_sd_yuan_per_min: number
  custom_hd_yuan_per_min: number
  custom_max_minutes: number
  /** 定制剧情展示给用户的客服联系方式 */
  service_contact: string
}

export const DEFAULT_WEDDING_FILM_SETTINGS: WeddingFilmSettings = {
  enabled: true,
  min_source_sec: 15,
  segment_max_sec: 30,
  upstream_channel: '4',
  upstream_account: 'active',
  model: JIMENG_VIDEO_MODELS.SEEDANCE_2_5_FLASH,
  sd_resolution: '480p',
  hd_resolution: '720p',
  tiers: [
    { max_sec: 30, sd_yuan: 49, hd_yuan: 79 },
    { max_sec: 60, sd_yuan: 99, hd_yuan: 149 },
    { max_sec: 120, sd_yuan: 199, hd_yuan: 299 },
    { max_sec: 180, sd_yuan: 299, hd_yuan: 449 },
  ],
  custom_sd_yuan_per_min: 599,
  custom_hd_yuan_per_min: 899,
  custom_max_minutes: 5,
  service_contact: '',
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function normalizeTier(raw: unknown, fallback: WeddingPriceTier): WeddingPriceTier {
  const row = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  return {
    max_sec: clampInt(row.max_sec, 15, 600, fallback.max_sec),
    sd_yuan: clampInt(row.sd_yuan, 1, 100000, fallback.sd_yuan),
    hd_yuan: clampInt(row.hd_yuan, 1, 100000, fallback.hd_yuan),
  }
}

export function normalizeWeddingFilmSettings(raw: unknown): WeddingFilmSettings {
  const row = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const defaults = DEFAULT_WEDDING_FILM_SETTINGS
  const sourceTiers = Array.isArray(row.tiers) ? row.tiers : defaults.tiers
  const tiers = sourceTiers.map((item, index) => normalizeTier(item, defaults.tiers[Math.min(index, defaults.tiers.length - 1)]!))
  for (const fallback of defaults.tiers) {
    if (!tiers.some((tier) => Math.abs(tier.max_sec - fallback.max_sec) < 1)) {
      tiers.push({ ...fallback })
    }
  }
  tiers.sort((a, b) => a.max_sec - b.max_sec)
  const sdRes = row.sd_resolution === '720p' ? '720p' : '480p'
  const hdRes = row.hd_resolution === '480p' ? '480p' : '720p'
  const requestedModel = String(row.model || defaults.model).trim()
  const model = (Object.values(JIMENG_VIDEO_MODELS) as string[]).includes(requestedModel)
    ? requestedModel
    : defaults.model
  return {
    enabled: row.enabled !== false,
    min_source_sec: clampInt(row.min_source_sec, 4, 120, defaults.min_source_sec),
    segment_max_sec: clampInt(row.segment_max_sec, 4, 30, defaults.segment_max_sec),
    upstream_channel: '4',
    upstream_account: 'active',
    model,
    sd_resolution: sdRes,
    hd_resolution: hdRes,
    tiers,
    custom_sd_yuan_per_min: clampInt(row.custom_sd_yuan_per_min, 1, 100000, defaults.custom_sd_yuan_per_min),
    custom_hd_yuan_per_min: clampInt(row.custom_hd_yuan_per_min, 1, 100000, defaults.custom_hd_yuan_per_min),
    custom_max_minutes: clampInt(row.custom_max_minutes, 1, 20, defaults.custom_max_minutes),
    service_contact: String(row.service_contact || defaults.service_contact).trim().slice(0, 80),
  }
}

function readFilmSettings(key: string): WeddingFilmSettings {
  const raw = getAppMeta(key)
  if (!raw) return { ...DEFAULT_WEDDING_FILM_SETTINGS, tiers: DEFAULT_WEDDING_FILM_SETTINGS.tiers.map((tier) => ({ ...tier })) }
  try {
    return normalizeWeddingFilmSettings(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_WEDDING_FILM_SETTINGS, tiers: DEFAULT_WEDDING_FILM_SETTINGS.tiers.map((tier) => ({ ...tier })) }
  }
}

function writeFilmSettings(key: string, raw: unknown): WeddingFilmSettings {
  const next = normalizeWeddingFilmSettings(raw)
  setAppMeta(key, JSON.stringify(next))
  return next
}

export function getWeddingFilmSettings(): WeddingFilmSettings {
  return readFilmSettings(META_KEY)
}

export function saveWeddingFilmSettings(raw: unknown): WeddingFilmSettings {
  return writeFilmSettings(META_KEY, raw)
}

export interface EnterprisePromoSettings extends WeddingFilmSettings {
  industry_scripts: EnterpriseIndustryScript[]
}

function readEnterpriseSettings(): EnterprisePromoSettings {
  const base = readFilmSettings(ENTERPRISE_META_KEY)
  const raw = getAppMeta(ENTERPRISE_META_KEY)
  let scripts: unknown = null
  if (raw) {
    try { scripts = JSON.parse(raw).industry_scripts } catch { scripts = null }
  }
  return { ...base, industry_scripts: normalizeEnterpriseIndustryScripts(scripts) }
}

export function getEnterprisePromoSettings(): EnterprisePromoSettings {
  return readEnterpriseSettings()
}

export function saveEnterprisePromoSettings(raw: unknown): EnterprisePromoSettings {
  const base = writeFilmSettings(ENTERPRISE_META_KEY, raw)
  const industry_scripts = normalizeEnterpriseIndustryScripts(
    raw && typeof raw === 'object' ? (raw as { industry_scripts?: unknown }).industry_scripts : null,
  )
  const next = { ...base, industry_scripts }
  setAppMeta(ENTERPRISE_META_KEY, JSON.stringify(next))
  return next
}

export function weddingMaxPackageSec(settings = getWeddingFilmSettings()) {
  return settings.tiers[settings.tiers.length - 1]?.max_sec || 180
}

export function quoteWeddingPackage(durationSec: number, quality: WeddingQualityId, settings = getWeddingFilmSettings()) {
  const seconds = Math.max(0, Number(durationSec) || 0)
  const tier = settings.tiers.find((item) => seconds <= item.max_sec + 0.05)
  if (!tier) {
    return {
      ok: false as const,
      yuan: 0,
      credits: 0,
      tier_max_sec: weddingMaxPackageSec(settings),
      message: `样片超过 ${Math.round(weddingMaxPackageSec(settings) / 60)} 分钟套餐，请换更短的样片，或改用定制剧情`,
    }
  }
  const yuan = quality === 'hd' ? tier.hd_yuan : tier.sd_yuan
  return {
    ok: true as const,
    yuan,
    credits: yuan * CREDITS_PER_YUAN,
    tier_max_sec: tier.max_sec,
    message: '',
  }
}

export function quoteWeddingCustom(minutes: number, quality: WeddingQualityId, settings = getWeddingFilmSettings()) {
  const count = clampInt(minutes, 1, settings.custom_max_minutes, 1)
  const per = quality === 'hd' ? settings.custom_hd_yuan_per_min : settings.custom_sd_yuan_per_min
  const yuan = per * count
  return {
    minutes: count,
    yuan_per_min: per,
    yuan,
    credits: yuan * CREDITS_PER_YUAN,
    duration_sec: count * 60,
  }
}

export function weddingQualityResolution(quality: WeddingQualityId, settings = getWeddingFilmSettings()) {
  return quality === 'hd' ? settings.hd_resolution : settings.sd_resolution
}

/** 后台展示：通道4当前启用的上游账号备注，不含 session。 */
export function activeFilmJimengAccountLabel() {
  const id = getActiveJimengSessionId()
  const session = id ? getJimengWebSession(id) : null
  if (!session) return '未启用'
  return session.label?.trim() || '未命名'
}

/** 企业微短剧 / 婚礼微电影出片：只走通道4当前启用账号，并锁住不改分。 */
export function resolveFilmJimengRoute(settings: WeddingFilmSettings, quality: WeddingQualityId) {
  const sessionId = getActiveJimengSessionId()
  if (!sessionId) {
    throw new Error('通道4没有启用中的上游账号。请先在「设置 → 通道4」启用老号')
  }
  return {
    provider: 'jimeng_web' as const,
    model: settings.model,
    resolution: weddingQualityResolution(quality, settings),
    jimengSessionId: sessionId,
    jimengLockSession: true,
  }
}

function tierPriceLabel(tier: WeddingPriceTier) {
  if (tier.max_sec < 60) return `${tier.max_sec} 秒内 ${tier.sd_yuan} 元`
  return `${Math.round(tier.max_sec / 60)} 分钟内 ${tier.sd_yuan} 元`
}

export function weddingPricingNote(settings = getWeddingFilmSettings()) {
  const lines = settings.tiers.map(tierPriceLabel)
  return `标清按成片时长一口价：${lines.join('，')}。高清价格在下单时另计。定制剧情标清 ${settings.custom_sd_yuan_per_min} 元/分钟起。`
}
