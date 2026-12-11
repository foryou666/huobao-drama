/**
 * 复刻出片：固定 MCP 通道4（即梦），与网页「生成视频(新)」统一上游解耦
 * 固定 S 2.5 Flash · 480p（禁止 S 2.0 Fast）；超长本机多段≤30s + 剪映拼
 */
import {
  OFFICIAL_CHANNEL2_DEFAULT_MODEL,
  OFFICIAL_CHANNEL2_STANDARD_MODEL,
  OFFICIAL_CHANNEL2_V25_MODEL,
  resolveOfficialChannel2Model,
  resolveOfficialChannel2Resolution,
  SEEDANCE_RESOLUTIONS,
} from '../constants/seedance.js'
import {
  JIMENG_ENABLED_VIDEO_MODELS,
  JIMENG_VIDEO_MODELS,
  isJimengSeedance25BillingModel,
  jimengVideoDurationBounds,
  jimengVideoModelLabel,
  normalizeJimengVideoResolution,
  resolveJimengSubmitModel,
} from '../constants/jimeng-web.js'
import {
  isXyqSeedance25FlashModel,
  isXyqSeedance25Model,
  xyqVideoDurationBounds,
} from '../constants/xyq-web.js'
import {
  MID_REMAKE_MAX_SEC,
  SHORT_REMAKE_MAX_SEC,
  type RemakePipeline,
} from './viral-remake.js'

/** 是否为可挂参直出约 30s 的 2.5 / Flash 模型 */
export function isRemakeMidDurationModel(model?: string | null): boolean {
  const id = String(model || '')
  if (isJimengSeedance25BillingModel(id)) return true
  if (isXyqSeedance25Model(id) || isXyqSeedance25FlashModel(id)) return true
  if (/2\.5|2_5|seedance25/i.test(id)) return true
  return false
}

export function remakeHangMaxSecForModel(model?: string | null): number {
  return isRemakeMidDurationModel(model) ? MID_REMAKE_MAX_SEC : SHORT_REMAKE_MAX_SEC
}

/** 当前上游通道里的 S 2.5 Flash；没有则 null（约 30s 复刻硬依赖） */
export function remakeFlashModelId(): string | null {
  const opts = getRemakeUpstreamOptions()
  const flash = opts.models.find((m) => /flash/i.test(m.label) || /flash/i.test(m.id))
  return flash?.id || null
}

/** 是否普通 S 2.5（非 Flash） */
export function isRemakePlainSeedance25(model?: string | null): boolean {
  const id = String(model || '')
  if (!id) return false
  if (/flash/i.test(id)) return false
  return /2\.5|2_5|seedance25|seedance_2_5/i.test(id)
}

/**
 * 复刻一律 S 2.5 Flash（禁止 Fast / 普通 2.5）。
 */
export function remakeDefaultModelForPipeline(_pipeline?: RemakePipeline): string {
  const flash = remakeFlashModelId()
  if (!flash) {
    throw new Error('复刻必须使用 S 2.5 Flash，当前上游通道未开放 Flash，请切换到通道4/5')
  }
  return flash
}

/** 复刻强制 Flash，忽略传入的 Fast / 普通 2.5 */
export function enforceRemakeModelForPipeline(
  _pipeline?: RemakePipeline,
  _model?: string | null,
): string {
  return remakeDefaultModelForPipeline('mid_ref')
}
import {
  SPARK_HUB_VIDEO_MODELS,
  normalizeSparkHubDuration,
  normalizeSparkHubResolution,
  normalizeSparkHubVideoModel,
  sparkHubResolutionsForModel,
  sparkHubVideoModelLabel,
} from '../constants/spark-hub.js'
import {
  XYQ_ENABLED_VIDEO_MODELS,
  XYQ_VIDEO_MODELS,
  normalizeXyqResolution,
  xyqVideoModelLabel,
} from '../constants/xyq-web.js'
import { getMcpVideoUpstreamChannel } from '../constants/mcp-video.js'
import {
  assertSparkHubApiKey,
  findSparkHubVideoConfigRow,
} from '../utils/spark-hub-video-options.js'
import { getConfigById } from './ai.js'
import { assertJimengSessionConfigured } from '../utils/jimeng-web-video-options.js'
import { assertXyqSessionConfigured } from '../utils/xyq-web-video-options.js'
import { findOfficialVolcengineConfigForModel } from '../utils/official-volcengine-video.js'

