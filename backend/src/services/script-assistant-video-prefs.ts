/**
 * 剧本助手出视频：参数选项（无价格）+ 用户上次参数
 */
import { desc, eq, isNull, and } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import {
  OFFICIAL_CHANNEL2_DEFAULT_MODEL,
  OFFICIAL_CHANNEL2_RESOLUTION_CHOICES,
  OFFICIAL_CHANNEL2_STANDARD_MODEL,
  OFFICIAL_CHANNEL2_V25_MODEL,
  OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
} from '../constants/seedance.js'
import {
  JIMENG_ASPECT_RATIOS,
  JIMENG_DEFAULT_ASPECT_RATIO,
  JIMENG_DEFAULT_VIDEO_MODEL,
  JIMENG_SEEDANCE_2_5_DEFAULT_RESOLUTION,
} from '../constants/jimeng-web.js'
import {
  SPARK_HUB_DEFAULT_ASPECT_RATIO,
  SPARK_HUB_DEFAULT_RESOLUTION,
  SPARK_HUB_DEFAULT_VIDEO_MODEL,
  sparkHubVideoModelLabel,
} from '../constants/spark-hub.js'
import { getStudioUnifiedUpstreamChannel } from './studio-unified-upstream.js'
import { listJimengVideoModelOptions } from '../utils/jimeng-web-video-options.js'
import { listSparkHubModelOptions } from '../utils/spark-hub-video-options.js'
import { listXyqVideoModelOptions } from '../utils/xyq-web-video-options.js'

export type ScriptAssistantVideoModelOption = {
  id: string
  label: string
  resolutions: string[]
  default_resolution: string
  duration_min: number
  duration_max: number
  duration_default: number
}

export type ScriptAssistantVideoGeneratePrefs = {
  channel_id: string
  channel_label: string
  models: ScriptAssistantVideoModelOption[]
  aspect_ratios: Array<{ id: string; label: string }>
  default_model: string
  default_aspect_ratio: string
  default_resolution: string
  default_duration: number
  last: {
    model: string | null
    aspect_ratio: string | null
    resolution: string | null
    duration: number | null
  } | null
  /** 已按「上次优先 → 通道默认」解析好的预填值 */
  selected: {
    model: string
    aspect_ratio: string
    resolution: string
    duration: number
  }
}

function aspectChoices(ids: string[]): Array<{ id: string; label: string }> {
  const labels: Record<string, string> = {
    '9:16': '竖屏 9:16',
    '16:9': '横屏 16:9',
    '1:1': '方形 1:1',
    '3:4': '竖幅 3:4',
    '4:3': '横幅 4:3',
    adaptive: '自适应',
  }
  const preferred = ['9:16', '16:9']
  const ordered = [
    ...preferred.filter((id) => ids.includes(id)),
    ...ids.filter((id) => !preferred.includes(id)),
  ]
  return ordered.map((id) => ({ id, label: labels[id] || id }))
}

function officialModels(): ScriptAssistantVideoModelOption[] {
  const res = [...OFFICIAL_CHANNEL2_RESOLUTION_CHOICES]
  return [
    {
      id: OFFICIAL_CHANNEL2_V25_MODEL,
      label: 'S 2.5',
      resolutions: res,
      default_resolution: OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
      duration_min: 4,
      duration_max: 15,
      duration_default: 15,
    },
    {
      id: OFFICIAL_CHANNEL2_DEFAULT_MODEL,
      label: 'S 2.0 Fast',
      resolutions: res,
      default_resolution: OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
      duration_min: 4,
      duration_max: 15,
      duration_default: 15,
    },
    {
      id: OFFICIAL_CHANNEL2_STANDARD_MODEL,
      label: 'S 2.0',
      resolutions: res,
      default_resolution: OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
      duration_min: 4,
      duration_max: 15,
      duration_default: 15,
    },
  ]
}

