import {
  COMFY_H3_ASPECT_RATIOS,
  COMFY_H3_DEFAULT_ASPECT_RATIO,
  COMFY_H3_DEFAULT_RESOLUTION,
  COMFY_H3_DURATION_DEFAULT,
  COMFY_H3_DURATION_OPTIONS,
  COMFY_H3_JOB_EXPIRE_MS,
  COMFY_H3_REF_LIMITS,
  COMFY_H3_RESOLUTIONS,
  COMFY_H3_VIDEO_MODEL,
  COMFY_H3_VIRTUAL_CONFIG_ID,
  comfyH3VideoCreditAction,
  comfyH3VideoModelLabel,
  isComfyH3VideoModel,
  resolveComfyH3UserCreditCost,
} from '../constants/comfy-h3.js'
import { getActionCost } from '../services/credits.js'

export function isComfyH3VideoRequest(body: Record<string, unknown>) {
  if (body.comfy_h3 === true || body.comfy_h3 === 1 || body.comfy_h3 === '1') return true
  if (body.comfyH3 === true || body.comfyH3 === 1 || body.comfyH3 === '1') return true
  return isComfyH3VideoModel(String(body.model || ''))
}

export function resolveComfyH3CreditAction(_model?: string | null) {
  return comfyH3VideoCreditAction()
}

export function getComfyH3VideoOptionsPayload() {
  const cost = getActionCost(comfyH3VideoCreditAction()) || resolveComfyH3UserCreditCost()
  const durationCost: Record<string, number> = {}
  for (const sec of COMFY_H3_DURATION_OPTIONS) durationCost[String(sec)] = cost
  return {
    config_id: COMFY_H3_VIRTUAL_CONFIG_ID,
    default_model: COMFY_H3_VIDEO_MODEL,
    expire_minutes: Math.round(COMFY_H3_JOB_EXPIRE_MS / 60000),
    models: [
      {
        id: COMFY_H3_VIDEO_MODEL,
        label: comfyH3VideoModelLabel(),
        credit_cost: cost,
        credit_cost_720p: cost,
        credit_cost_flat: cost,
        credit_cost_matrix: { '720p': durationCost },
        duration_min: COMFY_H3_DURATION_OPTIONS[0],
        duration_max: COMFY_H3_DURATION_OPTIONS[COMFY_H3_DURATION_OPTIONS.length - 1],
        duration_default: COMFY_H3_DURATION_DEFAULT,
        duration_options: [...COMFY_H3_DURATION_OPTIONS],
        ref_limits: { ...COMFY_H3_REF_LIMITS },
        resolutions: [...COMFY_H3_RESOLUTIONS],
        default_resolution: COMFY_H3_DEFAULT_RESOLUTION,
        default_option: true,
        description: `H3 · ${cost} 积分/条 · 5–15 秒 · 参考 ${COMFY_H3_REF_LIMITS.images}图/${COMFY_H3_REF_LIMITS.videos}视频/${COMFY_H3_REF_LIMITS.audios}音频`,
      },
    ],
    aspect_ratios: [...COMFY_H3_ASPECT_RATIOS],
    default_aspect_ratio: COMFY_H3_DEFAULT_ASPECT_RATIO,
    resolutions: [...COMFY_H3_RESOLUTIONS],
    default_resolution: COMFY_H3_DEFAULT_RESOLUTION,
    ref_limits: { ...COMFY_H3_REF_LIMITS },
    duration_options: [...COMFY_H3_DURATION_OPTIONS],
  }
}
