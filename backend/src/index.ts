import { serve } from '@hono/node-server'
import 'dotenv/config'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'

import dramas from './routes/dramas.js'
import episodes from './routes/episodes.js'
import storyboards from './routes/storyboards.js'
import scenes from './routes/scenes.js'
import characters from './routes/characters.js'
import images from './routes/images.js'
import videos from './routes/videos.js'
import jimeng from './routes/jimeng.js'
import xyq from './routes/xyq.js'
import coze from './routes/coze.js'
import funshion from './routes/funshion.js'
import scriptMaster from './routes/script-master.js'
import xingyuemeng from './routes/xingyuemeng.js'
import doubaoTraining from './routes/doubao-training.js'
import comfyH3 from './routes/comfy-h3.js'
import comfyQwen from './routes/comfy-qwen.js'
import upload from './routes/upload.js'
import aiConfigs, { aiProviders } from './routes/aiConfigs.js'
import upstreamErrorMaps from './routes/upstreamErrorMaps.js'
import agentConfigs from './routes/agentConfigs.js'
import agent from './routes/agent.js'
import compose from './routes/compose.js'
import merge from './routes/merge.js'
import grid from './routes/grid.js'
import skills from './routes/skills.js'
import prompts from './routes/prompts.js'
import webhooks from './routes/webhooks.js'
import aiVoices from './routes/aiVoices.js'
import { requestLogger, errorHandler } from './middleware/logger.js'
import { requireAuth, type AuthVariables } from './middleware/auth.js'
import auth from './routes/auth.js'
import users from './routes/users.js'
import activity from './routes/activity.js'
import generationLogs from './routes/generationLogs.js'
import portraits from './routes/portraits.js'
import assistant from './routes/assistant.js'
import scriptAssistant from './routes/script-assistant.js'
import credits from './routes/credits.js'
import assets from './routes/assets.js'
import media from './routes/media.js'
import teams from './routes/teams.js'
import payments from './routes/payments.js'
import partnerApi from './routes/partner-api.js'
import partners from './routes/partners.js'
import agentKeys from './routes/agent-keys.js'
import mcp from './routes/mcp.js'
import openapiAgent from './routes/openapi-agent.js'
import oauth, { oauthWellKnown } from './routes/oauth.js'
import repaint from './routes/repaint.js'
import narration from './routes/narration.js'
import scriptImport from './routes/script-import.js'
import autoProduce from './routes/auto-produce.js'
import tts from './routes/tts.js'
import ttsRunninghub from './routes/tts-runninghub.js'
import ttsRunninghubRef from './routes/tts-runninghub-ref.js'
import musicSuno from './routes/music-suno.js'
import musicApimartSuno from './routes/music-apimart-suno.js'
import subtitleRemover from './routes/subtitle-remover.js'
import subtitleErase from './routes/subtitle-erase.js'
import videoUpscale from './routes/video-upscale.js'
import viralRemake from './routes/viral-remake.js'
import weddingFilm from './routes/wedding-film.js'
import { resumeWeddingFilmOrders } from './services/wedding-film.js'
import canvas from './routes/canvas.js'
import directorDesk from './routes/director-desk.js'
import ipLibrary from './routes/ip-library.js'
import comicCourse from './routes/comic-course.js'
import distribution from './routes/distribution.js'
import orderHall from './routes/order-hall.js'
import { ensureDemoCourseEnrollment, syncCourseEnrollmentStartDates } from './services/comic-course.js'
import { ensureSparkHubVideoConfigFromEnv } from './services/spark-hub-migrate.js'
import { ensureBlobdrawVideoConfigFromEnv } from './services/blobdraw-migrate.js'
import { applyCreditPricingDefaultsIfNeeded, clampVideoCreditPricingToMinimum, applyXyqCreditPricingMigration, applyCozeCreditPricingMigration, applyFunshionCreditPricingMigration, applyFunshionSeedance25CreditPricingMigration, applyXingyuemengCreditPricingMigration, applyAigcccCreditPricingMigration, applySparkHubCreditPricingMigration, applySparkHubJimengOfficialSync20261012Pricing, applySpecialOfferCreditPricingMigration, applyBlobdrawCreditPricingMigration, applyBlobdrawPp25CreditPricingMigration, applyBlobdrawMw25CreditPricingMigration, applyBlobdrawStable3CreditPricingMigration, applyBlobdrawMm25CreditPricingMigration, applyBlobdrawHssCreditPricingMigration, applyBlobdrawDd25CreditPricingMigration, applyBlobdrawDd25_980CreditPricingMigration, applyBlobdrawMinimaxH3CreditPricingMigration, applyBlobdrawWan30CreditPricingMigration, applyBlobdrawWan30PublicLabelMigration, applyComfyH3CreditPricingMigration, applyComfyH3OneCreditPricingMigration, applyComfyH3OneCreditRestorePricingMigration, applyImage12CreditPricingMigration, applyNanoBanana2CreditPricingMigration, applyApimartImageCreditPricingMigration, applyApimartImageResolutionPricingMigration, applyImage015YuanCreditPricingMigration, migrateApimartPricingDisplayLabel, restoreVideoCreditPricingAfterFlat12, fixSeedancePerSecondUnitFloor, applyOfficialSeedanceFast50Pricing, applyOfficialSeedanceFast51Pricing, applyOfficialSeedanceFastHd61Pricing, applyOfficialSeedanceStandard80Pricing, applyOfficialSeedance25Pricing, applyOfficialChannel2AlignXingyuemengPricing, applyJimengVip80Min800Pricing, applyJimengVipRefVideo130Pricing, applyJimengFast80OffPricing, applyJimengOfficialSync20261012Pricing, applySunoMusic90Pricing, applyMinimaxMusic200Pricing, applyVideoUpscaleSeedvr26Pricing, applyVideoUpscaleFunshion2kPricing, applyVideoUpscaleVolcEnhance20Pricing, applySubtitleErase4Pricing, applyCreditScale1Yuan10CreditsMigration, applyCreditScaleRestore1Yuan100CreditsMigration } from './services/credits.js'
import review from './routes/review.js'
import reviewPublic from './routes/review-public.js'
import { migrateDefaultTeamIfNeeded, ensureOpcTeam } from './services/teams.js'
import { migrateChengmengBaseUrlIfNeeded, migrateChengmengApiKeyIfNeeded, migrateChengmengModelIdsIfNeeded } from './services/chengmeng-migrate.js'
import { migrateChengmengChannel1PreferredEnableIfNeeded } from './utils/chengmeng-model-settings.js'
import { migrateAistarslabChannel3PreferredEnableIfNeeded } from './utils/aistarslab-channel-settings.js'
import { resumeProcessingVideoTasks, resumeVideoSubmitGraceTasks } from './services/video-generation.js'
import { startComfyH3QueueWorker } from './services/comfy-h3-queue.js'
import { startComfyQwenQueueWorker } from './services/comfy-qwen-queue.js'
import { resumeProcessingImageTasks } from './services/image-generation.js'
import { resumePendingMusicGenerations } from './services/apimart-flowmusic.js'
import { resumePendingMusicGenerations as resumePendingApimartSunoGenerations } from './services/apimart-suno.js'
import { resumePendingRunningHubTts } from './services/runninghub-indextts2.js'
import { resumePendingVideoUpscaleJobs } from './services/video-upscale-seedvr2.js'
import { resumePendingSubtitleEraseJobs } from './services/subtitle-erase-runninghub.js'
import { syncOfficialVolcengineKeysFromEnv } from './services/official-volcengine-keys.js'
import { startOfficialChannel2BillSyncWorker } from './services/official-channel2-bill-sync.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '../..')

