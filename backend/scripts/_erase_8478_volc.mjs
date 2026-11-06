/**
 * #8478 无橙星资源（通道5成片回填）。改走火山精细版去字幕。
 *   cd /opt/hongguoduanju/backend && npx tsx scripts/_erase_8478_volc.mjs
 */
import 'dotenv/config'
import fs from 'fs'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits, getActionCost } from '../src/services/credits.ts'
import { CREDIT_ACTIONS, resolveSubtitleEraseCreditCost } from '../src/constants/credit-actions.ts'
import { VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE } from '../src/constants/runninghub-subtitle-erase.ts'
import { resolveVolcOfficialSubtitleEraseConfig } from '../src/services/volc-subtitle-erase-mediakit.ts'
import { processVideoUpscaleJob } from '../src/services/video-upscale-seedvr2.ts'
import { resolveMediaFilePath } from '../src/utils/media-path.ts'

const VIDEO_ID = 8478
const USER_ID = 1

const cfg = resolveVolcOfficialSubtitleEraseConfig()
console.log('volc backend', cfg.backend, 'source', cfg.source)

const [video] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, VIDEO_ID)).all()
if (!video) throw new Error(`video ${VIDEO_ID} missing`)
if (video.status !== 'completed') throw new Error(`video ${VIDEO_ID} status=${video.status}`)

const sourcePath = String(video.localPath || '').replace(/^\/+/, '') || ''
if (!sourcePath) throw new Error('no local_path')
const abs = resolveMediaFilePath(sourcePath)
if (!abs || !fs.existsSync(abs)) throw new Error(`file missing: ${sourcePath} -> ${abs}`)
const fileSize = fs.statSync(abs).size
const duration = Number(video.duration) || 15
const billedSeconds = Math.max(1, Math.ceil(duration))
const cost = getActionCost(CREDIT_ACTIONS.SUBTITLE_ERASE, billedSeconds)
  || resolveSubtitleEraseCreditCost(duration)

console.log({
  video: VIDEO_ID,
  provider: video.provider,
  sourcePath,
  abs,
  fileSize,
  duration,
  cost,
})

const jobs = db.select().from(schema.videoUpscaleJobs)
  .where(eq(schema.videoUpscaleJobs.videoGenerationId, VIDEO_ID))
  .all()
const teamId = jobs.sort((a, b) => Number(b.id) - Number(a.id))[0]?.teamId ?? 2
const existing = jobs.filter((j) => String(j.instanceType || '') === VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE
  && !j.deletedAt
  && (j.status === 'queued' || j.status === 'uploading' || j.status === 'processing' || j.status === 'completed'))
  .sort((a, b) => Number(b.id) - Number(a.id))
if (existing[0]?.status === 'completed') {
  console.log('already completed volc job', existing[0].id, existing[0].outputVideoPath)
  process.exit(0)
}
if (existing[0] && (existing[0].status === 'queued' || existing[0].status === 'uploading' || existing[0].status === 'processing')) {
  console.log('resume existing volc job', existing[0].id, existing[0].status)
  await processVideoUpscaleJob(existing[0].id)
} else {
  const billed = chargeCredits(USER_ID, CREDIT_ACTIONS.SUBTITLE_ERASE, {
    quantity: billedSeconds,
    dramaId: video.dramaId ?? undefined,
    resourceType: 'video_generation',
    resourceId: VIDEO_ID,
    summary: `视频去字幕·火山精细版 #${VIDEO_ID}.mp4`,
    flatCost: cost,
    metadata: {
      video_generation_id: VIDEO_ID,
      duration_sec: duration,
      billing_unit: 'second',
      engine: 'volc_pro',
      source: 'agent_8478_funshion_fallback',
    },
  })
  if (!billed.ok) throw new Error(billed.message || 'charge failed')
  console.log('charged', billed.cost, 'balance', billed.balance, 'tx', billed.transactionId)

  const ts = now()
  const insert = db.insert(schema.videoUpscaleJobs).values({
    title: `视频去字幕·火山精细版 #${VIDEO_ID}.mp4`,
    userId: USER_ID,
    teamId,
    videoGenerationId: VIDEO_ID,
    status: 'queued',
    sourceVideoPath: sourcePath.startsWith('static/') ? sourcePath : `static/${sourcePath}`,
    durationSec: duration,
    fileSize,
    instanceType: VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE,
    creditTransactionId: billed.transactionId ?? null,
    progress: 0,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const jobId = Number(insert.lastInsertRowid)
  console.log('created job', jobId)
  await processVideoUpscaleJob(jobId)
}

const [done] = db.select().from(schema.videoUpscaleJobs)
  .where(eq(schema.videoUpscaleJobs.videoGenerationId, VIDEO_ID))
  .all()
  .filter((j) => String(j.instanceType || '') === VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE)
  .sort((a, b) => Number(b.id) - Number(a.id))
console.log('final job', done && {
  id: done.id,
  status: done.status,
  progress: done.progress,
  output: done.outputVideoPath,
  error: done.errorMsg,
  remote: done.remoteTaskId,
})