export const REMAKE_DEFAULT_RESOLUTION = '480p'

export type RemakeModelOption = {
  id: string
  label: string
  default?: boolean
}

export type RemakeUpstreamOptions = {
  channel_id: string
  channel_label: string
  mode: string
  provider: string
  default_model: string
  default_resolution: string
  models: RemakeModelOption[]
  resolutions_by_model: Record<string, string[]>
  ask_text: string
}

export type RemakeResolvedChoice = {
  channel_id: string
  mode: string
  provider: string | undefined
  model: string
  resolution: string
  model_label: string
  configId?: number
}

function sparkDefaultModel() {
  return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST
}

function jimengDefaultModel() {
  return JIMENG_VIDEO_MODELS.SEEDANCE_2_0_FAST
}

function xyqDefaultModel() {
  return XYQ_VIDEO_MODELS.FAST_VIP
}

function resolutionsForJimeng(model: string): string[] {
  if (
    model === JIMENG_VIDEO_MODELS.SEEDANCE_2_5
    || model === JIMENG_VIDEO_MODELS.SEEDANCE_2_5_FLASH
  ) {
    return model === JIMENG_VIDEO_MODELS.SEEDANCE_2_5_FLASH
      ? ['480p', '720p']
      : ['480p', '720p', '1080p']
  }
  // 2.0 档上游 benefit 固定，仍给出 480p/720p 供用户确认观感档位
  return ['480p', '720p']
}

function buildAskText(opts: Omit<RemakeUpstreamOptions, 'ask_text'>): string {
  const modelLines = opts.models.map((m, i) => {
    const mark = m.default || m.id === opts.default_model ? '（默认）' : ''
    return `- ${i + 1}. ${m.label}${mark}`
  })
  const resForDefault = opts.resolutions_by_model[opts.default_model] || [opts.default_resolution]
  const resLines = resForDefault.map((r) => `- ${r}${r === opts.default_resolution ? '（默认）' : ''}`)
  return [
    `当前复刻通道：${opts.channel_label}。请确认模型与分辨率后再出片：`,
    '',
    '模型：',
    ...modelLines,
    '',
    '分辨率：',
    ...resLines,
    '',
    `直接回复「确认」用 S 2.5 Flash · ${opts.default_resolution}（复刻固定此档，不用 Fast）。`,
  ].join('\n')
}

/** 复刻通道选项：默认强制 Flash · 480p；模型列表仍可展示，提交时再强制 */
function withRemakeFlashDefaults(base: Omit<RemakeUpstreamOptions, 'ask_text'>): RemakeUpstreamOptions {
  const flash = base.models.find((m) => /flash/i.test(m.label) || /flash/i.test(m.id))
  const default_model = flash?.id || base.default_model
  const models = base.models.map((m) => ({
    ...m,
    default: m.id === default_model,
  }))
  const next = {
    ...base,
    default_model,
    default_resolution: REMAKE_DEFAULT_RESOLUTION,
    models,
  }
  return { ...next, ask_text: buildAskText(next) }
}

