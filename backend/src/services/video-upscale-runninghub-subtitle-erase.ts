/**
 * 通道视频卡片去字幕：RunningHub LTX2.3 + 火山精细版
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
  RunningHubClient,
  pickAudioResult,
  type RunningHubTaskResultItem,
} from './runninghub-client.js'
import { resolveRunningHubIndexTts2Config } from './runninghub-indextts2-config.js'
import {
  RUNNINGHUB_SUBTITLE_ERASE_INSTANCE_TYPE,
  RUNNINGHUB_SUBTITLE_ERASE_VIDEO_NODE,
  RUNNINGHUB_SUBTITLE_ERASE_WEBAPP_ID,
  VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE,
  VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE,
  isVideoUpscaleRhSubtitleEraseInstance,
  resolveSubtitleEraseEngineFromInstanceType,
  resolveVolcEncodeMode,
  resolveVolcEraseType,
} from '../constants/runninghub-subtitle-erase.js'
import { RUNNINGHUB_CONCURRENCY, withRunningHubSlot } from './runninghub-concurrency.js'
import {
  VolcOfficialSubtitleEraseClient,
  toVolcOfficialEncodeMode,
  toVolcOfficialMode,
} from './volc-subtitle-erase-mediakit.js'

const POLL_MS = 4000
const TIMEOUT_MS = 60 * 60_000
const activeJobs = new Set<number>()

export function isRunningHubVideoSubtitleEraseInstance(instanceType?: string | null): boolean {
  return isVideoUpscaleRhSubtitleEraseInstance(instanceType)
}

function pickVideoResult(results: RunningHubTaskResultItem[] | null | undefined): string | null {
  if (!results?.length) return null
  for (const item of results) {
    const url = String(item?.url || '').trim()
    if (!url) continue
    const typ = String(item?.outputType || '').toLowerCase()
    if (typ.includes('mp4') || typ.includes('video') || /\.mp4(\?|$)/i.test(url)) return url
  }
  for (const item of results) {
    const url = String(item?.url || '').trim()
    if (url) return url
  }
  return pickAudioResult(results)
}

function extractRemoteFailureMessage(status: {
  errorMessage?: string
  failedReason?: unknown
}): string {
  const reason = status.failedReason as Record<string, unknown> | null | undefined
  const exceptionMessage = String(reason?.exception_message || '').trim()
  if (exceptionMessage) {
    return (exceptionMessage.split(/\r?\n/).map(s => s.trim()).find(Boolean) || exceptionMessage).slice(0, 120)
  }
  return String(status.errorMessage || '').trim() || '去字幕任务失败'
}

function publicError(message: string) {
  const raw = String(message || '').trim() || '处理失败'
  if (/MEDIAKIT_API_KEY|AI MediaKit|mediakit|方舟 ark/i.test(raw)) {
    return '火山精细版未配置 MEDIAKIT_API_KEY（AI MediaKit API Key，不是方舟 ark- Key），请联系管理员'
  }
  if (/企业|共享|permission|unauthorized|401|403|ApiKey\.Invalid|invalid.*api.?key/i.test(raw)) {
    return '火山精细版鉴权失败：请配置有效的 AI MediaKit API Key（控制台 imp/ai-mediakit）'
  }
  if (/OOM|显存不足|out of memory|OOM_KILLED/i.test(raw)) {
    return '上游显存不足，请缩短视频、降低分辨率后重试（积分已自动退回）'
  }
  if (/显存不足|并发已满|queue limit/i.test(raw)) return raw
  if (/SAM3Propagate|unexpected keyword|video_model|工作流运行失败/i.test(raw)) {
    return '上游工作流异常，积分将自动退回。请稍后重试或联系管理员'
  }
  if (/runninghub|webapp|openapi|comfy/i.test(raw)) {
    if (/超时/.test(raw)) return '任务超时，请稍后重试'
    if (/上传/.test(raw)) return '视频上传失败，请稍后重试'
    return '处理失败，请稍后重试'
  }
  return raw
}

async function failJob(jobId: number, message: string, creditTxId?: number | null, opts?: { refund?: boolean }) {
  db.update(schema.videoUpscaleJobs).set({
    status: 'failed',
    errorMsg: message,
    progress: 0,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  if (opts?.refund !== false && creditTxId) {
    try {
      tryRefundCharge(creditTxId, {
        summary: '去字幕失败退款',
        metadata: { reason: message },
      })
    } catch (err: any) {
      logTaskError('VideoSubtitleErase', 'refund-failed', { jobId, error: String(err?.message || err) })
    }
  }
}

async function finalizeSuccessFromUrl(jobId: number, taskId: string, remoteUrl: string) {
  const url = String(remoteUrl || '').trim()
  if (!url) throw new Error('任务成功但未返回视频地址')
  const localPath = await downloadFile(url, 'videos/subtitle-erased', { syncOss: true })
  db.update(schema.videoUpscaleJobs).set({
    status: 'completed',
    progress: 100,
    outputVideoPath: localPath,
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()
  logTaskSuccess('VideoSubtitleErase', 'done', { jobId, taskId, localPath })
}

async function finalizeSuccess(jobId: number, taskId: string, results: RunningHubTaskResultItem[] | null | undefined) {
  const remoteUrl = pickVideoResult(results)
  if (!remoteUrl) throw new Error('任务成功但未返回视频地址')
  await finalizeSuccessFromUrl(jobId, taskId, remoteUrl)
}

async function pollOfficialVolcTask(jobId: number, taskId: string) {
  const client = VolcOfficialSubtitleEraseClient.fromConfig()
  db.update(schema.videoUpscaleJobs).set({
    status: 'processing',
    progress: Math.max(20, 0),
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
      const err = new Error(lastStatus.errorMessage || '去字幕任务失败') as Error & { upstreamFailed?: boolean }
      err.upstreamFailed = true
      throw err
    }
    await new Promise(r => setTimeout(r, POLL_MS))
  }
  throw new Error('任务超时，请稍后重试')
}

async function pollExistingRemoteTask(jobId: number, taskId: string, engine: 'ltx' | 'volc_pro' = 'ltx') {
  if (engine === 'volc_pro') {
    await pollOfficialVolcTask(jobId, taskId)
    return
  }

  const cfg = resolveRunningHubIndexTts2Config()
  const client = new RunningHubClient(cfg.apiKey, cfg.apiBase)

  db.update(schema.videoUpscaleJobs).set({
    status: 'processing',
    progress: Math.max(20, 0),
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const started = Date.now()
  while (Date.now() - started < TIMEOUT_MS) {
    const lastStatus = await client.queryTask(taskId)
    const st = String(lastStatus.status || '').toUpperCase()
    const elapsedRatio = Math.min(0.7, (Date.now() - started) / TIMEOUT_MS)
    const progress = Math.max(20, Math.min(90, Math.round(20 + elapsedRatio * 70)))
    db.update(schema.videoUpscaleJobs).set({
      progress,
      updatedAt: now(),
    }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

    if (st === 'SUCCESS') {
      await finalizeSuccess(jobId, taskId, lastStatus.results)
      return
    }
    if (st === 'FAILED' || st === 'ERROR' || st === 'CANCELLED') {
      const err = new Error(extractRemoteFailureMessage(lastStatus)) as Error & { upstreamFailed?: boolean }
      err.upstreamFailed = true
      throw err
    }
    await new Promise(r => setTimeout(r, POLL_MS))
  }
  throw new Error('任务超时，请稍后重试')
}

async function resolveOfficialPublicVideoUrl(relativePath: string): Promise<string> {
  try {
    const ossUrl = await resolveMediaUrlForExternalApi(relativePath)
    if (ossUrl) return ossUrl
  } catch {
    /* fall through */
  }
  throw new Error('无法生成公网视频地址：火山官方去字幕需要可访问 URL，请配置 OSS 或 PUBLIC_BASE_URL')
}

