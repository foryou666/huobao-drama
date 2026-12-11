/** 通道12 · 局域网 ComfyUI MiniMax Hailuo 3（拉取队列，不上公网反连） */

export const COMFY_H3_PROVIDER = 'comfy_h3'
export const COMFY_H3_VIRTUAL_CONFIG_ID = 0

export const COMFY_H3_VIDEO_MODEL = 'minimax-hailuo-3'

export const COMFY_H3_DURATION_BOUNDS = { min: 5, max: 15, defaultSec: 5 } as const
export const COMFY_H3_DURATION_OPTIONS = Array.from(
  { length: COMFY_H3_DURATION_BOUNDS.max - COMFY_H3_DURATION_BOUNDS.min + 1 },
  (_, i) => COMFY_H3_DURATION_BOUNDS.min + i,
)
export const COMFY_H3_DURATION_DEFAULT = COMFY_H3_DURATION_BOUNDS.defaultSec
export const COMFY_H3_ASPECT_RATIOS = ['16:9', '9:16'] as const
export const COMFY_H3_DEFAULT_ASPECT_RATIO = '9:16'
export const COMFY_H3_RESOLUTIONS = ['720p'] as const
export const COMFY_H3_DEFAULT_RESOLUTION = '720p'
export const COMFY_H3_REF_LIMITS = { images: 9, videos: 3, audios: 3, max_total: 15 } as const

/** 本站按条一口价（自建算力，低于云通道保底） */
export const COMFY_H3_CREDIT_COST = 1

/** 局域网排队+出片可能远超云端；过短会导致节点回传时已 expired（任务已结束无法回传） */
export const COMFY_H3_JOB_EXPIRE_MS = 24 * 60 * 60 * 1000
export const COMFY_H3_CLAIM_STALE_MS = 30 * 60 * 1000
export const COMFY_H3_TASK_QUEUED = 'comfy-h3:queued'
export const COMFY_H3_TASK_PREFIX = 'comfy-h3:'

export const COMFY_H3_WORKER_ID_HEADER = 'x-comfy-h3-worker-id'

export function isComfyH3Provider(provider?: string | null): boolean {
  return String(provider || '').trim().toLowerCase() === COMFY_H3_PROVIDER
}

export function isComfyH3VideoModel(model?: string | null): boolean {
  const id = String(model || '').trim().toLowerCase()
  // 注意：活动通道灵鹿按秒型号也叫 minimax-h3，勿在此匹配
  return id === COMFY_H3_VIDEO_MODEL
    || id === 'hailuo-3'
    || id.includes('minimax-hailuo-3')
}

export function normalizeComfyH3VideoModel(_model?: string | null): string {
  return COMFY_H3_VIDEO_MODEL
}

export function normalizeComfyH3Duration(duration?: number | null): number {
  const n = Math.round(Number(duration))
  if (!Number.isFinite(n)) return COMFY_H3_DURATION_DEFAULT
  return Math.min(COMFY_H3_DURATION_BOUNDS.max, Math.max(COMFY_H3_DURATION_BOUNDS.min, n))
}

export function normalizeComfyH3AspectRatio(raw?: string | null, fallback = COMFY_H3_DEFAULT_ASPECT_RATIO): string {
  const v = String(raw || '').trim()
  if (v === '16:9' || v === '9:16') return v
  if (v === '16/9' || v === 'landscape') return '16:9'
  if (v === '9/16' || v === 'portrait') return '9:16'
  return fallback
}

export function normalizeComfyH3Resolution(_raw?: string | null): string {
  return COMFY_H3_DEFAULT_RESOLUTION
}

export function comfyH3VideoCreditAction(): string {
  return 'video.generate.comfy_h3.hailuo3'
}

export function resolveComfyH3UserCreditCost(): number {
  return COMFY_H3_CREDIT_COST
}

export function comfyH3VideoModelLabel(): string {
  return 'H3'
}

export function isComfyH3TaskId(taskId?: string | null): boolean {
  return String(taskId || '').startsWith(COMFY_H3_TASK_PREFIX)
}

export function comfyH3ClaimTaskId(workerId: string): string {
  const id = String(workerId || 'worker').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'worker'
  return `comfy-h3:claimed:${Date.now()}:${id}`
}

export function parseComfyH3ClaimedAt(taskId?: string | null): number | null {
  const m = String(taskId || '').match(/^comfy-h3:claimed:(\d+)/)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) ? n : null
}
