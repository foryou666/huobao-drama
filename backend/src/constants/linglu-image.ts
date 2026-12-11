/**
 * 灵鹿图片（linglulink.com）· GPT Image 2.6 Sunburst 特价
 * 本站展示名 Image 2.6 Sunburst；上游 gpt-image-2.6-sunburst + preset=discount。
 * 本站价：1K 28 / 2K 38 / 4K 48 积分。
 */

import { LINGLU_DEFAULT_BASE_URL, LINGLU_DISCOUNT_PRESET, LINGLU_PROVIDER } from './linglu.js'
import type { AIConfig } from '../services/adapters/types.js'

/** 本站工作台模型 id（对外展示 Image 2.6 Sunburst） */
export const LINGLU_IMAGE_STUDIO_MODEL_25 = 'image-2.6-sunburst'
/** @deprecated 旧本站 id，仍作别名 */
export const LINGLU_IMAGE_STUDIO_MODEL_25_LEGACY = 'image2.5'
/** 活动通道当前上游图片模型 · GPT Image 2.6 Sunburst 特价 */
export const LINGLU_IMAGE_UPSTREAM_26_SUNBURST = 'gpt-image-2.6-sunburst'
export const LINGLU_IMAGE_UPSTREAM_25 = LINGLU_IMAGE_UPSTREAM_26_SUNBURST
/** 兼容旧上游名 */
export const LINGLU_IMAGE_UPSTREAM_26_FLARE = 'gpt-image-2.6-flare'
export const LINGLU_IMAGE_UPSTREAM_25_LEGACY = 'gpt-image-2.5-flare'

export const LINGLU_IMAGE25_CREDIT_COST = 28
export const LINGLU_IMAGE25_CREDIT_COST_2K = 38
export const LINGLU_IMAGE25_CREDIT_COST_4K = 48
/** @deprecated 旧命名，等同 LINGLU_IMAGE25_CREDIT_COST */
export const LINGLU_IMAGE_25_CREDIT_COST = LINGLU_IMAGE25_CREDIT_COST
export const LINGLU_IMAGE_25_CREDIT_COST_2K = LINGLU_IMAGE25_CREDIT_COST_2K
export const LINGLU_IMAGE_25_CREDIT_COST_4K = LINGLU_IMAGE25_CREDIT_COST_4K
export const LINGLU_IMAGE_STUDIO_LABEL_25 = 'Image 2.6 Sunburst'

export const LINGLU_IMAGE_RESOLUTIONS = ['1k', '2k', '4k'] as const
export type LingluImageResolution = typeof LINGLU_IMAGE_RESOLUTIONS[number]
export const LINGLU_IMAGE_DEFAULT_RESOLUTION: LingluImageResolution = '1k'

/** 已探测可通的上游尺寸（勿发 1920x1080） */
export const LINGLU_IMAGE_SIZE_16_9_1K = '1536x1024'
export const LINGLU_IMAGE_SIZE_9_16_1K = '1024x1536'
export const LINGLU_IMAGE_SIZE_1_1_1K = '1024x1024'
export const LINGLU_IMAGE_SIZE_16_9_2K = '2048x1152'
export const LINGLU_IMAGE_SIZE_9_16_2K = '1152x2048'
export const LINGLU_IMAGE_SIZE_1_1_2K = '2048x2048'
export const LINGLU_IMAGE_SIZE_16_9_4K = '3840x2160'
export const LINGLU_IMAGE_SIZE_9_16_4K = '2160x3840'
/** 4K 正方形：2880x2880 可通（4096 不行） */
export const LINGLU_IMAGE_SIZE_1_1_4K = '2880x2880'

const STUDIO_TO_UPSTREAM: Record<string, string> = {
  [LINGLU_IMAGE_STUDIO_MODEL_25]: LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  [LINGLU_IMAGE_STUDIO_MODEL_25_LEGACY]: LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  [LINGLU_IMAGE_UPSTREAM_26_SUNBURST]: LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  [LINGLU_IMAGE_UPSTREAM_26_FLARE]: LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  [LINGLU_IMAGE_UPSTREAM_25_LEGACY]: LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  'gpt-image-2.6-sunburst': LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  'gpt-image-2.6-flare': LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  'gpt-image-2.5-flare': LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  'gpt-image-2.5-sunburst': LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  'image2.5': LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
  'image2.6': LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
}

export function isLingluStudioImageModel(model?: string | null): boolean {
  const id = String(model || '').trim().toLowerCase()
  return id === LINGLU_IMAGE_STUDIO_MODEL_25
    || id === LINGLU_IMAGE_STUDIO_MODEL_25_LEGACY
    || id === LINGLU_IMAGE_UPSTREAM_26_SUNBURST
    || id === LINGLU_IMAGE_UPSTREAM_26_FLARE
    || id === LINGLU_IMAGE_UPSTREAM_25_LEGACY
    || id === 'gpt-image-2.6-sunburst'
    || id === 'gpt-image-2.6-flare'
    || id === 'gpt-image-2.5-flare'
    || id === 'gpt-image-2.5-sunburst'
    || id === 'image2.5'
    || id === 'image2.6'
}