export function getRemakeUpstreamOptions(): RemakeUpstreamOptions {
  const ch = getMcpVideoUpstreamChannel()

  if (ch.mode === 'jimeng') {
    const models: RemakeModelOption[] = JIMENG_ENABLED_VIDEO_MODELS.map((id) => ({
      id,
      label: jimengVideoModelLabel(id).replace(/VIP/g, '').replace(/Seedance/g, 'S').replace(/\s+/g, ' ').trim()
        || id,
      default: id === jimengDefaultModel(),
    }))
    // 展示名统一成 S 2.0 Fast 等
    for (const m of models) {
      if (m.id === JIMENG_VIDEO_MODELS.SEEDANCE_2_0_FAST) m.label = 'S 2.0 Fast'
      if (m.id === JIMENG_VIDEO_MODELS.SEEDANCE_2_0) m.label = 'S 2.0'
      if (m.id === JIMENG_VIDEO_MODELS.SEEDANCE_2_5) m.label = 'S 2.5'
      if (m.id === JIMENG_VIDEO_MODELS.SEEDANCE_2_5_FLASH) m.label = 'S 2.5 Flash'
    }
    const resolutions_by_model: Record<string, string[]> = {}
    for (const m of models) resolutions_by_model[m.id] = resolutionsForJimeng(m.id)
    const base = {
      channel_id: ch.id,
      channel_label: ch.label,
      mode: ch.mode,
      provider: ch.provider,
      default_model: jimengDefaultModel(),
      default_resolution: REMAKE_DEFAULT_RESOLUTION,
      models,
      resolutions_by_model,
    }
    return withRemakeFlashDefaults(base)
  }

  if (ch.mode === 'xyq') {
    const models: RemakeModelOption[] = XYQ_ENABLED_VIDEO_MODELS.map((id) => ({
      id,
      label: id === XYQ_VIDEO_MODELS.FAST_VIP
        ? 'S 2.0 Fast'
        : id === XYQ_VIDEO_MODELS.VIP
          ? 'S 2.0'
          : id === XYQ_VIDEO_MODELS.SEEDANCE_2_5
            ? 'S 2.5'
            : id === XYQ_VIDEO_MODELS.SEEDANCE_2_5_FLASH
              ? 'S 2.5 Flash'
              : xyqVideoModelLabel(id),
      default: id === xyqDefaultModel(),
    }))
    const resolutions_by_model: Record<string, string[]> = {}
    for (const m of models) resolutions_by_model[m.id] = ['480p', '720p', '1080p']
    const base = {
      channel_id: ch.id,
      channel_label: ch.label,
      mode: ch.mode,
      provider: ch.provider,
      default_model: xyqDefaultModel(),
      default_resolution: REMAKE_DEFAULT_RESOLUTION,
      models,
      resolutions_by_model,
    }
    return withRemakeFlashDefaults(base)
  }

  if (ch.mode === 'official') {
    const models: RemakeModelOption[] = [
      { id: OFFICIAL_CHANNEL2_DEFAULT_MODEL, label: 'S 2.0 Fast', default: true },
      { id: OFFICIAL_CHANNEL2_STANDARD_MODEL, label: 'S 2.0' },
      { id: OFFICIAL_CHANNEL2_V25_MODEL, label: 'S 2.5' },
    ]
    const resolutions_by_model: Record<string, string[]> = {}
    for (const m of models) {
      resolutions_by_model[m.id] = [SEEDANCE_RESOLUTIONS.P480, SEEDANCE_RESOLUTIONS.P720]
    }
    const base = {
      channel_id: ch.id,
      channel_label: ch.label,
      mode: ch.mode,
      provider: ch.provider,
      default_model: OFFICIAL_CHANNEL2_DEFAULT_MODEL,
      default_resolution: REMAKE_DEFAULT_RESOLUTION,
      models,
      resolutions_by_model,
    }
    return withRemakeFlashDefaults(base)
  }

  // spark_hub / 默认通道10
  const sparkModels = [
    SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST,
    SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0,
    SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5,
  ]
  const models: RemakeModelOption[] = sparkModels.map((id) => ({
    id,
    label: sparkHubVideoModelLabel(id),
    default: id === sparkDefaultModel(),
  }))
  const resolutions_by_model: Record<string, string[]> = {}
  for (const id of sparkModels) {
    resolutions_by_model[id] = [...sparkHubResolutionsForModel(id)]
  }
  const base = {
    channel_id: ch.id,
    channel_label: ch.label,
    mode: ch.mode,
    provider: ch.provider,
    default_model: sparkDefaultModel(),
    default_resolution: REMAKE_DEFAULT_RESOLUTION,
    models,
    resolutions_by_model,
  }
  return withRemakeFlashDefaults(base)
}

/** 从自然语言解析复刻模型/分辨率；复刻固定 Flash·480p，「确认」即可 */
export function parseRemakeModelResolutionFromText(
  text: string,
  options = getRemakeUpstreamOptions(),
  _pipeline?: RemakePipeline,
): { model: string; resolution: string; confirmed: boolean } | null {
  const raw = String(text || '').trim()
  if (!raw) return null

  const confirmOnly = /^(确认|好的|可以|就这个|默认|开始|提交|出片|开干)([。.!！\s]*)$/i.test(raw)
    || /用默认|按默认|确认默认/.test(raw)
  const mentionsRemakeChoice = /flash|2\.5|2\.0|fast|480|720|1080|确认|默认|模型|分辨率/i.test(raw)
  if (!confirmOnly && !mentionsRemakeChoice) return null

  const model = enforceRemakeModelForPipeline('mid_ref')
  return {
    model,
    resolution: REMAKE_DEFAULT_RESOLUTION,
    confirmed: true,
  }
}

