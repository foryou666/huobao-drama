/**
 * 特价通道（灵鹿）API Key。只在没有配置时用环境变量补一条，不覆盖管理员改过的 Key。
 */
import { eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import {
  LINGLU_DEFAULT_BASE_URL,
  LINGLU_ENABLED_VIDEO_MODELS,
  LINGLU_PROVIDER,
  isLingluProvider,
} from '../constants/linglu.js'
import {
  buildLingluImageVirtualConfig,
  LINGLU_IMAGE_STUDIO_MODEL_25,
} from '../constants/linglu-image.js'
import { isPlaceholderApiKey } from '../utils/official-volcengine-video.js'
import type { AIConfig } from './adapters/types.js'

function maskApiKey(apiKey?: string | null): string {
  const key = String(apiKey || '').trim()
  if (!key) return ''
  if (key.length <= 12) return `${key.slice(0, 3)}****`
  return `${key.slice(0, 8)}****${key.slice(-4)}`
}

export function listLingluVideoConfigRows() {
  return db.select().from(schema.aiServiceConfigs)
    .all()
    .filter(row => row.serviceType === 'video' && isLingluProvider(row.provider))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0) || (b.id || 0) - (a.id || 0))
}

export function findLingluVideoConfigRow() {
  const rows = listLingluVideoConfigRows()
  return rows.find(row => row.isActive) || rows[0] || null
}

export function lingluKeyPublicView() {
  const row = findLingluVideoConfigRow()
  const apiKey = String(row?.apiKey || '').trim()
  const has = !!apiKey && !isPlaceholderApiKey(apiKey)
  return {
    config_id: row?.id ?? null,
    has_api_key: has,
    api_key_masked: has ? maskApiKey(apiKey) : '',
    base_url: row?.baseUrl || LINGLU_DEFAULT_BASE_URL,
  }
}

export function saveLingluApiKey(apiKeyRaw: string, baseUrlRaw?: string | null) {
  const apiKey = String(apiKeyRaw || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) throw new Error('请填写有效的 API Key')
  const baseUrl = String(baseUrlRaw || LINGLU_DEFAULT_BASE_URL).trim().replace(/\/+$/, '') || LINGLU_DEFAULT_BASE_URL
  const ts = now()
  const existing = findLingluVideoConfigRow()
  if (existing) {
    db.update(schema.aiServiceConfigs).set({
      apiKey,
      baseUrl,
      isActive: true,
      updatedAt: ts,
    }).where(eq(schema.aiServiceConfigs.id, existing.id)).run()
    return lingluKeyPublicView()
  }
  db.insert(schema.aiServiceConfigs).values({
    name: '特价通道 · 灵鹿',
    serviceType: 'video',
    provider: LINGLU_PROVIDER,
    baseUrl,
    apiKey,
    model: JSON.stringify([...LINGLU_ENABLED_VIDEO_MODELS]),
    priority: 70,
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return lingluKeyPublicView()
}

/** 图片工作台：复用特价通道视频配置里的灵鹿 Key */
export function getLingluImageConfig(model?: string | null): AIConfig | null {
  const row = findLingluVideoConfigRow()
  const apiKey = String(row?.apiKey || process.env.LINGLU_API_KEY || '').trim()
  if (!apiKey || isPlaceholderApiKey(apiKey)) return null
  return buildLingluImageVirtualConfig({
    apiKey,
    baseUrl: row?.baseUrl || LINGLU_DEFAULT_BASE_URL,
    configId: row?.id ?? null,
    model: model || LINGLU_IMAGE_STUDIO_MODEL_25,
  })
}

/** 没有这条通道的配置时，用 LINGLU_API_KEY 补一条。已有 Key 不改。 */
export function ensureLingluVideoConfig() {
  if (findLingluVideoConfigRow()) return { created: false }
  const apiKey = String(process.env.LINGLU_API_KEY || '').trim()
  if (!apiKey) return { created: false }
  saveLingluApiKey(apiKey)
  return { created: true }
}
