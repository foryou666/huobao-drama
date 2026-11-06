import {
  FUNSHION_DEFAULT_VIDEO_MODEL,
  FUNSHION_ENABLED_VIDEO_MODELS,
  buildFunshionCreditCostMatrix,
  funshionDurationBounds,
  funshionRefLimits,
  funshionResolutionsForModel,
  funshionVideoModelLabel,
  isFunshionVideoModel,
  normalizeFunshionClarity,
  resolveFunshionCreditCostDefault,
  resolveFunshionCreditsPerSecond,
  resolveFunshionVideoCreditAction,
} from '../constants/funshion-web.js'
import { getActionCost } from '../services/credits.js'
import { getFunshionResolutionCreditRates } from '../services/funshion-pricing.js'
import {
  getActiveFunshionSessionId,
  getFunshionWebSession,
  listFunshionWebSessions,
  toPublicFunshionSession,
} from '../services/funshion-web-session.js'
import { validateFunshionSession, fetchFunshionUserCoin } from '../services/funshion-web-client.js'
import { createTtlPromiseCache } from './ttl-promise-cache.js'

const funshionSessionSummaryCache = createTtlPromiseCache(20_000)

export const FUNSHION_SESSION_STYLE_PREFIX = 'funshion_session:'

export function encodeFunshionSessionStyle(sessionId: string): string {
  return `${FUNSHION_SESSION_STYLE_PREFIX}${String(sessionId || '').trim()}`
}

export function parseFunshionSessionIdFromStyle(style?: string | null): string | null {
  const raw = String(style || '')
  if (!raw.startsWith(FUNSHION_SESSION_STYLE_PREFIX)) return null
  const rest = raw.slice(FUNSHION_SESSION_STYLE_PREFIX.length)
  const id = rest.split('|')[0]?.trim()
  return id || null
}

export function resolveFunshionSessionForStyle(style?: string | null) {
  const id = parseFunshionSessionIdFromStyle(style)
  return getFunshionWebSession(id)
}

export function isFunshionVideoRequest(body: Record<string, unknown>): boolean {
  if (body.funshion === true || body.funshion === 1 || body.funshion === '1') return true
  return isFunshionVideoModel(String(body.model || '')) && body.provider === 'funshion_web'
}

export function normalizeFunshionSubmitModel(body: Record<string, unknown>): string {
  const requested = String(body.model || FUNSHION_DEFAULT_VIDEO_MODEL).trim()
  const resolved = isFunshionVideoModel(requested) ? requested : FUNSHION_DEFAULT_VIDEO_MODEL
  body.model = resolved
  body.resolution = normalizeFunshionClarity(
    body.resolution != null ? String(body.resolution) : null,
    undefined,
    resolved,
  )
  return resolved
}

export function listFunshionVideoModelOptions() {
  const rates = getFunshionResolutionCreditRates()
  return FUNSHION_ENABLED_VIDEO_MODELS.map(id => {
    const action = resolveFunshionVideoCreditAction(id)
    const base480 = getActionCost(action, 1) || resolveFunshionCreditCostDefault(id)
    const resolutions = funshionResolutionsForModel(id)
    const creditCosts = buildFunshionCreditCostMatrix(id, base480, rates)
    const cost480 = resolveFunshionCreditsPerSecond(id, '480p', base480, rates)
    const cost720 = resolveFunshionCreditsPerSecond(id, '720p', base480, rates)
    const cost1080 = resolutions.includes('1080p')
      ? resolveFunshionCreditsPerSecond(id, '1080p', base480, rates)
      : null
    const bounds = funshionDurationBounds(id)
    const limits = funshionRefLimits(id)
    return {
      id,
      label: funshionVideoModelLabel(id),
      billing_unit: 'duration_resolution',
      credit_action: action,
      credit_cost_per_second: cost480,
      credit_cost_per_second_480p: cost480,
      credit_cost_per_second_720p: cost720,
      credit_cost_per_second_1080p: cost1080,
      credit_costs: creditCosts,
      duration_min: bounds.min,
      duration_max: bounds.max,
      duration_default: bounds.defaultSec,
      resolutions,
      default_resolution: resolutions[0] || '480p',
      ref_limits: { ...limits },
    }
  })
}