export function lingluUpstreamImageModel(model?: string | null): string {
  const id = String(model || '').trim()
  if (!id) return LINGLU_IMAGE_UPSTREAM_26_SUNBURST
  return STUDIO_TO_UPSTREAM[id] || STUDIO_TO_UPSTREAM[id.toLowerCase()] || LINGLU_IMAGE_UPSTREAM_26_SUNBURST
}

export function lingluImageOfferPreset(): string {
  return LINGLU_DISCOUNT_PRESET
}

export function parseLingluImageResolution(raw?: string | null): LingluImageResolution | null {
  const value = String(raw || '').trim().toLowerCase()
  if (value === '1k' || value === '2k' || value === '4k') return value
  return null
}

export function resolveLingluImageAspect(raw?: string | null): '16:9' | '9:16' | '1:1' {
  const v = String(raw || '').trim()
  if (v === '9:16') return '9:16'
  if (v === '1:1') return '1:1'
  if (v === '16:9') return '16:9'
  const m = /^(\d+)\s*x\s*(\d+)$/i.exec(v)
  if (m) {
    const w = Number(m[1])
    const h = Number(m[2])
    if (w === h) return '1:1'
    if (h > w) return '9:16'
  }
  return '16:9'
}

export function lingluImageCreditForResolution(
  resolution?: string | null,
  base1k: number = LINGLU_IMAGE25_CREDIT_COST,
): number {
  const res = parseLingluImageResolution(resolution) || LINGLU_IMAGE_DEFAULT_RESOLUTION
  if (res === '4k') return LINGLU_IMAGE25_CREDIT_COST_4K
  if (res === '2k') return LINGLU_IMAGE25_CREDIT_COST_2K
  return Math.max(0, Math.floor(base1k))
}

export function lingluImageSizeFor(
  aspectOrSize?: string | null,
  resolution?: string | null,
): string {
  const aspect = resolveLingluImageAspect(aspectOrSize)
  const res = parseLingluImageResolution(resolution) || LINGLU_IMAGE_DEFAULT_RESOLUTION
  if (res === '4k') {
    if (aspect === '9:16') return LINGLU_IMAGE_SIZE_9_16_4K
    if (aspect === '1:1') return LINGLU_IMAGE_SIZE_1_1_4K
    return LINGLU_IMAGE_SIZE_16_9_4K
  }
  if (res === '2k') {
    if (aspect === '9:16') return LINGLU_IMAGE_SIZE_9_16_2K
    if (aspect === '1:1') return LINGLU_IMAGE_SIZE_1_1_2K
    return LINGLU_IMAGE_SIZE_16_9_2K
  }
  if (aspect === '9:16') return LINGLU_IMAGE_SIZE_9_16_1K
  if (aspect === '1:1') return LINGLU_IMAGE_SIZE_1_1_1K
  return LINGLU_IMAGE_SIZE_16_9_1K
}

export function buildLingluImageVirtualConfig(opts: {
  apiKey: string
  baseUrl?: string | null
  configId?: number | null
  model?: string | null
}): AIConfig {
  const raw = String(opts.model || '').trim()
  const studioModel = isLingluStudioImageModel(raw)
    ? (raw.toLowerCase() === LINGLU_IMAGE_STUDIO_MODEL_25_LEGACY
      || raw.toLowerCase() === 'image2.5'
      ? LINGLU_IMAGE_STUDIO_MODEL_25
      : (raw || LINGLU_IMAGE_STUDIO_MODEL_25))
    : LINGLU_IMAGE_STUDIO_MODEL_25
  return {
    id: opts.configId || 0,
    provider: LINGLU_PROVIDER,
    baseUrl: String(opts.baseUrl || LINGLU_DEFAULT_BASE_URL).replace(/\/+$/, '') || LINGLU_DEFAULT_BASE_URL,
    apiKey: String(opts.apiKey || '').trim(),
    model: studioModel === LINGLU_IMAGE_STUDIO_MODEL_25_LEGACY ? LINGLU_IMAGE_STUDIO_MODEL_25 : studioModel,
    models: [LINGLU_IMAGE_STUDIO_MODEL_25, LINGLU_IMAGE_STUDIO_MODEL_25_LEGACY],
    settings: {
      upstream_model: LINGLU_IMAGE_UPSTREAM_26_SUNBURST,
      preset: LINGLU_DISCOUNT_PRESET,
    },
  }
}