const app = new Hono()

function isAllowedOrigin(origin: string) {
  if (!origin) return true
  try {
    const url = new URL(origin)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    return true
  } catch { /* ignore */ }
  return false
}

// Middleware
app.use('*', cors({
  origin: (origin) => (isAllowedOrigin(origin) ? origin : 'http://localhost:3013'),
  credentials: true,
  allowHeaders: ['Content-Type', 'Authorization', 'X-Team-Id'],
}))
app.use('*', requestLogger)
app.use('*', errorHandler)

// Health check
app.get('/api/v1/health', (c) => c.json({ status: 'ok', timestamp: new Date().toISOString() }))

// API routes
const api = new Hono<{ Variables: AuthVariables }>()

// Public
api.route('/auth', auth)
api.route('/payments', payments)
api.route('/review/public', reviewPublic)
api.route('/channel-12', comfyH3)
api.route('/comfy-h3', comfyH3) // 旧路径兼容
api.route('/comfy-qwen', comfyQwen)
api.route('/channel-14', comfyQwen)
// 合作商 Agent API（Bearer pk_…，不走用户 JWT）
api.route('/partner/v1', partnerApi)
// WorkBuddy MCP（Bearer yg_/wo_）
api.route('/mcp', mcp)
// LibTV 对齐 Agent-IM OpenAPI
api.route('/openapi', openapiAgent)