export function resolveRemakeChoice(
  model?: string | null,
  resolution?: string | null,
): RemakeResolvedChoice {
  const options = getRemakeUpstreamOptions()
  const ch = getMcpVideoUpstreamChannel()
  // 复刻硬锁：S 2.5 Flash · 480p（忽略 Fast / 其它分辨率）
  let modelId = enforceRemakeModelForPipeline('mid_ref', model)
  if (!options.models.some((m) => m.id === modelId)) {
    modelId = options.default_model
  }
  let res = REMAKE_DEFAULT_RESOLUTION
  void resolution

  if (ch.mode === 'jimeng') {
    modelId = resolveJimengSubmitModel(modelId)
    const jimengRes = normalizeJimengVideoResolution(res, modelId)
    return {
      channel_id: ch.id,
      mode: ch.mode,
      provider: 'jimeng_web',
      model: modelId,
      resolution: jimengRes || res,
      model_label: options.models.find((m) => m.id === modelId)?.label || jimengVideoModelLabel(modelId),
    }
  }

  if (ch.mode === 'xyq') {
    return {
      channel_id: ch.id,
      mode: ch.mode,
      provider: 'xyq_web',
      model: modelId,
      resolution: normalizeXyqResolution(res),
      model_label: options.models.find((m) => m.id === modelId)?.label || xyqVideoModelLabel(modelId),
    }
  }

  if (ch.mode === 'official') {
    modelId = resolveOfficialChannel2Model(modelId)
    const officialRes = resolveOfficialChannel2Resolution(res, null, null, modelId)
    const officialCfg = findOfficialVolcengineConfigForModel(modelId)
    return {
      channel_id: ch.id,
      mode: ch.mode,
      provider: undefined,
      model: modelId,
      resolution: officialRes,
      model_label: options.models.find((m) => m.id === modelId)?.label || 'S 2.0 Fast',
      configId: officialCfg?.id,
    }
  }

  // spark_hub
  modelId = normalizeSparkHubVideoModel(modelId)
  const row = findSparkHubVideoConfigRow()
  if (row) {
    const config = getConfigById(row.id, { includeInactive: true })
    assertSparkHubApiKey(config)
  }
  return {
    channel_id: ch.id,
    mode: ch.mode,
    provider: undefined,
    model: modelId,
    resolution: normalizeSparkHubResolution(res, modelId),
    model_label: sparkHubVideoModelLabel(modelId),
    configId: row?.id,
  }
}

/** 提交前校验会话/密钥是否就绪 */
export function assertRemakeUpstreamReady(choice = resolveRemakeChoice()) {
  if (choice.mode === 'jimeng') {
    assertJimengSessionConfigured()
    return
  }
  if (choice.mode === 'xyq') {
    assertXyqSessionConfigured()
    return
  }
  if (choice.mode === 'spark_hub' || choice.channel_id === '10') {
    const row = findSparkHubVideoConfigRow()
    if (!row) throw new Error('服务暂不可用，请稍后重试')
    assertSparkHubApiKey(getConfigById(row.id, { includeInactive: true }))
  }
}

export function normalizeRemakeDuration(durationSec: number, model: string): number {
  const ch = getMcpVideoUpstreamChannel()
  const sec = Math.round(Number(durationSec) || 10)
  if (ch.mode === 'spark_hub') {
    return normalizeSparkHubDuration(sec, model)
  }
  if (ch.mode === 'jimeng') {
    const { min, max } = jimengVideoDurationBounds(model)
    return Math.min(max, Math.max(min, sec))
  }
  if (ch.mode === 'xyq') {
    const { min, max } = xyqVideoDurationBounds(model)
    return Math.min(max, Math.max(min, sec))
  }
  // 官方等：2.5 可到 30s，其余 15s
  const max = isRemakeMidDurationModel(model) ? MID_REMAKE_MAX_SEC : SHORT_REMAKE_MAX_SEC
  return Math.min(max, Math.max(4, sec))
}
