import {
  JIMENG_DEFAULT_VIDEO_MODEL,
  JIMENG_ENABLED_VIDEO_MODELS,
  formatJimengRefLimitsHint,
  isJimengVideoModel,
  jimengRefLimitsForModel,
  jimengVideoDurationBounds,
  jimengVideoModelLabel,
  resolveJimengCreditsPerSecond,
  resolveJimengSeedance25CreditsPerSecond,
  resolveJimengSeedance25FlashCreditsPerSecond,
  isJimengSeedance20VipModel,
  JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST,
  JIMENG_SEEDANCE_2_0_REF_VIDEO_MULTIPLIER,
  JIMENG_SEEDANCE_2_0_FAST_LIST_CREDIT_COST,
  JIMENG_SEEDANCE_2_0_FAST_DISCOUNT_MULTIPLIER,
  isJimengSeedance20FastModel,
  isJimengSeedance25Model,
  isJimengSeedance25FlashModel,
  isJimengSeedance25BillingModel,
  JIMENG_SEEDANCE_2_5_DEFAULT_RESOLUTION,
  JIMENG_SEEDANCE_2_5_RESOLUTIONS,
  JIMENG_SEEDANCE_2_5_FLASH_DEFAULT_RESOLUTION,
  JIMENG_SEEDANCE_2_5_FLASH_RESOLUTIONS,
  normalizeJimengVideoResolution,
  resolveJimengVideoCreditAction,
  resolveJimengSubmitModel,
} from '../constants/jimeng-web.js'
import {
  hasJimengWebSession,
  maskJimengSessionId,
  getJimengWebSession,
  listJimengWebSessions,
  getActiveJimengSessionId,
  toPublicJimengSession,
  isJimengCheckInToday,
  recordJimengSessionCheckIn,
} from '../services/jimeng-web-session.js'
import { resolveLiveJimengForceSessionId } from '../services/jimeng-session-binding.js'
import { validateJimengSession, getJimengUserCredit, getJimengTodayCheckIn } from '../services/jimeng-web-client.js'
import { createTtlPromiseCache } from './ttl-promise-cache.js'

const jimengSessionSummaryCache = createTtlPromiseCache(20_000)

export const JIMENG_SESSION_STYLE_PREFIX = 'jimeng_session:'

export function formatJimengSessionStyle(sessionId: string): string {
  return `${JIMENG_SESSION_STYLE_PREFIX}${String(sessionId || '').trim()}`
}

export function parseJimengSessionIdFromStyle(style?: string | null): string | null {
  const raw = String(style || '').trim()
  if (!raw.startsWith(JIMENG_SESSION_STYLE_PREFIX)) return null
  const id = raw.slice(JIMENG_SESSION_STYLE_PREFIX.length).split('|')[0]?.trim()
  return id || null
}

export function isJimengSessionLocked(style?: string | null): boolean {
  const raw = String(style || '').trim()
  return raw.startsWith(JIMENG_SESSION_STYLE_PREFIX) && raw.includes('|lock')
}

/** 从生成记录 style 解析管理员可见的即梦账号摘要（不含完整 sessionid） */
export function resolveJimengAccountFromStyle(style?: string | null) {
  const sessionInternalId = parseJimengSessionIdFromStyle(style)
  if (!sessionInternalId) {
    return {
      jimeng_session_id: null as string | null,
      jimeng_session_label: null as string | null,
      jimeng_session_masked: null as string | null,
    }
  }
  const session = getJimengWebSession(sessionInternalId)
  return {
    jimeng_session_id: sessionInternalId,
    jimeng_session_label: session?.label || null,
    jimeng_session_masked: session ? maskJimengSessionId(session.sessionId) : null,
  }
}

