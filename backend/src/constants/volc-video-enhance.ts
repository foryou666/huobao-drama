/**
 * 火山官方 · 画质增强（大模型版 / 生成式）AI MediaKit
 * POST /api/v1/tools/enhance-video-generative
 */
export const VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PATH = '/api/v1/tools/enhance-video-generative'

/** video_upscale_jobs.instance_type */
export const VOLC_MEDIAKIT_ENHANCE_GENERATIVE_INSTANCE_TYPE = 'volc_mediakit_enhance_generative' as const
export const VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PROVIDER = 'volc_mediakit_enhance_generative'

export type VolcEnhanceResolution = '720p' | '1080p' | '2k'
export type VolcEnhanceBitrateLevel = 'low' | 'medium' | 'high'

export const VOLC_ENHANCE_RESOLUTIONS: VolcEnhanceResolution[] = ['720p', '1080p', '2k']
export const VOLC_ENHANCE_DEFAULT_RESOLUTION: VolcEnhanceResolution = '1080p'
export const VOLC_ENHANCE_DEFAULT_BITRATE: VolcEnhanceBitrateLevel = 'medium'

/** 与 SeedVR2 工具箱一致：单文件上限 */
export const VOLC_ENHANCE_MAX_DURATION_SEC = 180
export const VOLC_ENHANCE_MAX_FILE_BYTES = 500 * 1024 * 1024
export const VOLC_ENHANCE_MAX_FILES_PER_BATCH = 10

export type VideoUpscaleEngine = 'seedvr2' | 'volc_enhance'

export function resolveVideoUpscaleEngine(raw?: string | null): VideoUpscaleEngine {
  const v = String(raw || '').trim().toLowerCase()
  if (v === 'volc_enhance' || v === 'volc' || v === 'mediakit' || v === 'generative') {
    return 'volc_enhance'
  }
  return 'seedvr2'
}

export function resolveVolcEnhanceResolution(raw?: string | null): VolcEnhanceResolution {
  const v = String(raw || '').trim().toLowerCase()
  if (v === '720p' || v === '1080p' || v === '2k') return v
  return VOLC_ENHANCE_DEFAULT_RESOLUTION
}

/** 持久化分辨率：volc_mediakit_enhance_generative@1080p */
export function encodeVolcEnhanceInstanceType(resolution?: string | null): string {
  return `${VOLC_MEDIAKIT_ENHANCE_GENERATIVE_INSTANCE_TYPE}@${resolveVolcEnhanceResolution(resolution)}`
}

export function isVolcEnhanceGenerativeInstance(instanceType?: string | null): boolean {
  const v = String(instanceType || '').trim().toLowerCase()
  const base = VOLC_MEDIAKIT_ENHANCE_GENERATIVE_INSTANCE_TYPE
  return v === base || v.startsWith(`${base}@`)
}

export function parseVolcEnhanceResolutionFromInstance(instanceType?: string | null): VolcEnhanceResolution {
  const v = String(instanceType || '').trim().toLowerCase()
  const m = v.match(/@([a-z0-9]+)$/)
  return resolveVolcEnhanceResolution(m?.[1])
}
