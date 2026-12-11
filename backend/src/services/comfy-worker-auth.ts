import { createHash, randomBytes, timingSafeEqual } from 'crypto'
import type { Context, Next } from 'hono'
import { getAppMeta, setAppMeta } from '../db/index.js'
import { unauthorized } from '../utils/response.js'

/** 三个 Comfy 通道（h3 / qwen / minimax）共用一把 worker 密钥 */
export const COMFY_WORKER_API_KEY_META = 'comfy_worker_api_key'
export const COMFY_WORKER_AUTH_REQUIRED_META = 'comfy_worker_auth_required'

export function isComfyWorkerAuthRequired(): boolean {
  const v = String(getAppMeta(COMFY_WORKER_AUTH_REQUIRED_META) || '').trim().toLowerCase()
  return v === '1' || v === 'true' || v === 'yes' || v === 'on'
}

export function setComfyWorkerAuthRequired(required: boolean) {
  setAppMeta(COMFY_WORKER_AUTH_REQUIRED_META, required ? '1' : '0')
}

export function getComfyWorkerApiKey(): string | null {
  const key = String(getAppMeta(COMFY_WORKER_API_KEY_META) || '').trim()
  return key || null
}

export function maskComfyWorkerApiKey(key?: string | null): string | null {
  const v = String(key || '').trim()
  if (!v) return null
  if (v.length <= 8) return `${v.slice(0, 2)}****`
  return `${v.slice(0, 4)}…${v.slice(-4)}`
}

/** 若尚无密钥则生成一把；已有则原样返回。步骤1部署时调用。 */
export function ensureComfyWorkerApiKey(): string {
  const existing = getComfyWorkerApiKey()
  if (existing) return existing
  const key = `cw_${randomBytes(24).toString('base64url')}`
  setAppMeta(COMFY_WORKER_API_KEY_META, key)
  // 默认不强制校验，避免现网 worker 未配密钥时立刻挂掉
  if (getAppMeta(COMFY_WORKER_AUTH_REQUIRED_META) == null) {
    setAppMeta(COMFY_WORKER_AUTH_REQUIRED_META, '0')
  }
  return key
}

export function rotateComfyWorkerApiKey(): string {
  const key = `cw_${randomBytes(24).toString('base64url')}`
  setAppMeta(COMFY_WORKER_API_KEY_META, key)
  return key
}

export function extractComfyWorkerApiKey(c: {
  req: { header: (name: string) => string | undefined }
}): string | null {
  const auth = String(c.req.header('authorization') || '').trim()
  if (auth) {
    const m = /^Bearer\s+(.+)$/i.exec(auth)
    if (m?.[1]) return m[1].trim()
  }
  const xApiKey = String(c.req.header('x-api-key') || '').trim()
  if (xApiKey) return xApiKey
  return null
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

export function verifyComfyWorkerApiKey(presented?: string | null): boolean {
  const expected = getComfyWorkerApiKey()
  if (!expected) return false
  const got = String(presented || '').trim()
  if (!got) return false
  return safeEqual(got, expected)
}

/**
 * 挂到三个 Comfy worker 路由上。
 * auth_required=false 时一律放行（步骤1）；true 时 Authorization: Bearer 或 X-Api-Key 任一通过即可。
 */
export async function comfyWorkerAuthMiddleware(c: Context, next: Next) {
  if (!isComfyWorkerAuthRequired()) {
    await next()
    return
  }
  const presented = extractComfyWorkerApiKey(c)
  if (!verifyComfyWorkerApiKey(presented)) {
    return unauthorized(c, 'Comfy worker 密钥无效或缺失')
  }
  await next()
}

export function getComfyWorkerAuthStatus() {
  const key = getComfyWorkerApiKey()
  return {
    has_key: !!key,
    api_key_masked: maskComfyWorkerApiKey(key),
    auth_required: isComfyWorkerAuthRequired(),
    accepted_headers: ['Authorization: Bearer <key>', 'X-Api-Key: <key>'],
    channels: [
      { id: 'comfy-h3', prefix: '/api/v1/comfy-h3', channel: 12, kind: 'video' },
      { id: 'comfy-qwen', prefix: '/api/v1/comfy-qwen', channel: 14, kind: 'image' },
      { id: 'comfy-minimax', prefix: '/api/v1/comfy-minimax', channel: 15, kind: 'image' },
    ],
  }
}
