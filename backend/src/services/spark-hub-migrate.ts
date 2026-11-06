import { db, schema } from '../db/index.js'
import { eq } from 'drizzle-orm'
import { now } from '../utils/response.js'
import {
  SPARK_HUB_DEFAULT_BASE_URL,
  SPARK_HUB_ENABLED_VIDEO_MODELS,
  isSparkHubProvider,
} from '../constants/spark-hub.js'

function resolveEnvApiKey(): string {
  return String(
    process.env.SHANGHAIOPC_AK
    || process.env.shanghaiopc_ak
    || process.env.SPARK_HUB_API_KEY
    || process.env.SPARK_HUB_AK
    || '',
  ).trim()
}

/** 启动时：若环境变量有 shanghaiopc_ak，则确保通道10 AI 配置存在 */
export function ensureSparkHubVideoConfigFromEnv() {
  const apiKey = resolveEnvApiKey()
  if (!apiKey) return

  const existing = db.select().from(schema.aiServiceConfigs).all()
    .find(row => row.serviceType === 'video' && isSparkHubProvider(row.provider))

  const ts = now()
  const modelJson = JSON.stringify([...SPARK_HUB_ENABLED_VIDEO_MODELS])
  const name = '通道10 · 星火社区 Seedance'

  if (existing) {
    const needsUpdate = !existing.apiKey
      || existing.apiKey !== apiKey
      || !existing.isActive
      || String(existing.baseUrl || '').replace(/\/+$/, '') !== SPARK_HUB_DEFAULT_BASE_URL
    if (!needsUpdate) return
    db.update(schema.aiServiceConfigs).set({
      name,
      baseUrl: SPARK_HUB_DEFAULT_BASE_URL,
      apiKey,
      model: modelJson,
      isActive: true,
      priority: existing.priority || 85,
      updatedAt: ts,
    }).where(eq(schema.aiServiceConfigs.id, existing.id)).run()
    console.log(`[spark-hub] updated video config id=${existing.id}`)
    return
  }

  db.insert(schema.aiServiceConfigs).values({
    name,
    serviceType: 'video',
    provider: 'spark_hub',
    baseUrl: SPARK_HUB_DEFAULT_BASE_URL,
    apiKey,
    model: modelJson,
    priority: 85,
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  console.log('[spark-hub] inserted video config from SHANGHAIOPC_AK')
}
