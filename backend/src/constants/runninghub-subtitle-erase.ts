/**
 * RunningHub 视频去字幕
 * - 默认：火山精细版（模型 API）
 * - 备选：LTX2.3（AI 应用 API）
 */

/** LTX2.3 AI 应用 */
export const RUNNINGHUB_SUBTITLE_ERASE_WEBAPP_ID = '2082744190789840898'
export const RUNNINGHUB_SUBTITLE_ERASE_DOCS_URL =
  `https://www.runninghub.cn/call-api/api-detail/${RUNNINGHUB_SUBTITLE_ERASE_WEBAPP_ID}?apiType=4`

/** VHS_LoadVideo — LTX 官方 demo 仅此节点 */
export const RUNNINGHUB_SUBTITLE_ERASE_VIDEO_NODE = {
  nodeId: '5134',
  fieldName: 'video',
} as const

/** LTX 官方 demo 使用 plus（48G） */
export const RUNNINGHUB_SUBTITLE_ERASE_INSTANCE_TYPE = 'plus'
export const RUNNINGHUB_SUBTITLE_ERASE_PROVIDER = 'runninghub_subtitle_erase'

/**
 * 火山字幕擦除精细版（经 RunningHub 模型 API）
 * @see https://www.runninghub.cn/runninghub-api-doc-cn/api-465573719
 */
export const RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_PATH = '/openapi/v2/volc-subtitle-erase-pro/video'
export const RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_DOCS_URL =
  'https://www.runninghub.cn/runninghub-api-doc-cn/api-465573719'
export const RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_INSTANCE_TYPE = 'runninghub_volc_subtitle_erase_pro' as const
export const RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_PROVIDER = 'runninghub_volc_subtitle_erase_pro'

export type SubtitleEraseEngine = 'volc_pro' | 'ltx'
export type SubtitleEraseMode = 'subtitle' | 'text' | 'watermark' | 'both'
export type SubtitleEraseEncodeMode = 'quality' | 'size'

/** video_upscale_jobs 表：非通道8 卡片去字幕（RunningHub LTX2.3） */
export const VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE = 'runninghub_subtitle_erase' as const
/** video_upscale_jobs 表：卡片去字幕 · 火山精细版 */
export const VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE =
  RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_INSTANCE_TYPE

/** 通道卡片 RunningHub 去字幕 instance_type 集合（不含通道8橙星） */
export const VIDEO_UPSCALE_RH_SUBTITLE_ERASE_INSTANCE_TYPES = [
  VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE,
  VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE,
] as const

export function isVideoUpscaleRhSubtitleEraseInstance(instanceType?: string | null): boolean {
  const v = String(instanceType || '').trim().toLowerCase()
  return (VIDEO_UPSCALE_RH_SUBTITLE_ERASE_INSTANCE_TYPES as readonly string[]).includes(v)
}

export function resolveVideoUpscaleSubtitleEraseInstanceType(engine: SubtitleEraseEngine): string {
  return engine === 'volc_pro'
    ? VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE
    : VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE
}

export const SUBTITLE_ERASE_DEFAULT_ENGINE: SubtitleEraseEngine = 'volc_pro'
export const SUBTITLE_ERASE_MAX_FILES_PER_BATCH = 10
/** LTX 暂定 60 秒（过长易 OOM） */
export const SUBTITLE_ERASE_LTX_MAX_DURATION_SEC = 60
/** 火山精细版可更长；上限保守 10 分钟 */
export const SUBTITLE_ERASE_VOLC_MAX_DURATION_SEC = 600
/** @deprecated 用 resolveSubtitleEraseMaxDurationSec(engine) */
export const SUBTITLE_ERASE_MAX_DURATION_SEC = SUBTITLE_ERASE_LTX_MAX_DURATION_SEC
export const SUBTITLE_ERASE_MAX_FILE_BYTES = 500 * 1024 * 1024

export function resolveSubtitleEraseEngine(raw?: string | null): SubtitleEraseEngine {
  const v = String(raw || '').trim().toLowerCase()
  if (v === 'ltx' || v === 'ltx2.3' || v === 'ltx23' || v === 'runninghub_subtitle_erase') return 'ltx'
  if (
    v === 'volc_pro'
    || v === 'volc'
    || v === 'volcano'
    || v === 'pro'
    || v === RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_INSTANCE_TYPE
  ) {
    return 'volc_pro'
  }
  return SUBTITLE_ERASE_DEFAULT_ENGINE
}

export function resolveSubtitleEraseInstanceType(engine: SubtitleEraseEngine): string {
  return engine === 'ltx'
    ? RUNNINGHUB_SUBTITLE_ERASE_INSTANCE_TYPE
    : RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_INSTANCE_TYPE
}

export function resolveSubtitleEraseEngineFromInstanceType(instanceType?: string | null): SubtitleEraseEngine {
  const v = String(instanceType || '').trim()
  if (v === RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_INSTANCE_TYPE) return 'volc_pro'
  if (
    !v
    || v === RUNNINGHUB_SUBTITLE_ERASE_INSTANCE_TYPE
    || v === VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE
    || v === 'plus'
  ) {
    return 'ltx'
  }
  return resolveSubtitleEraseEngine(v)
}

export function resolveSubtitleEraseMaxDurationSec(engine: SubtitleEraseEngine): number {
  return engine === 'volc_pro' ? SUBTITLE_ERASE_VOLC_MAX_DURATION_SEC : SUBTITLE_ERASE_LTX_MAX_DURATION_SEC
}

export function resolveVolcEraseType(mode?: string | null): 'subtitle' | 'text' {
  const normalized = String(mode || 'subtitle').trim().toLowerCase()
  if (normalized === 'text' || normalized === 'watermark' || normalized === 'wm' || normalized === 'both' || normalized === 'all') {
    return 'text'
  }
  return 'subtitle'
}

export function resolveVolcEncodeMode(raw?: string | null): SubtitleEraseEncodeMode {
  const v = String(raw || '').trim().toLowerCase()
  return v === 'size' ? 'size' : 'quality'
}

/** LTX2.3 应用无模式开关，保留兼容 */
export function resolveSubtitleErasePrompt(_mode?: string | null): string {
  return ''
}

export function resolveSubtitleEraseModeFlag(mode?: string | null): boolean {
  const normalized = String(mode || 'subtitle').trim().toLowerCase()
  return normalized !== 'watermark' && normalized !== 'wm' && normalized !== 'false'
}
