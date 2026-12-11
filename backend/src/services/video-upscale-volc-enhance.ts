/**
 * 工具箱视频超分 · 火山画质增强（大模型版）
 * MediaKit POST /api/v1/tools/enhance-video-generative
 */
import { and, eq, isNull } from 'drizzle-orm'
import fs from 'fs'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { downloadFile } from '../utils/storage.js'
import { ensureLocalMediaPath, resolveMediaFilePath } from '../utils/media-path.js'
import { resolveMediaUrlForExternalApi } from '../utils/oss-upload.js'
import { tryRefundCharge } from '../utils/credit-charge.js'
import { logTaskError, logTaskProgress, logTaskStart, logTaskSuccess } from '../utils/task-logger.js'
import {
  VOLC_ENHANCE_DEFAULT_BITRATE,
  VOLC_MEDIAKIT_ENHANCE_GENERATIVE_INSTANCE_TYPE,
  isVolcEnhanceGenerativeInstance,
  parseVolcEnhanceResolutionFromInstance,
} from '../constants/volc-video-enhance.js'
import {
  VolcOfficialSubtitleEraseClient,
  hasVolcOfficialSubtitleEraseConfig,
} from './volc-subtitle-erase-mediakit.js'

const POLL_MS = 4000
const TIMEOUT_MS = 60 * 60_000
const activeJobs = new Set<number>()

export { isVolcEnhanceGenerativeInstance }

function publicError(message: string) {
  const raw = String(message || '').trim() || '处理失败'
  if (/MEDIAKIT_API_KEY|AI MediaKit|mediakit|方舟 ark|仅支持 AI MediaKit/i.test(raw)) {
    return '火山大模型增强未配置 MEDIAKIT_API_KEY（AI MediaKit API Key，不是方舟 ark- Key），请联系管理员'
  }
  if (/企业|共享|permission|unauthorized|401|403|ApiKey\.Invalid|invalid.*api.?key/i.test(raw)) {
    return '火山大模型增强鉴权失败：请配置有效的 AI MediaKit API Key'
  }
  if (/公网视频地址|PUBLIC_BASE_URL|OSS/i.test(raw)) return raw
  if (/超时/.test(raw)) return '任务超时，请稍后重试'
  return raw.length > 160 ? `${raw.slice(0, 160)}…` : raw
}

