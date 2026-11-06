import { db, schema } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { now } from '../utils/response.js'
import {
  BLOBDRAW_DEFAULT_BASE_URL,
  BLOBDRAW_ENABLED_VIDEO_MODELS,
  isBlobdrawProvider,
} from '../constants/blobdraw.js'

function resolveEnvApiKey(): string {
  return String(
    process.env.BLOBDRAW_API_KEY
    || process.env.BLOB_API_KEY
    || process.env.IBLOB_API_KEY
    || '',
  ).trim()
}

/** 启动时：若环境变量有 BLOBDRAW_API_KEY，则确保通道11 AI 配置存在 */
export function ensureBlobdrawVideoConfigFromEnv() {
  const apiKey = resolveEnvApiKey()
  if (!apiKey) return

  const existing = db.select().from(schema.aiServiceConfigs).all()
    .find(row => row.serviceType === 'video' && isBlobdrawProvider(row.provider))

  const ts = now()
  const modelJson = JSON.stringify([...BLOBDRAW_ENABLED_VIDEO_MODELS])
  const name = '通道11 · BlobDraw'

  if (existing) {
    const needsUpdate = !existing.apiKey
      || existing.apiKey !== apiKey
      || !existing.isActive
      || String(existing.baseUrl || '').replace(/\/+$/, '') !== BLOBDRAW_DEFAULT_BASE_URL
      || String(existing.model || '') !== modelJson
    if (!needsUpdate) return
    db.update(schema.aiServiceConfigs).set({
      name,
      baseUrl: BLOBDRAW_DEFAULT_BASE_URL,
      apiKey,
      model: modelJson,
      isActive: true,
      priority: existing.priority || 84,
      updatedAt: ts,
    }).where(eq(schema.aiServiceConfigs.id, existing.id)).run()
    console.log(`[blobdraw] updated video config id=${existing.id}`)
    return
  }

  db.insert(schema.aiServiceConfigs).values({
    name,
    serviceType: 'video',
    provider: 'blobdraw',
    baseUrl: BLOBDRAW_DEFAULT_BASE_URL,
    apiKey,
    model: modelJson,
    priority: 84,
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  console.log('[blobdraw] inserted video config from BLOBDRAW_API_KEY')
}
