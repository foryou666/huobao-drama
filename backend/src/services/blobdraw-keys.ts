/**
 * 通道11（BlobDraw）API Key 管理：多 Key 切换、环境变量同步、可用性探测
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { joinProviderUrl } from './adapters/url.js'
import { isPlaceholderApiKey } from '../utils/official-volcengine-video.js'
import {
  BLOBDRAW_DEFAULT_BASE_URL,
  BLOBDRAW_ENABLED_VIDEO_MODELS,
  BLOBDRAW_MODELS_PATH,
  isBlobdrawProvider,
} from '../constants/blobdraw.js'
import { listBlobdrawVideoConfigRows } from '../utils/blobdraw-video-options.js'

function maskApiKey(apiKey?: string | null): string {
  const key = String(apiKey || '').trim()
  if (!key) return ''
  if (key.length <= 12) return `${key.slice(0, 3)}****`
  return `${key.slice(0, 8)}****${key.slice(-6)}`
}

function resolveEnvApiKey(): string {
  return String(
    process.env.BLOBDRAW_API_KEY
    || process.env.BLOB_API_KEY
    || process.env.IBLOB_API_KEY
    || '',
  ).trim()
}

export function formatBlobdrawKeyAccount(row: typeof schema.aiServiceConfigs.$inferSelect) {
  const apiKey = String(row.apiKey || '').trim()
  return {
    config_id: row.id,
    name: row.name,
    is_active: !!row.isActive,
    base_url: row.baseUrl || BLOBDRAW_DEFAULT_BASE_URL,
    api_key_masked: maskApiKey(apiKey),
    env_name: apiKey && apiKey === resolveEnvApiKey() ? 'BLOBDRAW_API_KEY' : null,
    has_api_key: !!apiKey && !isPlaceholderApiKey(apiKey),
  }
}

export async function probeBlobdrawKey(input: { baseUrl?: string | null; apiKey?: string | null }) {
  const apiKey = String(input.apiKey || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) {
    return { ok: false, error: '未配置 API Key' }
  }
  const url = joinProviderUrl(String(input.baseUrl || BLOBDRAW_DEFAULT_BASE_URL), '', BLOBDRAW_MODELS_PATH)
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-Key': apiKey,
      },
      signal: AbortSignal.timeout(20_000),
    })
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, error: 'API Key 无效或账号已停用' }
    }
    const json = await resp.json().catch(() => null) as any
    if (json?.code != null && Number(json.code) !== 0) {
      return { ok: false, error: String(json?.message || json?.error || '探测失败') }
    }
    if (!resp.ok) {
      return { ok: false, error: `HTTP ${resp.status}` }
    }
    return { ok: true, error: null as string | null }
  } catch (err: any) {
    return { ok: false, error: String(err?.message || '探测失败') }
  }
}

export function createBlobdrawKey(input: {
  name?: string
  api_key: string
  base_url?: string
  activate?: boolean
}) {
  const apiKey = String(input.api_key || '').trim()
  if (!apiKey) throw new Error('缺少 API Key')
  const ts = now()
  const name = String(input.name || '').trim() || '通道11 · BlobDraw'
  const insert = db.insert(schema.aiServiceConfigs).values({
    name,
    serviceType: 'video',
    provider: 'blobdraw',
    baseUrl: String(input.base_url || BLOBDRAW_DEFAULT_BASE_URL).trim() || BLOBDRAW_DEFAULT_BASE_URL,
    apiKey,
    model: JSON.stringify([...BLOBDRAW_ENABLED_VIDEO_MODELS]),
    priority: 84,
    isActive: false,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(insert.lastInsertRowid)
  if (input.activate) activateBlobdrawKey(id)
  const [row] = db.select().from(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).all()
  return row
}

export function updateBlobdrawKey(id: number, input: {
  name?: string | null
  api_key?: string | null
  base_url?: string | null
}) {
  const [row] = db.select().from(schema.aiServiceConfigs)
    .where(eq(schema.aiServiceConfigs.id, id))
    .all()
  if (!row || row.serviceType !== 'video' || !isBlobdrawProvider(row.provider)) {
    throw new Error('通道11 配置不存在')
  }
  const patch: Record<string, unknown> = { updatedAt: now() }
  if (input.name != null && String(input.name).trim()) patch.name = String(input.name).trim()
  if (input.api_key != null && String(input.api_key).trim()) patch.apiKey = String(input.api_key).trim()
  if (input.base_url != null && String(input.base_url).trim()) {
    patch.baseUrl = String(input.base_url).trim().replace(/\/+$/, '')
  }
  db.update(schema.aiServiceConfigs).set(patch).where(eq(schema.aiServiceConfigs.id, id)).run()
  return db.select().from(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).all()[0]
}

export function activateBlobdrawKey(id: number) {
  const [row] = db.select().from(schema.aiServiceConfigs)
    .where(eq(schema.aiServiceConfigs.id, id))
    .all()
  if (!row || row.serviceType !== 'video' || !isBlobdrawProvider(row.provider)) {
    throw new Error('通道11 配置不存在')
  }
  const ts = now()
  for (const other of listBlobdrawVideoConfigRows()) {
    db.update(schema.aiServiceConfigs)
      .set({ isActive: other.id === id, updatedAt: ts })
      .where(eq(schema.aiServiceConfigs.id, other.id))
      .run()
  }
  return db.select().from(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).all()[0]
}

export function deleteBlobdrawKey(id: number) {
  const [row] = db.select().from(schema.aiServiceConfigs)
    .where(eq(schema.aiServiceConfigs.id, id))
    .all()
  if (!row || row.serviceType !== 'video' || !isBlobdrawProvider(row.provider)) {
    throw new Error('通道11 配置不存在')
  }
  db.delete(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).run()
  if (row.isActive) {
    const next = listBlobdrawVideoConfigRows()[0]
    if (next) activateBlobdrawKey(next.id)
  }
}

export function syncBlobdrawKeysFromEnv() {
  const apiKey = resolveEnvApiKey()
  if (!apiKey) {
    return { created: 0, updated: 0, skipped: true as const, reason: '未设置 BLOBDRAW_API_KEY' }
  }
  const existing = listBlobdrawVideoConfigRows()
  const hit = existing.find(row => String(row.apiKey || '').trim() === apiKey) || existing[0]
  const ts = now()
  if (hit) {
    db.update(schema.aiServiceConfigs).set({
      apiKey,
      baseUrl: BLOBDRAW_DEFAULT_BASE_URL,
      updatedAt: ts,
    }).where(eq(schema.aiServiceConfigs.id, hit.id)).run()
    if (!existing.some(r => r.isActive)) activateBlobdrawKey(hit.id)
    return { created: 0, updated: 1, skipped: false as const }
  }
  createBlobdrawKey({ name: '通道11 · BlobDraw Seedance 2.5', api_key: apiKey, activate: existing.length === 0 })
  return { created: 1, updated: 0, skipped: false as const }
}