function modelsForChannel(channelId: string): {
  models: ScriptAssistantVideoModelOption[]
  aspect_ratios: string[]
  default_model: string
  default_aspect_ratio: string
  default_resolution: string
  default_duration: number
} {
  if (channelId === '2') {
    const models = officialModels()
    return {
      models,
      aspect_ratios: ['9:16', '16:9'],
      default_model: models[0]?.id || OFFICIAL_CHANNEL2_V25_MODEL,
      default_aspect_ratio: '9:16',
      default_resolution: OFFICIAL_CHANNEL2_LOCKED_RESOLUTION,
      default_duration: 15,
    }
  }
  if (channelId === '5') {
    const models = listXyqVideoModelOptions().map((m) => ({
      id: m.id,
      label: m.label,
      resolutions: ['480p', '720p'],
      default_resolution: '720p',
      duration_min: Number(m.duration_min) || 4,
      duration_max: Number(m.duration_max) || 15,
      duration_default: Number(m.duration_default) || 15,
    }))
    return {
      models,
      aspect_ratios: ['9:16', '16:9'],
      default_model: models[0]?.id || '',
      default_aspect_ratio: '9:16',
      default_resolution: '720p',
      default_duration: 15,
    }
  }
  if (channelId === '10') {
    const models = listSparkHubModelOptions().map((m) => ({
      id: m.id,
      label: sparkHubVideoModelLabel(m.id) || m.label,
      resolutions: [...(m.resolutions || ['480p', '720p'])],
      default_resolution: String(m.default_resolution || SPARK_HUB_DEFAULT_RESOLUTION),
      duration_min: Number(m.duration_min) || 4,
      duration_max: Math.min(15, Number(m.duration_max) || 15),
      duration_default: 15,
    }))
    return {
      models,
      aspect_ratios: ['9:16', '16:9'],
      default_model: SPARK_HUB_DEFAULT_VIDEO_MODEL,
      default_aspect_ratio: SPARK_HUB_DEFAULT_ASPECT_RATIO,
      default_resolution: SPARK_HUB_DEFAULT_RESOLUTION,
      default_duration: 15,
    }
  }
  // 通道4 即梦
  const models = listJimengVideoModelOptions().map((m) => ({
    id: m.id,
    label: m.label,
    resolutions: [...((m as any).resolutions || ['720p'])],
    default_resolution: String((m as any).default_resolution || JIMENG_SEEDANCE_2_5_DEFAULT_RESOLUTION),
    duration_min: Number(m.duration_min) || 4,
    duration_max: Math.min(15, Number(m.duration_max) || 15),
    duration_default: 15,
  }))
  return {
    models,
    aspect_ratios: [...JIMENG_ASPECT_RATIOS],
    default_model: JIMENG_DEFAULT_VIDEO_MODEL,
    default_aspect_ratio: JIMENG_DEFAULT_ASPECT_RATIO,
    default_resolution: JIMENG_SEEDANCE_2_5_DEFAULT_RESOLUTION,
    default_duration: 15,
  }
}

function loadUserLastVideoParams(userId: number) {
  if (!Number.isFinite(userId) || userId <= 0) return null
  const row = db
    .select({
      model: schema.videoGenerations.model,
      aspectRatio: schema.videoGenerations.aspectRatio,
      resolution: schema.videoGenerations.resolution,
      duration: schema.videoGenerations.duration,
      provider: schema.videoGenerations.provider,
    })
    .from(schema.videoGenerations)
    .where(and(eq(schema.videoGenerations.userId, userId), isNull(schema.videoGenerations.deletedAt)))
    .orderBy(desc(schema.videoGenerations.id))
    .limit(1)
    .all()[0]
  if (!row) return null
  return {
    model: String(row.model || '').trim() || null,
    aspect_ratio: String(row.aspectRatio || '').trim() || null,
    resolution: String(row.resolution || '').trim() || null,
    duration: Number(row.duration) > 0 ? Math.floor(Number(row.duration)) : null,
    provider: String(row.provider || '').trim() || null,
  }
}

