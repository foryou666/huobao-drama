/**
 * 对外开放 · 灵鹿兼容视频 API 辅助。
 * 路径约定对齐上游：/v1/videos、/v1/media/tasks；鉴权用本站 yg_ Access Key。
 */
import {
  LINGLU_DISCOUNT_PRESET,
  LINGLU_ENABLED_VIDEO_MODELS,
  LINGLU_VIDEO_MODELS,
  isLingluVideoModel,
  lingluBillingUnit,
  lingluModelSpec,
  lingluVideoModelLabel,
  normalizeLingluVideoModel,
  resolveLingluUserCreditCost,
  resolveLingluUserCreditCostPerSecond,
  type LingluVideoModel,
} from '../constants/linglu.js'
import {
  HAPPYWAN_MODEL_ID,
  happyWanModelSpec,
  resolveHappyWanListCreditCost,
  resolveHappyWanListCreditCostPerSecond,
} from '../constants/happywan-channel.js'
import { getSpecialOfferPolicy } from './special-offer-settings.js'
import { findLingluVideoConfigRow } from './linglu-keys.js'
import { publicMediaUrl } from './partners.js'
import { CREDITS_PER_YUAN } from '../constants/credit-actions.js'
import {
  isApiInviteUser,
  resolveApiInviteCreditCost,
  resolveApiInviteCreditCostPerSecond,
  resolveApiInviteHappyWanCreditCost,
  resolveApiInviteHappyWanCreditCostPerSecond,
} from './api-invite.js'

export const OPEN_LINGLU_HEADER = 'x-yingguang-open-linglu'

export type OpenLingluModelInfo = {
  id: string
  label: string
  api: 'videos' | 'media_tasks'
  billing: 'flat' | 'per_second'
  resolutions: string[]
  default_resolution: string
  seconds: number[]
  default_seconds: number
  aspect_ratios: string[]
  default_aspect_ratio: string
  image_required: boolean
  ref_limits: { images: number; videos: number; audios: number }
  credit_cost_by_resolution: Record<string, number>
  credit_cost_matrix?: Record<string, Record<number, number>>
  credits_per_yuan: number
  preset: string
}

function listAllowedOpenModels(): LingluVideoModel[] {
  const policy = getSpecialOfferPolicy()
  const allowed = new Set(policy.models || [])
  const fromPolicy = LINGLU_ENABLED_VIDEO_MODELS.filter((m) => allowed.has(m))
  // 策略空时回退在售名单
  const base = fromPolicy.length ? fromPolicy : [...LINGLU_ENABLED_VIDEO_MODELS]
  // HappyWan 单独可走 API（会员门槛仍由 /videos 校验）
  if (!base.includes(LINGLU_VIDEO_MODELS.HAPPYWAN)) {
    return [...base, LINGLU_VIDEO_MODELS.HAPPYWAN]
  }
  return base
}

export function listOpenLingluModels(opts?: { userId?: number | null }): OpenLingluModelInfo[] {
  const apiPricing = opts?.userId != null && isApiInviteUser(opts.userId)
  return listAllowedOpenModels().map((model) => {
    if (model === LINGLU_VIDEO_MODELS.HAPPYWAN) {
      const spec = happyWanModelSpec()
      const credit_cost_by_resolution: Record<string, number> = {}
      const credit_cost_matrix: Record<string, Record<number, number>> = {}
      for (const res of spec.resolutions) {
        credit_cost_by_resolution[res] = apiPricing
          ? (resolveApiInviteHappyWanCreditCostPerSecond(res) || 0)
          : (resolveHappyWanListCreditCostPerSecond(res) || 0)
        const byDur: Record<number, number> = {}
        for (const sec of spec.seconds) {
          byDur[sec] = apiPricing
            ? resolveApiInviteHappyWanCreditCost(res, sec, false)
            : resolveHappyWanListCreditCost(res, sec, false)
        }
        credit_cost_matrix[res] = byDur
      }
      return {
        id: model,
        label: spec.label,
        api: 'videos' as const,
        billing: 'per_second' as const,
        resolutions: [...spec.resolutions],
        default_resolution: spec.defaultResolution,
        seconds: [...spec.seconds],
        default_seconds: spec.defaultSeconds,
        aspect_ratios: [...spec.aspects],
        default_aspect_ratio: spec.defaultAspect,
        image_required: spec.imageRequired,
        ref_limits: { ...spec.refLimits },
        credit_cost_by_resolution,
        credit_cost_matrix,
        credits_per_yuan: CREDITS_PER_YUAN,
        preset: LINGLU_DISCOUNT_PRESET,
      }
    }
    const spec = lingluModelSpec(model)
    const billing = lingluBillingUnit(model)
    const credit_cost_by_resolution: Record<string, number> = {}
    const credit_cost_matrix: Record<string, Record<number, number>> = {}
    for (const res of spec.resolutions) {
      if (billing === 'per_second') {
        credit_cost_by_resolution[res] = (
          apiPricing
            ? resolveApiInviteCreditCostPerSecond(model, res)
            : resolveLingluUserCreditCostPerSecond(model, res)
        ) || 0
        const byDur: Record<number, number> = {}
        for (const sec of spec.seconds) {
          byDur[sec] = apiPricing
            ? resolveApiInviteCreditCost(model, res, sec)
            : resolveLingluUserCreditCost(model, res, sec)
        }
        credit_cost_matrix[res] = byDur
      } else {
        const cost = apiPricing
          ? resolveApiInviteCreditCost(model, res)
          : resolveLingluUserCreditCost(model, res)
        credit_cost_by_resolution[res] = cost
        const byDur: Record<number, number> = {}
        for (const sec of spec.seconds) byDur[sec] = cost
        credit_cost_matrix[res] = byDur
      }
    }
    return {
      id: model,
      label: lingluVideoModelLabel(model),
      api: spec.api,
      billing,
      resolutions: [...spec.resolutions],
      default_resolution: spec.defaultResolution,
      seconds: [...spec.seconds],
      default_seconds: spec.defaultSeconds,
      aspect_ratios: [...spec.aspects],
      default_aspect_ratio: spec.defaultAspect,
      image_required: spec.imageRequired,
      ref_limits: { ...spec.refLimits },
      credit_cost_by_resolution,
      credit_cost_matrix,
      credits_per_yuan: CREDITS_PER_YUAN,
      preset: LINGLU_DISCOUNT_PRESET,
    }
  })
}