async function submitVolcPro(
  jobId: number,
  abs: string,
  sourcePath: string,
) {
  logTaskStart('VideoSubtitleErase', 'volc-official-upload', { jobId, path: sourcePath })
  db.update(schema.videoUpscaleJobs).set({
    status: 'uploading',
    progress: 5,
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const videoUrl = await resolveOfficialPublicVideoUrl(sourcePath)
  db.update(schema.videoUpscaleJobs).set({
    status: 'processing',
    progress: 15,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const client = VolcOfficialSubtitleEraseClient.fromConfig()
  const eraseType = resolveVolcEraseType('subtitle')
  const encodeMode = resolveVolcEncodeMode('quality')
  const submitted = await client.submit({
    videoUrl,
    mode: toVolcOfficialMode(eraseType),
    encodeMode: toVolcOfficialEncodeMode(encodeMode),
    clientToken: `vue-${jobId}-${Date.now()}`,
  })
  const taskId = submitted.taskId
  if (!taskId) throw new Error('提交任务失败，请稍后重试')

  db.update(schema.videoUpscaleJobs).set({
    remoteTaskId: taskId,
    progress: 20,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  logTaskProgress('VideoSubtitleErase', 'submitted', {
    jobId,
    taskId,
    engine: 'volc_pro',
    backend: 'volc_official',
    instanceType: VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE,
  })
  await pollOfficialVolcTask(jobId, taskId)
}

async function submitLtx(
  client: RunningHubClient,
  jobId: number,
  abs: string,
  sourcePath: string,
) {
  logTaskStart('VideoSubtitleErase', 'ltx-upload', { jobId, path: sourcePath })
  db.update(schema.videoUpscaleJobs).set({
    status: 'uploading',
    progress: 5,
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const uploaded = await client.uploadForComfyInput(abs)
  const fileRef = String(uploaded.fileName || uploaded.download_url || '').trim()
  if (!fileRef) throw new Error('视频上传失败，请稍后重试')

  db.update(schema.videoUpscaleJobs).set({
    status: 'processing',
    progress: 15,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  const submitted = await client.runAiApp({
    webappId: RUNNINGHUB_SUBTITLE_ERASE_WEBAPP_ID,
    instanceType: RUNNINGHUB_SUBTITLE_ERASE_INSTANCE_TYPE,
    nodeInfoList: [
      {
        nodeId: RUNNINGHUB_SUBTITLE_ERASE_VIDEO_NODE.nodeId,
        fieldName: RUNNINGHUB_SUBTITLE_ERASE_VIDEO_NODE.fieldName,
        fieldValue: fileRef,
      },
    ],
  })

  const taskId = submitted.taskId
  if (!taskId) throw new Error('提交任务失败，请稍后重试')

  db.update(schema.videoUpscaleJobs).set({
    remoteTaskId: taskId,
    progress: 20,
    updatedAt: now(),
  }).where(eq(schema.videoUpscaleJobs.id, jobId)).run()

  logTaskProgress('VideoSubtitleErase', 'submitted', {
    jobId,
    taskId,
    engine: 'ltx',
    webappId: RUNNINGHUB_SUBTITLE_ERASE_WEBAPP_ID,
    instanceType: VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE,
  })
  await pollExistingRemoteTask(jobId, taskId)
}

export async function processRunningHubVideoSubtitleEraseJob(jobId: number) {
  if (activeJobs.has(jobId)) return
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

    const engine = resolveSubtitleEraseEngineFromInstanceType(row.instanceType)
    const existingTaskId = String(row.remoteTaskId || '').trim()
    if (existingTaskId) {
      await pollExistingRemoteTask(jobId, existingTaskId, engine)
      return
    }
    if (row.status === 'failed') return

    // 火山官方不占 RunningHub 槽位；LTX 仍走 RH 并发
    if (engine === 'volc_pro') {
      await submitVolcPro(jobId, abs, String(row.sourceVideoPath))
      return
    }

    await withRunningHubSlot('upscale', async () => {
      const [fresh] = db.select().from(schema.videoUpscaleJobs)
        .where(eq(schema.videoUpscaleJobs.id, jobId))
        .all()
      const freshTaskId = String(fresh?.remoteTaskId || '').trim()
      if (freshTaskId) {
        await pollExistingRemoteTask(jobId, freshTaskId, 'ltx')
        return
      }

      const cfg = resolveRunningHubIndexTts2Config()
      const client = new RunningHubClient(cfg.apiKey, cfg.apiBase)
      await submitLtx(client, jobId, abs, String(row.sourceVideoPath))
    }, { jobId })
  } catch (err: any) {
    const [row] = db.select().from(schema.videoUpscaleJobs)
      .where(eq(schema.videoUpscaleJobs.id, jobId))
      .all()
    const msg = String(err?.message || err || '处理失败')
    logTaskError('VideoSubtitleErase', 'failed', { jobId, error: msg })
    const hasRemote = !!String(row?.remoteTaskId || '').trim()
    const shouldRefund = !hasRemote || err?.upstreamFailed === true
    await failJob(jobId, publicError(msg), row?.creditTransactionId, { refund: shouldRefund })
  } finally {
    activeJobs.delete(jobId)
  }
}