async function failJob(jobId: number, message: string, creditTxId?: number | null, opts?: { refund?: boolean }) {
  db.update(schema.videoUpscaleJobs).set({
    status: 'failed',
    errorMsg: publicError(message),
    progress: 0,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  if (opts?.refund !== false && creditTxId) {
    try {
      tryRefundCharge(creditTxId, {
        summary: '火山画质增强失败退款',
        metadata: { reason: message },
      })
    } catch (err: any) {
      logTaskError('VolcEnhance', 'refund-failed', { jobId, error: String(err?.message || err) })
    }
  }
}

async function finalizeSuccessFromUrl(jobId: number, taskId: string, remoteUrl: string) {
  const url = String(remoteUrl || '').trim()
  if (!url) throw new Error('任务成功但未返回视频地址')
  const localPath = await downloadFile(url, 'videos/upscaled', { syncOss: true })
  db.update(schema.videoUpscaleJobs).set({
    status: 'completed',
    progress: 100,
    outputVideoPath: localPath,
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()
  logTaskSuccess('VolcEnhance', 'done', { jobId, taskId, localPath })
}

async function pollTask(jobId: number, taskId: string) {
  const client = VolcOfficialSubtitleEraseClient.fromConfig()
  db.update(schema.videoUpscaleJobs).set({
    status: 'processing',
    progress: 20,
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const started = Date.now()
  while (Date.now() - started < TIMEOUT_MS) {
    const lastStatus = await client.query(taskId)
    const st = String(lastStatus.status || '').toLowerCase()
    const elapsedRatio = Math.min(0.7, (Date.now() - started) / TIMEOUT_MS)
    const progress = Math.max(20, Math.min(90, Math.round(20 + elapsedRatio * 70)))
    db.update(schema.videoUpscaleJobs).set({
      progress,
      updatedAt: now(),
    }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

    if (st === 'completed' || st === 'success' || st === 'succeeded') {
      await finalizeSuccessFromUrl(jobId, taskId, String(lastStatus.videoUrl || ''))
      return
    }
    if (st === 'failed' || st === 'error' || st === 'canceled' || st === 'cancelled') {
      const err = new Error(lastStatus.errorMessage || '画质增强任务失败') as Error & { upstreamFailed?: boolean }
      err.upstreamFailed = true
      throw err
    }
    await new Promise(r => setTimeout(r, POLL_MS))
  }
  throw new Error('任务超时，请稍后重试')
}

async function resolvePublicVideoUrl(relativePath: string): Promise<string> {
  try {
    const ossUrl = await resolveMediaUrlForExternalApi(relativePath)
    if (ossUrl) return ossUrl
  } catch {
    /* fall through */
  }
  throw new Error('无法生成公网视频地址：火山大模型增强需要可访问 URL，请配置 OSS 或 PUBLIC_BASE_URL')
}

async function submitAndPoll(jobId: number, sourcePath: string, instanceType?: string | null) {
  logTaskStart('VolcEnhance', 'upload', { jobId, path: sourcePath })
  db.update(schema.videoUpscaleJobs).set({
    status: 'uploading',
    progress: 5,
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const videoUrl = await resolvePublicVideoUrl(sourcePath)
  db.update(schema.videoUpscaleJobs).set({
    status: 'processing',
    progress: 15,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const resolution = parseVolcEnhanceResolutionFromInstance(instanceType)
  const client = VolcOfficialSubtitleEraseClient.fromConfig()
  const submitted = await client.submitEnhanceGenerative({
    videoUrl,
    resolution,
    bitrateLevel: VOLC_ENHANCE_DEFAULT_BITRATE,
    clientToken: `vue-${jobId}-${Date.now()}`,
  })
  const taskId = submitted.taskId
  if (!taskId) throw new Error('提交任务失败，请稍后重试')

  db.update(schema.videoUpscaleJobs).set({
    remoteTaskId: taskId,
    progress: 20,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  logTaskProgress('VolcEnhance', 'submitted', {
    jobId,
    taskId,
    resolution,
    instanceType: instanceType || VOLC_MEDIAKIT_ENHANCE_GENERATIVE_INSTANCE_TYPE,
  })
  await pollTask(jobId, taskId)
}

export async function processVolcEnhanceJob(jobId: number) {
  if (activeJobs.has(jobId)) return
  if (!hasVolcOfficialSubtitleEraseConfig()) {
    await failJob(jobId, '火山大模型增强未配置 MEDIAKIT_API_KEY')
    return
  }

  activeJobs.add(jobId)
  try {
    const [row] = db.select().from(schema.videoUpscaleJobs)
      .where(and(eq(schema.videoUpscaleJobs.id, jobId), isNull(schema.videoUpscaleJobs.deletedAt)))
      .all()
    if (!row || !row.sourceVideoPath) return
    if (row.status === 'completed') return

    const abs = await ensureLocalMediaPath(row.sourceVideoPath)
    if (!abs) {
      await failJob(jobId, '源视频文件不存在', row.creditTransactionId)
      return
    }

    if (row.remoteTaskId) {
      await pollTask(jobId, row.remoteTaskId)
      return
    }

    await submitAndPoll(jobId, row.sourceVideoPath, row.instanceType)
  } catch (err: any) {
    const [row] = db.select().from(schema.videoUpscaleJobs)
      .where(eq(schema.videoUpscaleJobs.id, jobId))
      .all()
    const msg = String(err?.message || err || '处理失败')
    logTaskError('VolcEnhance', 'failed', { jobId, error: msg })
    await failJob(jobId, msg, row?.creditTransactionId)
  } finally {
    activeJobs.delete(jobId)
  }
}