function pickSelected(
  models: ScriptAssistantVideoModelOption[],
  aspectIds: string[],
  defaults: {
    model: string
    aspect_ratio: string
    resolution: string
    duration: number
  },
  last: ReturnType<typeof loadUserLastVideoParams>,
) {
  const modelIds = new Set(models.map((m) => m.id))
  let model = defaults.model
  if (last?.model && modelIds.has(last.model)) model = last.model
  else if (!modelIds.has(model) && models[0]) model = models[0].id

  const modelOpt = models.find((m) => m.id === model) || models[0]
  const resAllowed = modelOpt?.resolutions?.length ? modelOpt.resolutions : [defaults.resolution]
  let resolution = defaults.resolution
  if (last?.resolution && resAllowed.includes(last.resolution)) resolution = last.resolution
  else if (!resAllowed.includes(resolution)) {
    resolution = modelOpt?.default_resolution && resAllowed.includes(modelOpt.default_resolution)
      ? modelOpt.default_resolution
      : (resAllowed[0] || defaults.resolution)
  }

  let aspect_ratio = defaults.aspect_ratio
  if (last?.aspect_ratio && aspectIds.includes(last.aspect_ratio)) aspect_ratio = last.aspect_ratio
  else if (!aspectIds.includes(aspect_ratio)) aspect_ratio = aspectIds[0] || '9:16'

  let duration = defaults.duration
  if (last?.duration && last.duration >= 4 && last.duration <= 15) duration = last.duration
  const maxDur = modelOpt?.duration_max || 15
  const minDur = modelOpt?.duration_min || 4
  duration = Math.min(maxDur, Math.max(minDur, duration))

  return { model, aspect_ratio, resolution, duration }
}

export function getScriptAssistantVideoGeneratePrefs(userId: number): ScriptAssistantVideoGeneratePrefs {
  const channel = getStudioUnifiedUpstreamChannel()
  const pack = modelsForChannel(channel.id)
  const last = loadUserLastVideoParams(userId)
  const selected = pickSelected(
    pack.models,
    pack.aspect_ratios,
    {
      model: pack.default_model,
      aspect_ratio: pack.default_aspect_ratio,
      resolution: pack.default_resolution,
      duration: pack.default_duration,
    },
    last,
  )
  return {
    channel_id: channel.id,
    channel_label: channel.label,
    models: pack.models,
    aspect_ratios: aspectChoices(pack.aspect_ratios),
    default_model: pack.default_model,
    default_aspect_ratio: pack.default_aspect_ratio,
    default_resolution: pack.default_resolution,
    default_duration: pack.default_duration,
    last: last
      ? {
          model: last.model,
          aspect_ratio: last.aspect_ratio,
          resolution: last.resolution,
          duration: last.duration,
        }
      : null,
    selected,
  }
}

export function normalizeScriptAssistantVideoOverrides(
  raw: unknown,
  userId: number,
): { model: string; aspect_ratio: string; resolution: string; duration: number } {
  const prefs = getScriptAssistantVideoGeneratePrefs(userId)
  const body = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {}
  const modelIds = new Set(prefs.models.map((m) => m.id))
  let model = String(body.model || '').trim()
  if (!modelIds.has(model)) model = prefs.selected.model

  const modelOpt = prefs.models.find((m) => m.id === model) || prefs.models[0]
  const aspectIds = new Set(prefs.aspect_ratios.map((a) => a.id))
  let aspect_ratio = String(body.aspect_ratio || '').trim()
  if (!aspectIds.has(aspect_ratio)) aspect_ratio = prefs.selected.aspect_ratio

  const resAllowed = modelOpt?.resolutions || [prefs.selected.resolution]
  let resolution = String(body.resolution || '').trim()
  if (!resAllowed.includes(resolution)) {
    resolution = resAllowed.includes(prefs.selected.resolution)
      ? prefs.selected.resolution
      : (modelOpt?.default_resolution || resAllowed[0] || prefs.selected.resolution)
  }

  let duration = Number(body.duration)
  if (!Number.isFinite(duration) || duration <= 0) duration = prefs.selected.duration
  const maxDur = modelOpt?.duration_max || 15
  const minDur = modelOpt?.duration_min || 4
  duration = Math.min(maxDur, Math.max(minDur, Math.floor(duration)))

  return { model, aspect_ratio, resolution, duration }
}