// Protected
api.use('/*', requireAuth)
api.route('/agent-keys', agentKeys)
api.route('/partners', partners)
api.route('/users', users)
api.route('/teams', teams)
api.route('/activity-logs', activity)
api.route('/generation-logs', generationLogs)
api.route('/portraits', portraits)
api.route('/dramas', dramas)
api.route('/episodes', episodes)
api.route('/storyboards', storyboards)
api.route('/scenes', scenes)
api.route('/characters', characters)
api.route('/credits', credits)
api.route('/assets', assets)
api.route('/media', media)
api.route('/images', images)
api.route('/jimeng', jimeng)
api.route('/xyq', xyq)
api.route('/coze', coze)
api.route('/funshion', funshion)
api.route('/script-master', scriptMaster)
api.route('/xingyuemeng', xingyuemeng)
api.route('/doubao-training', doubaoTraining)
api.route('/videos', videos)
api.route('/repaint', repaint)
api.route('/narration', narration)
api.route('/script-import', scriptImport)
api.route('/auto-produce', autoProduce)
api.route('/tts/runninghub', ttsRunninghub)
api.route('/tts/runninghub-ref', ttsRunninghubRef)
api.route('/tts', tts)
api.route('/music/suno', musicSuno)
api.route('/music/apimart-suno', musicApimartSuno)
api.route('/subtitle-remover', subtitleRemover)
api.route('/subtitle-erase', subtitleErase)
api.route('/video-upscale', videoUpscale)
api.route('/viral-remake', viralRemake)
api.route('/wedding-film', weddingFilm)
api.route('/review', review)
api.route('/canvas', canvas)
api.route('/director-desk', directorDesk)
api.route('/ip-library', ipLibrary)
api.route('/course', comicCourse)
api.route('/distribution', distribution)
api.route('/order-hall', orderHall)
api.route('/upload', upload)
api.route('/ai-configs', aiConfigs)
api.route('/upstream-error-maps', upstreamErrorMaps)
api.route('/ai-providers', aiProviders)
api.route('/agent-configs', agentConfigs)
api.route('/agent', agent)
api.route('/assistant', assistant)
api.route('/script-assistant', scriptAssistant)
api.route('/compose', compose)
api.route('/merge', merge)
api.route('/grid', grid)
api.route('/skills', skills)
api.route('/prompts', prompts)
api.route('/ai-voices', aiVoices)

app.route('/api/v1', api)

// WorkBuddy OAuth + discovery（供 MCP OAuth 发现，勿挂到 / 以免挡住 SPA）
app.route('/.well-known', oauthWellKnown)
app.route('/oauth', oauth)

// Webhook callbacks (Vidu, etc.) - outside /api/v1
app.route('/webhooks', webhooks)

// Serve static files (storage)
app.use('/static/*', serveStatic({ root: path.join(projectRoot, 'data') }))

// Serve frontend (production build)
const distPath = path.join(projectRoot, 'frontend', 'dist')
app.use('*', serveStatic({ root: distPath }))
app.get('*', serveStatic({ root: distPath, path: 'index.html' }))