export function resolveFunshionRequestModel(body: Record<string, unknown>): string {
  const requested = String(body.model || FUNSHION_DEFAULT_VIDEO_MODEL).trim()
  return isFunshionVideoModel(requested) ? requested : FUNSHION_DEFAULT_VIDEO_MODEL
}

function countFunshionRefsByType(body: Record<string, unknown>) {
  const images = new Set<string>()
  const videos = new Set<string>()
  const audios = new Set<string>()

  const push = (bucket: Set<string>, value: unknown) => {
    const next = String(value || '').trim()
    if (next) bucket.add(next)
  }

  if (Array.isArray(body.reference_image_urls)) {
    body.reference_image_urls.forEach(item => push(images, item))
  }
  push(images, body.image_url)
  push(images, body.imageUrl)
  push(images, body.first_frame_url)
  push(images, body.firstFrameUrl)
  push(images, body.last_frame_url)
  push(images, body.lastFrameUrl)

  const refs = Array.isArray(body.content_refs) ? body.content_refs : []
  for (const item of refs) {
    const type = String((item as Record<string, unknown>)?.type || '').toLowerCase()
    const url = (item as Record<string, unknown>)?.url
    if (type === 'image') push(images, url)
    else if (type === 'video') push(videos, url)
    else if (type === 'audio') push(audios, url)
  }

  return {
    images: images.size,
    videos: videos.size,
    audios: audios.size,
  }
}

export function assertFunshionReferencesAllowed(body: Record<string, unknown>) {
  const counts = countFunshionRefsByType(body)
  const limits = funshionRefLimits(String(body.model || ''))
  if (counts.images > limits.images) {
    throw new Error(`通道8最多 ${limits.images} 张参考图，当前 ${counts.images} 张`)
  }
  if (counts.videos > limits.videos) {
    throw new Error(`通道8最多 ${limits.videos} 个参考视频，当前 ${counts.videos} 个`)
  }
  if (counts.audios > limits.audios) {
    throw new Error(`通道8最多 ${limits.audios} 个参考音频，当前 ${counts.audios} 个`)
  }
  const maxTotal = Number((limits as { max_total?: number }).max_total)
  const total = counts.images + counts.videos + counts.audios
  if (Number.isFinite(maxTotal) && maxTotal > 0 && total > maxTotal) {
    throw new Error(`通道8参考素材合计最多 ${maxTotal} 个，当前 ${total} 个`)
  }
}

export async function listFunshionSessionSummaries() {
  return funshionSessionSummaryCache.get(loadFunshionSessionSummaries)
}

async function loadFunshionSessionSummaries() {
  const activeId = getActiveFunshionSessionId()
  const items = []
  for (const session of listFunshionWebSessions()) {
    let valid = false
    let coinAmount: number | null = null
    let coinVip: number | null = null
    let coinPackage: number | null = null
    let coinGive: number | null = null
    let coinError: string | null = null
    try {
      const coin = await fetchFunshionUserCoin(session)
      valid = true
      coinAmount = coin.coinAmount
      coinVip = coin.coinVip
      coinPackage = coin.coinPackage
      coinGive = coin.coinGive
    } catch (err: any) {
      valid = await validateFunshionSession(session)
      coinError = String(err?.message || '查询余额失败').slice(0, 120)
    }
    items.push({
      ...toPublicFunshionSession(session, activeId),
      valid,
      coin_amount: coinAmount,
      coin_vip: coinVip,
      coin_package: coinPackage,
      coin_give: coinGive,
      coin_error: coinError,
    })
  }
  return items
}

export async function getFunshionSessionStatus() {
  const session = getFunshionWebSession()
  if (!session) {
    return { configured: false, valid: false, active_id: null }
  }
  const valid = await validateFunshionSession(session)
  return {
    configured: true,
    valid,
    active_id: getActiveFunshionSessionId(),
    ...toPublicFunshionSession(session),
  }
}

export function assertFunshionSessionConfigured() {
  if (!getFunshionWebSession()) {
    throw new Error('S通道8 未配置 Token，请管理员在设置中粘贴视频页 Authorization')
  }
}
