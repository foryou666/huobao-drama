/** 通道15 · 局域网 ComfyUI MiniMax H3-Image（拉取队列，协议与通道12/14同构；默认仅管理员） */

export const COMFY_MINIMAX_CHANNEL = 15
export const COMFY_MINIMAX_PROVIDER = 'comfy_minimax'
export const COMFY_MINIMAX_VIRTUAL_CONFIG_ID = 0
export const COMFY_MINIMAX_IMAGE_MODEL = 'minimax-h3-image'
export const COMFY_MINIMAX_IMAGE_MODEL_LABEL = 'MiniMax H3-Image'

/** 与 Qwen 通道同套常用比例；显式 width/height 优先 */
export const COMFY_MINIMAX_ASPECT_SIZES = {
  '16:9': { width: 1664, height: 928 },
  '9:16': { width: 928, height: 1664 },
  '1:1': { width: 1328, height: 1328 },
  '4:3': { width: 1472, height: 1140 },
  '3:4': { width: 1140, height: 1472 },
  '3:2': { width: 1584, height: 1056 },
  '2:3': { width: 1056, height: 1584 },
} as const
export type ComfyMinimaxAspectRatio = keyof typeof COMFY_MINIMAX_ASPECT_SIZES
export const COMFY_MINIMAX_ASPECT_RATIOS = Object.keys(COMFY_MINIMAX_ASPECT_SIZES) as ComfyMinimaxAspectRatio[]
export const COMFY_MINIMAX_DEFAULT_ASPECT_RATIO: ComfyMinimaxAspectRatio = '16:9'

export const COMFY_MINIMAX_RESOLUTIONS = ['1k', '2k'] as const
export type ComfyMinimaxResolution = typeof COMFY_MINIMAX_RESOLUTIONS[number]
export const COMFY_MINIMAX_DEFAULT_RESOLUTION: ComfyMinimaxResolution = '1k'
export const COMFY_MINIMAX_2K_LONG_SIDE = 2048
export const COMFY_MINIMAX_1K_MAX_SIDE = 1664
export const COMFY_MINIMAX_CREDIT_ACTIONS = {
  '1k': 'image.generate.comfy_minimax.1k',
  '2k': 'image.generate.comfy_minimax.2k',
} as const satisfies Record<ComfyMinimaxResolution, string>

export const COMFY_MINIMAX_MAX_REFERENCE_IMAGES = 16
export const COMFY_MINIMAX_MIN_SIDE = 256
export const COMFY_MINIMAX_MAX_SIDE = 4096
export const COMFY_MINIMAX_MAX_UPLOAD_BYTES = 30 * 1024 * 1024

export const COMFY_MINIMAX_JOB_EXPIRE_MS = 2 * 60 * 60 * 1000
export const COMFY_MINIMAX_CLAIM_STALE_MS = 10 * 60 * 1000
export const COMFY_MINIMAX_TASK_QUEUED = 'comfy-minimax:queued'
export const COMFY_MINIMAX_TASK_PREFIX = 'comfy-minimax:'

export const COMFY_MINIMAX_WORKER_ID_HEADER = 'x-comfy-minimax-worker-id'
export const COMFY_H3_COMPAT_WORKER_ID_HEADER = 'x-comfy-h3-worker-id'

export function isComfyMinimaxProvider(provider?: string | null): boolean {
  return String(provider || '').trim().toLowerCase() === COMFY_MINIMAX_PROVIDER
}

export function isComfyMinimaxImageModel(model?: unknown): boolean {
  const id = String(model || '').trim().toLowerCase()
  return id === COMFY_MINIMAX_IMAGE_MODEL
    || id === 'minimax-h3-image'
    || id === 'minimax_h3_image'
    || id.startsWith('minimax-h3-image')
}

/** 默认仅管理员；COMFY_MINIMAX_ALLOW_USER_IDS=1,2,3 可额外放开 */
export function canUseComfyMinimax(user?: { id?: number | null; role?: string | null } | null): boolean {
  if (!user) return false
  if (user.role === 'admin') return true
  const allow = String(process.env.COMFY_MINIMAX_ALLOW_USER_IDS || '')
    .split(',')
    .map(s => Number(s.trim()))
    .filter(n => Number.isFinite(n) && n > 0)
  return user.id != null && allow.includes(Number(user.id))
}

export function normalizeComfyMinimaxAspectRatio(raw?: unknown): ComfyMinimaxAspectRatio | null {
  const v = String(raw || '').trim().replace('/', ':')
  return (COMFY_MINIMAX_ASPECT_RATIOS as string[]).includes(v) ? v as ComfyMinimaxAspectRatio : null
}

export function comfyMinimaxSizeFor(aspect: ComfyMinimaxAspectRatio, resolution: ComfyMinimaxResolution) {
  const native = COMFY_MINIMAX_ASPECT_SIZES[aspect]
  if (resolution === '1k') return { width: native.width, height: native.height }
  const [rw, rh] = aspect.split(':').map(Number)
  const long = COMFY_MINIMAX_2K_LONG_SIDE
  const short = Math.round(long * Math.min(rw, rh) / Math.max(rw, rh) / 16) * 16
  return rw >= rh ? { width: long, height: short } : { width: short, height: long }
}

export function comfyMinimaxAspectFromSize(width: number, height: number): ComfyMinimaxAspectRatio {
  const r = width / height
  let best: ComfyMinimaxAspectRatio = COMFY_MINIMAX_DEFAULT_ASPECT_RATIO
  let bestDiff = Infinity
  for (const ratio of COMFY_MINIMAX_ASPECT_RATIOS) {
    const s = COMFY_MINIMAX_ASPECT_SIZES[ratio]
    const diff = Math.abs(s.width / s.height - r)
    if (diff < bestDiff) {
      bestDiff = diff
      best = ratio
    }
  }
  return best
}

export function parseComfyMinimaxSize(raw?: string | null): { width: number; height: number } | null {
  const m = /^(\d+)\s*[x×*]\s*(\d+)$/i.exec(String(raw || '').trim())
  if (!m) return null
  const width = Number(m[1])
  const height = Number(m[2])
  if (!(width > 0 && height > 0)) return null
  return { width, height }
}

export function comfyMinimaxClaimTaskId(workerId: string): string {
  const id = String(workerId || 'worker').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'worker'
  return `comfy-minimax:claimed:${Date.now()}:${id}`
}

export function parseComfyMinimaxClaimedAt(taskId?: string | null): number | null {
  const m = String(taskId || '').match(/^comfy-minimax:claimed:(\d+)/)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) ? n : null
}

export function buildComfyMinimaxVirtualConfig() {
  return {
    id: COMFY_MINIMAX_VIRTUAL_CONFIG_ID,
    provider: COMFY_MINIMAX_PROVIDER,
    baseUrl: 'worker://comfy-minimax',
    apiKey: 'local',
    model: COMFY_MINIMAX_IMAGE_MODEL,
    models: [COMFY_MINIMAX_IMAGE_MODEL],
    settings: {},
  }
}
