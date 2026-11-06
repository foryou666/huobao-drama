/** 通道14 · 局域网 ComfyUI Qwen-Image 2.1 图片（拉取队列，协议与通道12同构；默认仅管理员） */

export const COMFY_QWEN_CHANNEL = 14
export const COMFY_QWEN_PROVIDER = 'comfy_qwen'
export const COMFY_QWEN_VIRTUAL_CONFIG_ID = 0
export const COMFY_QWEN_IMAGE_MODEL = 'qwen-image-2.1'
export const COMFY_QWEN_IMAGE_MODEL_LABEL = 'Q-Image 2.1'

/** Qwen-Image 官方推荐的各比例原生尺寸 */
export const COMFY_QWEN_ASPECT_SIZES = {
  '16:9': { width: 1664, height: 928 },
  '9:16': { width: 928, height: 1664 },
  '1:1': { width: 1328, height: 1328 },
  '4:3': { width: 1472, height: 1140 },
  '3:4': { width: 1140, height: 1472 },
  '3:2': { width: 1584, height: 1056 },
  '2:3': { width: 1056, height: 1584 },
} as const
export type ComfyQwenAspectRatio = keyof typeof COMFY_QWEN_ASPECT_SIZES
export const COMFY_QWEN_ASPECT_RATIOS = Object.keys(COMFY_QWEN_ASPECT_SIZES) as ComfyQwenAspectRatio[]
export const COMFY_QWEN_DEFAULT_ASPECT_RATIO: ComfyQwenAspectRatio = '16:9'
/** 与 Image 2 同档计费：1K = 原生尺寸，2K = 长边放大到 2048 */
export const COMFY_QWEN_RESOLUTIONS = ['1k', '2k'] as const
export type ComfyQwenResolution = typeof COMFY_QWEN_RESOLUTIONS[number]
export const COMFY_QWEN_DEFAULT_RESOLUTION: ComfyQwenResolution = '1k'
export const COMFY_QWEN_2K_LONG_SIDE = 2048
/** 显式宽高超过原生最长边即按 2K 计费 */
export const COMFY_QWEN_1K_MAX_SIDE = 1664
/** 单独记账；价格跟随 Image 2 同档（image.generate.apimart.1k / 2k） */
export const COMFY_QWEN_CREDIT_ACTIONS = {
  '1k': 'image.generate.comfy_qwen.1k',
  '2k': 'image.generate.comfy_qwen.2k',
} as const satisfies Record<ComfyQwenResolution, string>

export const COMFY_QWEN_MAX_REFERENCE_IMAGES = 10
export const COMFY_QWEN_MIN_SIDE = 256
export const COMFY_QWEN_MAX_SIDE = 4096
export const COMFY_QWEN_MAX_UPLOAD_BYTES = 30 * 1024 * 1024

/** 与视频通道共用一张卡、本地串行；视频长任务排在前面时图片也要能等到 */
export const COMFY_QWEN_JOB_EXPIRE_MS = 2 * 60 * 60 * 1000
export const COMFY_QWEN_CLAIM_STALE_MS = 10 * 60 * 1000
export const COMFY_QWEN_TASK_QUEUED = 'comfy-qwen:queued'
export const COMFY_QWEN_TASK_PREFIX = 'comfy-qwen:'

export const COMFY_QWEN_WORKER_ID_HEADER = 'x-comfy-qwen-worker-id'
export const COMFY_H3_COMPAT_WORKER_ID_HEADER = 'x-comfy-h3-worker-id'

export function isComfyQwenProvider(provider?: string | null): boolean {
  return String(provider || '').trim().toLowerCase() === COMFY_QWEN_PROVIDER
}

export function isComfyQwenImageModel(model?: unknown): boolean {
  const id = String(model || '').trim().toLowerCase()
  return id === COMFY_QWEN_IMAGE_MODEL || id === 'qwen-image' || id === 'qwen-image-2' || id.startsWith('qwen-image-2.1')
}

/** 默认仅管理员；COMFY_QWEN_ALLOW_USER_IDS=1,2,3 可额外放开指定用户 */
export function canUseComfyQwen(user?: { id?: number | null; role?: string | null } | null): boolean {
  if (!user) return false
  if (user.role === 'admin') return true
  const allow = String(process.env.COMFY_QWEN_ALLOW_USER_IDS || '')
    .split(',')
    .map(s => Number(s.trim()))
    .filter(n => Number.isFinite(n) && n > 0)
  return user.id != null && allow.includes(Number(user.id))
}

export function normalizeComfyQwenAspectRatio(raw?: unknown): ComfyQwenAspectRatio | null {
  const v = String(raw || '').trim().replace('/', ':')
  return (COMFY_QWEN_ASPECT_RATIOS as string[]).includes(v) ? v as ComfyQwenAspectRatio : null
}

export function comfyQwenSizeFor(aspect: ComfyQwenAspectRatio, resolution: ComfyQwenResolution) {
  const native = COMFY_QWEN_ASPECT_SIZES[aspect]
  if (resolution === '1k') return { width: native.width, height: native.height }
  const [rw, rh] = aspect.split(':').map(Number)
  const long = COMFY_QWEN_2K_LONG_SIDE
  const short = Math.round(long * Math.min(rw, rh) / Math.max(rw, rh) / 16) * 16
  return rw >= rh ? { width: long, height: short } : { width: short, height: long }
}

export function comfyQwenAspectFromSize(width: number, height: number): ComfyQwenAspectRatio {
  const r = width / height
  let best: ComfyQwenAspectRatio = COMFY_QWEN_DEFAULT_ASPECT_RATIO
  let bestDiff = Infinity
  for (const ratio of COMFY_QWEN_ASPECT_RATIOS) {
    const s = COMFY_QWEN_ASPECT_SIZES[ratio]
    const diff = Math.abs(s.width / s.height - r)
    if (diff < bestDiff) {
      bestDiff = diff
      best = ratio
    }
  }
  return best
}

export function parseComfyQwenSize(raw?: string | null): { width: number; height: number } | null {
  const m = /^(\d+)\s*[x×*]\s*(\d+)$/i.exec(String(raw || '').trim())
  if (!m) return null
  const width = Number(m[1])
  const height = Number(m[2])
  if (!(width > 0 && height > 0)) return null
  return { width, height }
}

export function comfyQwenClaimTaskId(workerId: string): string {
  const id = String(workerId || 'worker').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'worker'
  return `comfy-qwen:claimed:${Date.now()}:${id}`
}

export function parseComfyQwenClaimedAt(taskId?: string | null): number | null {
  const m = String(taskId || '').match(/^comfy-qwen:claimed:(\d+)/)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) ? n : null
}

export function buildComfyQwenVirtualConfig() {
  return {
    id: COMFY_QWEN_VIRTUAL_CONFIG_ID,
    provider: COMFY_QWEN_PROVIDER,
    baseUrl: 'worker://comfy-qwen',
    apiKey: 'local',
    model: COMFY_QWEN_IMAGE_MODEL,
    models: [COMFY_QWEN_IMAGE_MODEL],
    settings: {},
  }
}