const port = Number(process.env.PORT || 5679)
const host = process.env.HOST || '0.0.0.0'
applyCreditPricingDefaultsIfNeeded()
applyImage12CreditPricingMigration()
applyNanoBanana2CreditPricingMigration()
applyApimartImageCreditPricingMigration()
applyApimartImageResolutionPricingMigration()
migrateApimartPricingDisplayLabel()
restoreVideoCreditPricingAfterFlat12()
clampVideoCreditPricingToMinimum()
fixSeedancePerSecondUnitFloor()
applyOfficialSeedanceFast50Pricing()
applyOfficialSeedanceFast51Pricing()
applyOfficialSeedanceFastHd61Pricing()
applyOfficialSeedanceStandard80Pricing()
applyOfficialSeedance25Pricing()
applyOfficialChannel2AlignXingyuemengPricing()
applyJimengVip80Min800Pricing()
applyJimengVipRefVideo130Pricing()
applyJimengFast80OffPricing()
applyXyqCreditPricingMigration()
applyCozeCreditPricingMigration()
applyFunshionCreditPricingMigration()
applyFunshionSeedance25CreditPricingMigration()
applyXingyuemengCreditPricingMigration()
applyAigcccCreditPricingMigration()
applySparkHubCreditPricingMigration()
applyBlobdrawCreditPricingMigration()
applyBlobdrawPp25CreditPricingMigration()
applyBlobdrawMw25CreditPricingMigration()
applyBlobdrawStable3CreditPricingMigration()
applyBlobdrawMm25CreditPricingMigration()
applyComfyH3CreditPricingMigration()
applyComfyH3OneCreditPricingMigration()
ensureSparkHubVideoConfigFromEnv()
ensureBlobdrawVideoConfigFromEnv()
applySunoMusic90Pricing()
applyMinimaxMusic200Pricing()
applyVideoUpscaleSeedvr26Pricing()
applyVideoUpscaleFunshion2kPricing()
applySubtitleErase4Pricing()
/** 必须放在全部定价迁移之后：1:100 → 1:10 缩尺余额/单价/流水 */
applyCreditScale1Yuan10CreditsMigration()
/** 缩尺之后再写通道4/通道10官网同价，避免被 ÷10 */
applyJimengOfficialSync20261012Pricing()
applySparkHubJimengOfficialSync20261012Pricing()
/** 恢复 1:100：余额 / 单价 / 流水 ×10（在 1:10 缩尺与官网同价之后） */
applyCreditScaleRestore1Yuan100CreditsMigration()
/** 特价通道 19 积分/秒：放在 1:100 恢复之后，避免被缩尺改写 */
applySpecialOfferCreditPricingMigration()
/** 通道12：在比例恢复之后压回 1 积分/条（避免被 ×10） */
applyComfyH3OneCreditRestorePricingMigration()
/** 通道11 hss 档：9.8 元起 / 满血 14.8 元，放在比例恢复之后 */
applyBlobdrawHssCreditPricingMigration()
/** 通道11 改挂 DD-2.5-3010（Seedance2.5-DD） */
applyBlobdrawDd25CreditPricingMigration()
/** 通道11 Seedance2.5-DD 本站 980 积分（9.8 元） */
applyBlobdrawDd25_980CreditPricingMigration()
/** 通道11 MiniMax-H3 本站 980 积分（9.8 元） */
applyBlobdrawMinimaxH3CreditPricingMigration()
/** 通道11 wan3.0-video 本站 980 积分（9.8 元） */
applyBlobdrawWan30CreditPricingMigration()
/** 积分明细不展示上游 wan3.0-video */
applyBlobdrawWan30PublicLabelMigration()
/** 生图统一 0.15 元 = 15 积分/张（须在 1:100 恢复之后） */
applyImage015YuanCreditPricingMigration()
/** 火山画质增强大模型：10→20 积分/秒（毛利至少翻倍） */
applyVideoUpscaleVolcEnhance20Pricing()
migrateDefaultTeamIfNeeded()
try {
  const synced = syncCourseEnrollmentStartDates()
  if (synced) console.log(`漫剧实战营开营日已同步：${synced} 条报名记录`)
  const demoEnroll = ensureDemoCourseEnrollment()
  if (demoEnroll) console.log(`漫剧实战营示例学员已报名：enrollment #${demoEnroll.id}`)
} catch (err: any) {
  console.warn('漫剧实战营示例报名跳过:', err?.message || err)
}
try {
  const opcId = ensureOpcTeam()
  console.log(`OPC 审片团队已就绪：#${opcId}`)
} catch (err: any) {
  console.warn('OPC 团队初始化失败:', err?.message || err)
}
migrateChengmengBaseUrlIfNeeded()
migrateChengmengModelIdsIfNeeded()
migrateChengmengApiKeyIfNeeded()
migrateChengmengChannel1PreferredEnableIfNeeded()
migrateAistarslabChannel3PreferredEnableIfNeeded()
resumeVideoSubmitGraceTasks()
resumeProcessingVideoTasks()
resumeProcessingImageTasks()
resumePendingMusicGenerations()
resumePendingApimartSunoGenerations()
resumePendingRunningHubTts()
resumePendingVideoUpscaleJobs()
resumePendingSubtitleEraseJobs()
resumeWeddingFilmOrders()
try {
  const synced = syncOfficialVolcengineKeysFromEnv()
  if (synced.created || synced.updated || synced.billing_updated) {
    console.log(`通道2 火山 Key 已从 env 同步：新建 ${synced.created}，更新 ${synced.updated}，账单凭证 ${synced.billing_updated}`)
  }
} catch (err: any) {
  console.warn('通道2 火山 Key env 同步失败:', err?.message || err)
}
startOfficialChannel2BillSyncWorker()
startComfyH3QueueWorker()
startComfyQwenQueueWorker()

function getLanAddresses() {
  const addrs: string[] = []
  for (const iface of Object.values(os.networkInterfaces())) {
    if (!iface) continue
    for (const item of iface) {
      if (item.family === 'IPv4' && !item.internal) addrs.push(item.address)
    }
  }
  return addrs
}

console.log(`🚀 影光工场 TS server on http://localhost:${port}`)
for (const ip of getLanAddresses()) {
  console.log(`   局域网: http://${ip}:${port}`)
}
serve({ fetch: app.fetch, port, hostname: host })