export function isOpenLingluModelAllowed(model: string): boolean {
  const normalized = normalizeLingluVideoModel(model)
  return listAllowedOpenModels().includes(normalized)
}

function asStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw.map((x) => String(x || '').trim()).filter(Boolean)
}

function contentRefsFromLingluBody(body: Record<string, unknown>) {
  const refs: Array<{ type: string; url: string }> = []
  for (const url of asStringList(body.image_urls ?? body.imageUrls)) {
    refs.push({ type: 'image', url })
  }
  for (const url of asStringList(body.video_urls ?? body.videoUrls)) {
    refs.push({ type: 'video', url })
  }
  for (const url of asStringList(body.audio_urls ?? body.audioUrls)) {
    refs.push({ type: 'audio', url })
  }
  const inputs = Array.isArray(body.inputs) ? body.inputs : []
  for (const item of inputs) {
    if (!item || typeof item !== 'object') continue
    const kind = String((item as any).kind || (item as any).type || '').toLowerCase()
    const url = String((item as any).url || '').trim()
    if (!url) continue
    if (kind === 'image' || kind === 'video' || kind === 'audio') {
      refs.push({ type: kind, url })
    }
  }
  return refs
}

/**
 * 把上游灵鹿风格请求体转成本站 /videos 提交体。
 */
export function mapLingluRequestToInternal(body: Record<string, unknown>): Record<string, unknown> {
  const modelRaw = String(body.model || '').trim()
  if (!modelRaw || !isLingluVideoModel(modelRaw)) {
    throw new Error('请指定本站已开通的 model（见 GET /v1/models）')
  }
  const model = normalizeLingluVideoModel(modelRaw)
  if (!isOpenLingluModelAllowed(model)) {
    throw new Error(`模型 ${model} 暂未对 Open API 开放`)
  }

  const configId = findLingluVideoConfigRow()?.id ?? null
  if (!configId) throw new Error('活动通道上游未配置，请联系管理员')

  const seconds = body.seconds != null
    ? Number(body.seconds)
    : (body.duration != null ? Number(body.duration) : undefined)
  const resolution = body.resolution != null
    ? String(body.resolution)
    : (body.size != null ? String(body.size) : undefined)
  const aspect = body.aspect_ratio != null
    ? String(body.aspect_ratio)
    : (body.aspectRatio != null ? String(body.aspectRatio) : undefined)

  const refs = contentRefsFromLingluBody(body)
  const imageUrls = refs.filter((r) => r.type === 'image').map((r) => r.url)
  const videoUrls = refs.filter((r) => r.type === 'video').map((r) => r.url)

  const isHappyWan = model === LINGLU_VIDEO_MODELS.HAPPYWAN
  const forward: Record<string, unknown> = {
    prompt: String(body.prompt || '').trim(),
    model,
    linglu: true,
    open_linglu_api: true,
    config_id: configId,
    resolution,
    aspect_ratio: aspect,
    duration: Number.isFinite(seconds as number) ? Math.round(seconds as number) : undefined,
    reference_image_urls: imageUrls,
    reference_video_urls: videoUrls,
    content_refs: refs,
  }
  if (isHappyWan) {
    forward.happywan_offer = true
    forward.channel = 'happywan'
    forward.special_offer = false
  } else {
    forward.special_offer = true
    forward.channel = 'special'
    forward.happywan_offer = false
  }
  return forward
}

export function serializeOpenLingluVideo(
  row: {
    id: number
    status?: string | null
    model?: string | null
    duration?: number | null
    resolution?: string | null
    aspectRatio?: string | null
    localPath?: string | null
    videoUrl?: string | null
    minioUrl?: string | null
    errorMsg?: string | null
    taskId?: string | null
    createdAt?: string | null
    updatedAt?: string | null
  },
) {
  const status = String(row.status || 'processing')
  const url = publicMediaUrl(row.localPath) || publicMediaUrl(row.videoUrl) || publicMediaUrl(row.minioUrl) || null
  const model = String(row.model || '')
  let api: 'videos' | 'media_tasks' = 'videos'
  try {
    if (isLingluVideoModel(model) && model !== HAPPYWAN_MODEL_ID) {
      api = lingluModelSpec(model).api
    }
  } catch { /* ignore */ }

  return {
    id: String(row.id),
    object: api === 'media_tasks' ? 'media.task' : 'video',
    model,
    status,
    progress: status === 'completed' ? 100 : (status === 'failed' || status === 'cancelled' ? 0 : null),
    seconds: row.duration ?? null,
    resolution: row.resolution ?? null,
    aspect_ratio: row.aspectRatio ?? null,
    url,
    video_url: url,
    task_id: row.taskId || null,
    error: row.errorMsg
      ? { message: row.errorMsg, code: status === 'failed' ? 'generation_failed' : 'error' }
      : null,
    created_at: row.createdAt || null,
    updated_at: row.updatedAt || null,
    preset: LINGLU_DISCOUNT_PRESET,
  }
}
