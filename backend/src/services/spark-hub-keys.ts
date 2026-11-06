/**
 * 通道10（星火社区）API Key 管理：多 Key 切换、环境变量同步、可用性探测
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { joinProviderUrl } from './adapters/url.js'
import { isPlaceholderApiKey } from '../utils/official-volcengine-video.js'
import {
  SPARK_HUB_DEFAULT_BASE_URL,
  SPARK_HUB_ENABLED_VIDEO_MODELS,
  SPARK_HUB_QUERY_PATH,
  isSparkHubProvider,
} from '../constants/spark-hub.js'
import { listSparkHubVideoConfigRows } from '../utils/spark-hub-video-options.js'

function maskApiKey(apiKey?: string | null): string {
  const key = String(apiKey || '').trim()
  if (!key) return ''
  if (key.length <= 12) return `${key.slice(0, 3)}****`
  return `${key.slice(0, 8)}****${key.slice(-6)}`
}

function resolveEnvApiKey(): string {
  return String(
    process.env.SHANGHAIOPC_AK
    || process.env.shanghaiopc_ak
    || process.env.SPARK_HUB_API_KEY
    || process.env.SPARK_HUB_AK
    || '',
  ).trim()
}

export function formatSparkHubKeyAccount(row: typeof schema.aiServiceConfigs.$inferSelect) {
  const apiKey = String(row.apiKey || '').trim()
  return {
    config_id: row.id,
    name: row.name,
    is_active: !!row.isActive,
    base_url: row.baseUrl || SPARK_HUB_DEFAULT_BASE_URL,
    api_key_masked: maskApiKey(apiKey),
    env_name: apiKey && apiKey === resolveEnvApiKey() ? 'shanghaiopc_ak' : null,
    has_api_key: !!apiKey && !isPlaceholderApiKey(apiKey),
  }
}

export async function probeSparkHubKey(input: { baseUrl?: string | null; apiKey?: string | null }) {
  const apiKey = String(input.apiKey || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) {
    return { ok: false, error: '未配置 API Key' }
  }
  const url = joinProviderUrl(String(input.baseUrl || SPARK_HUB_DEFAULT_BASE_URL), '', `${SPARK_HUB_QUERY_PATH}/0`)
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-Key': apiKey,
      },
    })
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, error: 'API Key 无效或账号已停用' }
    }
    return { ok: true, error: null as string | null }
  } catch (err: any) {
    return { ok: false, error: String(err?.message || '探测失败') }
  }
}

export async function fetchSparkHubAccountCredits(input: { baseUrl?: string | null; apiKey?: string | null }) {
  const apiKey = String(input.apiKey || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) {
    throw new Error('未配置 API Key')
  }
  const base = String(input.baseUrl || SPARK_HUB_DEFAULT_BASE_URL)
  const paths = ['/user/info', '/user/credits', '/account/info', '/account/credits']
  let lastError = '上游未开放余额接口'
  for (const path of paths) {
    const url = joinProviderUrl(base, '', path)
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-API-Key': apiKey,
        },
      })
      const json = await resp.json().catch(() => null) as any
      if (resp.status === 401 || resp.status === 403 || Number(json?.code) === 401 || Number(json?.code) === 413) {
        throw new Error('API Key 无效或账号已停用')
      }
      if (!resp.ok || (json?.code != null && Number(json.code) !== 200)) {
        lastError = String(json?.error || json?.message || json?.msg || `HTTP ${resp.status}`)
        continue
      }
      const data = json?.data ?? json
      const credits = Number(
        data?.credits
        ?? data?.credit
        ?? data?.balance
        ?? data?.points
        ?? data?.remaining_credits
        ?? data?.available_balance,
      )
      if (!Number.isFinite(credits)) {
        lastError = '上游未返回余额字段'
        continue
      }
      return { credits, source: path }
    } catch (err: any) {
      if (String(err?.message || '').includes('无效')) throw err
      lastError = String(err?.message || lastError)
    }
  }
  throw new Error(lastError)
}

export function createSparkHubKey(input: {
  name?: string
  api_key: string
  base_url?: string
  activate?: boolean
}) {
  const apiKey = String(input.api_key || '').trim()
  if (!apiKey) throw new Error('缺少 API Key')
  const ts = now()
  const name = String(input.name || '').trim() || '通道10 · 星火社区'
  const insert = db.insert(schema.aiServiceConfigs).values({
    name,
    serviceType: 'video',
    provider: 'spark_hub',
    baseUrl: String(input.base_url || SPARK_HUB_DEFAULT_BASE_URL).trim() || SPARK_HUB_DEFAULT_BASE_URL,
    apiKey,
    model: JSON.stringify([...SPARK_HUB_ENABLED_VIDEO_MODELS]),
    priority: 85,
    isActive: false,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(insert.lastInsertRowid)
  if (input.activate) activateSparkHubKey(id)
  const [row] = db.select().from(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).all()
  return row
}

export function updateSparkHubKey(id: number, input: {
  name?: string | null
  api_key?: string | null
  base_url?: string | null
}) {
  const [row] = db.select().from(schema.aiServiceConfigs)
    .where(eq(schema.aiServiceConfigs.id, id))
    .all()
  if (!row || row.serviceType !== 'video' || !isSparkHubProvider(row.provider)) {
    throw new Error('通道10 配置不存在')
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

export function activateSparkHubKey(id: number) {
  const [row] = db.select().from(schema.aiServiceConfigs)
    .where(eq(schema.aiServiceConfigs.id, id))
    .all()
  if (!row || row.serviceType !== 'video' || !isSparkHubProvider(row.provider)) {
    throw new Error('通道10 配置不存在')
  }
  const ts = now()
  for (const other of listSparkHubVideoConfigRows()) {
    db.update(schema.aiServiceConfigs)
      .set({ isActive: other.id === id, updatedAt: ts })
      .where(eq(schema.aiServiceConfigs.id, other.id))
      .run()
  }
  return db.select().from(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).all()[0]
}

export function deleteSparkHubKey(id: number) {
  const [row] = db.select().from(schema.aiServiceConfigs)
    .where(eq(schema.aiServiceConfigs.id, id))
    .all()
  if (!row || row.serviceType !== 'video' || !isSparkHubProvider(row.provider)) {
    throw new Error('通道10 配置不存在')
  }
  db.delete(schema.aiServiceConfigs).where(eq(schema.aiServiceConfigs.id, id)).run()
  if (row.isActive) {
    const next = listSparkHubVideoConfigRows()[0]
    if (next) activateSparkHubKey(next.id)
  }
}

export function syncSparkHubKeysFromEnv() {
  const apiKey = resolveEnvApiKey()
  if (!apiKey) {
    return { created: 0, updated: 0, skipped: true as const, reason: '未设置 shanghaiopc_ak' }
  }
  const existing = listSparkHubVideoConfigRows()
  const hit = existing.find(row => String(row.apiKey || '').trim() === apiKey) || existing[0]
  const ts = now()
  if (hit) {
    db.update(schema.aiServiceConfigs).set({
      apiKey,
      baseUrl: SPARK_HUB_DEFAULT_BASE_URL,
      updatedAt: ts,
    }).where(eq(schema.aiServiceConfigs.id, hit.id)).run()
    if (!existing.some(r => r.isActive)) activateSparkHubKey(hit.id)
    return { created: 0, updated: 1, skipped: false as const }
  }
  createSparkHubKey({ name: '通道10 · 星火社区', api_key: apiKey, activate: existing.length === 0 })
  return { created: 1, updated: 0, skipped: false as const }
}