export function resolveJimengSessionForStyle(style?: string | null) {
  // 企业微短剧 / 婚礼微电影锁在提交时的当前号上，不跟全局强制号，也不改分
  if (!isJimengSessionLocked(style)) {
    const forceId = resolveLiveJimengForceSessionId()
    if (forceId) {
      const forced = getJimengWebSession(forceId)
      if (forced) return forced
    }
  }
  const id = parseJimengSessionIdFromStyle(style)
  return getJimengWebSession(id || undefined)
}

export async function listJimengSessionSummaries() {
  return jimengSessionSummaryCache.get(loadJimengSessionSummaries)
}

async function loadJimengSessionSummaries() {
  const store = listJimengWebSessions()
  const activeId = getActiveJimengSessionId()
  return Promise.all(store.map(async (session) => {
    const valid = await validateJimengSession(session)
    const credits = valid ? await getJimengUserCredit(session) : null
    let checkInToday = isJimengCheckInToday(session.lastCheckIn)
    let checkInAt = checkInToday ? (session.lastCheckIn?.at || null) : null
    let checkInQuota = checkInToday ? (session.lastCheckIn?.receiveQuota ?? null) : null
    let checkInDate = checkInToday ? (session.lastCheckIn?.date || null) : null

    // 本地无今日记录时，从积分流水探测（含真人打开网页自动签到）
    if (valid && !checkInToday) {
      try {
        const history = await getJimengTodayCheckIn(session)
        if (history.checkedIn) {
          const saved = recordJimengSessionCheckIn(session.id, {
            at: history.checkedInAt,
            receiveQuota: history.receiveQuota,
            source: 'history',
          })
          checkInToday = true
          checkInAt = saved?.at || history.checkedInAt
          checkInQuota = saved?.receiveQuota ?? history.receiveQuota
          checkInDate = saved?.date || null
        }
      } catch {
        /* ignore */
      }
    }

    return {
      ...toPublicJimengSession(session, activeId),
      check_in_today: checkInToday,
      check_in_at: checkInAt,
      check_in_quota: checkInQuota,
      check_in_date: checkInDate,
      valid,
      gift_credit: credits?.giftCredit ?? null,
      purchase_credit: credits?.purchaseCredit ?? null,
      vip_credit: credits?.vipCredit ?? null,
      total_credit: credits?.totalCredit ?? null,
      credit_expire_at: credits?.creditExpireAt ?? null,
      credit_expire_at_iso: credits?.creditExpireAtIso ?? null,
    }
  }))
}

export function isJimengVideoRequest(body: Record<string, unknown>): boolean {
  if (body.jimeng === true || body.jimeng === 1 || body.jimeng === '1') return true
  return isJimengVideoModel(String(body.model || '')) && body.provider === 'jimeng_web'
}

export function listJimengVideoModelOptions() {
  return JIMENG_ENABLED_VIDEO_MODELS.map(id => {
    const bounds = jimengVideoDurationBounds(id)
    const creditAction = resolveJimengVideoCreditAction(id)
    const refLimits = jimengRefLimitsForModel(id)
    return {
      id,
      label: jimengVideoModelLabel(id),
      duration_min: bounds.min,
      duration_max: bounds.max,
      duration_default: bounds.defaultSec,
      duration_options: bounds.options,
      credit_action: creditAction,
      credit_cost_per_second: resolveJimengCreditsPerSecond(id),
      credit_costs_by_resolution: isJimengSeedance25FlashModel(id)
        ? {
            '480p': resolveJimengSeedance25FlashCreditsPerSecond('480p'),
            '720p': resolveJimengSeedance25FlashCreditsPerSecond('720p'),
          }
        : isJimengSeedance25Model(id)
        ? {
            '480p': resolveJimengSeedance25CreditsPerSecond('480p'),
            '720p': resolveJimengSeedance25CreditsPerSecond('720p'),
            '1080p': resolveJimengSeedance25CreditsPerSecond('1080p'),
          }
        : null,
      credit_cost_per_second_list: isJimengSeedance20FastModel(id)
        ? JIMENG_SEEDANCE_2_0_FAST_LIST_CREDIT_COST
        : null,
      discount_multiplier: isJimengSeedance20FastModel(id)
        ? JIMENG_SEEDANCE_2_0_FAST_DISCOUNT_MULTIPLIER
        : null,
      credit_cost_per_second_with_ref_video: isJimengSeedance20VipModel(id)
        ? JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST
        : null,
      reference_video_multiplier: isJimengSeedance20VipModel(id)
        ? JIMENG_SEEDANCE_2_0_REF_VIDEO_MULTIPLIER
        : null,
      ref_limits: {
        images: refLimits.images,
        audios: refLimits.audios,
        videos: refLimits.videos,
        max_total: refLimits.maxTotal,
      },
      ref_limits_hint: formatJimengRefLimitsHint(id),
      config_id: null,
      ...(isJimengSeedance25FlashModel(id)
        ? {
            resolutions: [...JIMENG_SEEDANCE_2_5_FLASH_RESOLUTIONS],
            default_resolution: JIMENG_SEEDANCE_2_5_FLASH_DEFAULT_RESOLUTION,
          }
        : isJimengSeedance25Model(id)
        ? {
            resolutions: [...JIMENG_SEEDANCE_2_5_RESOLUTIONS],
            default_resolution: JIMENG_SEEDANCE_2_5_DEFAULT_RESOLUTION,
          }
        : {}),
    }
  })
}

export function normalizeJimengSubmitResolution(body: Record<string, unknown>, model: string) {
  if (!isJimengSeedance25BillingModel(model)) {
    delete body.resolution
    return
  }
  body.resolution = normalizeJimengVideoResolution(
    body.resolution != null ? String(body.resolution) : null,
    model,
  )
}

export async function getJimengSessionStatus(sessionId?: string | null) {
  const session = getJimengWebSession(sessionId || undefined)
  if (!session) {
    return {
      configured: false,
      valid: false,
      id: null,
      session_id_masked: null,
      label: null,
      updated_at: null,
    }
  }

  const valid = await validateJimengSession(session)
  return {
    configured: true,
    valid,
    id: session.id,
    session_id_masked: maskJimengSessionId(session.sessionId),
    label: session.label || null,
    updated_at: session.updatedAt || null,
    has_full_cookie: !!session.cookie,
    is_active: session.id === getActiveJimengSessionId(),
  }
}

export function assertJimengSessionConfigured() {
  if (!hasJimengWebSession()) {
    throw new Error('即梦 Session 未配置，请管理员在「设置 → AI 服务 → 即梦 Session」中配置')
  }
}

export function resolveJimengDefaultModel(): string {
  return JIMENG_DEFAULT_VIDEO_MODEL
}

export function normalizeJimengSubmitModel(body: Record<string, unknown>): string {
  const requested = String(body.model || '').trim().toLowerCase()
  const resolved = resolveJimengSubmitModel(requested)
  body.model = resolved
  return resolved
}

function countRefsByType(body: Record<string, unknown>) {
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

export function assertJimengReferencesAllowed(body: Record<string, unknown>) {
  const model = String(body.model || JIMENG_DEFAULT_VIDEO_MODEL).trim()
  const limits = jimengRefLimitsForModel(model)
  const counts = countRefsByType(body)
  const total = counts.images + counts.videos + counts.audios

  if (counts.images > limits.images) {
    throw new Error(`即梦通道4最多 ${limits.images} 张参考图，当前 ${counts.images} 张`)
  }
  if (counts.videos > limits.videos) {
    throw new Error(`即梦通道4最多 ${limits.videos} 个参考视频，当前 ${counts.videos} 个`)
  }
  if (counts.audios > limits.audios) {
    throw new Error(`即梦通道4最多 ${limits.audios} 个参考音频，当前 ${counts.audios} 个`)
  }
  if (limits.maxTotal != null && total > limits.maxTotal) {
    throw new Error(`即梦通道4参考素材合计最多 ${limits.maxTotal} 个（图+视频+音频），当前 ${total} 个`)
  }
}
