import { Hono } from 'hono'
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import ffmpeg from 'fluent-ffmpeg'
import { db, schema } from '../db/index.js'
import { success, badRequest, notFound, created, now, forbidden } from '../utils/response.js'
import { downloadFile, saveUploadedFile } from '../utils/storage.js'
import { ensureFfmpegConfigured } from '../utils/ffmpeg-path.js'
import { ensureLocalMediaPath, resolveMediaFilePath } from '../utils/media-path.js'
import { getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import { resolveActiveTeamId } from '../services/team-access.js'
import { getTeamMemberUserIds } from '../services/team-audit.js'
import { userCanAccessGeneration } from '../services/drama-shares.js'
import {
  mimeForStaticPath,
  openMediaReadStream,
  sanitizeDownloadFilename,
} from '../utils/media-download.js'
import { Readable } from 'stream'
import fs from 'fs'
import { tryChargeUser } from '../utils/credit-charge.js'
import { getActionCost, getUserBalance } from '../services/credits.js'
import {
  CREDIT_ACTIONS,
  resolveVideoUpscaleSeedvr2CreditCost,
  resolveVideoUpscaleFunshion2kCreditCost,
  resolveVideoUpscaleVolcEnhanceCreditCost,
  resolveSubtitleEraseCreditCost,
  VIDEO_UPSCALE_SEEDVR2_CREDITS_PER_SECOND,
  VIDEO_UPSCALE_VOLC_ENHANCE_CREDITS_PER_SECOND,
} from '../constants/credit-actions.js'
import {
  RUNNINGHUB_SEEDVR2_INSTANCE_TYPE,
  SEEDVR2_MAX_DURATION_SEC,
  SEEDVR2_MAX_FILE_BYTES,
  SEEDVR2_MAX_FILES_PER_BATCH,
} from '../constants/runninghub-seedvr2.js'
import {
  VOLC_ENHANCE_DEFAULT_RESOLUTION,
  VOLC_ENHANCE_MAX_DURATION_SEC,
  VOLC_ENHANCE_MAX_FILE_BYTES,
  VOLC_ENHANCE_MAX_FILES_PER_BATCH,
  VOLC_ENHANCE_RESOLUTIONS,
  VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PROVIDER,
  encodeVolcEnhanceInstanceType,
  isVolcEnhanceGenerativeInstance,
  resolveVideoUpscaleEngine,
  resolveVolcEnhanceResolution,
} from '../constants/volc-video-enhance.js'
import { hasVolcOfficialSubtitleEraseConfig } from '../services/volc-subtitle-erase-mediakit.js'
import { hasFunshionVideoResHint } from '../services/funshion-web-client.js'
import {
  FUNSHION_ENHANCE_CLARITY,
  FUNSHION_ENHANCE_INSTANCE_TYPE,
  FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE,
  FUNSHION_SUBTITLE_ERASE_TIP,
  FUNSHION_SUBTITLE_ERASE_FREE_WINDOW_MS,
} from '../constants/funshion-web.js'
import {
  RUNNINGHUB_SUBTITLE_ERASE_PROVIDER,
  RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_PROVIDER,
  SUBTITLE_ERASE_MAX_FILE_BYTES,
  VIDEO_UPSCALE_RH_SUBTITLE_ERASE_INSTANCE_TYPES,
  VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE,
  VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE,
  isVideoUpscaleRhSubtitleEraseInstance,
  resolveSubtitleEraseEngine,
  resolveSubtitleEraseMaxDurationSec,
  resolveVideoUpscaleSubtitleEraseInstanceType,
} from '../constants/runninghub-subtitle-erase.js'
import { resolveRunningHubIndexTts2Config } from '../services/runninghub-indextts2-config.js'
import {
  AVG_UPSCALE_JOB_SEC,
  formatVideoUpscaleJob,
  formatVideoUpscaleJobs,
  processVideoUpscaleJob,
} from '../services/video-upscale-seedvr2.js'
import {
  getRunningHubConcurrencySnapshot,
  RUNNINGHUB_CONCURRENCY,
} from '../services/runninghub-concurrency.js'

const app = new Hono<{ Variables: AuthVariables }>()

async function probeVideoDuration(relativePath: string): Promise<number> {
  const filePath = await ensureLocalMediaPath(relativePath)
  if (!filePath) return 0
  ensureFfmpegConfigured()
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        resolve(0)
        return
      }
      const duration = Number(metadata.format?.duration || 0)
      resolve(duration > 0 ? Math.round(duration * 10) / 10 : 0)
    })
  })
}

function assertAccess(c: Parameters<typeof getAuthUser>[0], row: typeof schema.videoUpscaleJobs.$inferSelect) {
  const user = getAuthUser(c)
  const teamId = resolveActiveTeamId(c, user)
  if (user.role === 'admin') return user
  if (row.userId === user.id) return user
  if (teamId != null && row.teamId === teamId) return user
  return null
}

function resolveSeedvr2CreditsPerSecond() {
  return getActionCost(CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2, 1) || VIDEO_UPSCALE_SEEDVR2_CREDITS_PER_SECOND
}

function resolveVolcEnhanceCreditsPerSecond() {
  return getActionCost(CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE, 1) || VIDEO_UPSCALE_VOLC_ENHANCE_CREDITS_PER_SECOND
}

function resolveCreditsPerSecond(engine?: string | null) {
  if (resolveVideoUpscaleEngine(engine) === 'volc_enhance') return resolveVolcEnhanceCreditsPerSecond()
  return resolveSeedvr2CreditsPerSecond()
}

function resolveSeedvr2Ready(): { ready: boolean; detail: string } {
  try {
    resolveRunningHubIndexTts2Config()
    return { ready: true, detail: '已就绪' }
  } catch {
    return { ready: false, detail: 'SeedVR2 暂未就绪，请联系管理员' }
  }
}

// GET /video-upscale/meta
app.get('/meta', (c) => {
  const seedvr2 = resolveSeedvr2Ready()
  const volcReady = hasVolcOfficialSubtitleEraseConfig()
  const ready = seedvr2.ready || volcReady
  const detail = ready
    ? '已就绪'
    : '服务暂未就绪：SeedVR2 需 RunningHub；火山大模型需 MEDIAKIT_API_KEY'
  const creditsPerSecond = resolveSeedvr2CreditsPerSecond()
  const concurrency = getRunningHubConcurrencySnapshot()
  return success(c, {
    ready,
    detail,
    default_engine: 'seedvr2',
    max_files: SEEDVR2_MAX_FILES_PER_BATCH,
    max_duration_sec: SEEDVR2_MAX_DURATION_SEC,
    max_duration_sec_by_engine: {
      seedvr2: SEEDVR2_MAX_DURATION_SEC,
      volc_enhance: VOLC_ENHANCE_MAX_DURATION_SEC,
    },
    max_file_bytes: SEEDVR2_MAX_FILE_BYTES,
    max_file_bytes_by_engine: {
      seedvr2: SEEDVR2_MAX_FILE_BYTES,
      volc_enhance: VOLC_ENHANCE_MAX_FILE_BYTES,
    },
    credits_per_second: creditsPerSecond,
    credits_per_second_by_engine: {
      seedvr2: creditsPerSecond,
      volc_enhance: resolveVolcEnhanceCreditsPerSecond(),
    },
    resolutions: VOLC_ENHANCE_RESOLUTIONS,
    default_resolution: VOLC_ENHANCE_DEFAULT_RESOLUTION,
    accept: 'video/mp4,.mp4',
    avg_job_sec: AVG_UPSCALE_JOB_SEC,
    engines: [
      {
        value: 'seedvr2',
        label: 'SeedVR2',
        description: 'RunningHub SeedVR2 超分',
        ready: seedvr2.ready,
        max_duration_sec: SEEDVR2_MAX_DURATION_SEC,
      },
      {
        value: 'volc_enhance',
        label: '火山大模型版',
        description: '火山 AI MediaKit 画质增强（大模型版）；需 MEDIAKIT_API_KEY',
        ready: volcReady,
        max_duration_sec: VOLC_ENHANCE_MAX_DURATION_SEC,
      },
    ],
    concurrency: {
      upscale_limit: RUNNINGHUB_CONCURRENCY.upscale,
      tts_limit: RUNNINGHUB_CONCURRENCY.tts,
      account_total: RUNNINGHUB_CONCURRENCY.total,
      active_upscale: concurrency.active.upscale,
      active_tts: concurrency.active.tts,
      waiting: concurrency.waiting,
    },
  })
})

// GET /video-upscale/balance — 当前积分（页面「账户剩余」）
app.get('/balance', (c) => {
  const user = getAuthUser(c)
  const engine = resolveVideoUpscaleEngine(c.req.query('engine'))
  return success(c, {
    balance: getUserBalance(user.id),
    credits_per_second: resolveCreditsPerSecond(engine),
    credits_per_second_by_engine: {
      seedvr2: resolveSeedvr2CreditsPerSecond(),
      volc_enhance: resolveVolcEnhanceCreditsPerSecond(),
    },
  })
})

// GET /video-upscale — 任务列表
app.get('/', (c) => {
  const user = getAuthUser(c)
  const status = String(c.req.query('status') || '').trim()
  const range = String(c.req.query('range') || 'week').trim() // week | month | all
  const limit = Math.min(50, Math.max(1, Number(c.req.query('limit') || 20) || 20))
  const offset = Math.max(0, Number(c.req.query('offset') || 0) || 0)

  const conditions = [isNull(schema.videoUpscaleJobs.deletedAt)]
  if (user.role !== 'admin') {
    conditions.push(eq(schema.videoUpscaleJobs.userId, user.id))
  }
  if (status && status !== 'all') {
    if (status === 'processing') {
      conditions.push(sql`${schema.videoUpscaleJobs.status} IN ('queued','uploading','processing')`)
    } else {
      conditions.push(eq(schema.videoUpscaleJobs.status, status))
    }
  }
  if (range === 'week') {
    conditions.push(sql`${schema.videoUpscaleJobs.createdAt} >= datetime('now', '-7 days')`)
  } else if (range === 'month') {
    conditions.push(sql`${schema.videoUpscaleJobs.createdAt} >= datetime('now', '-30 days')`)
  }

  const where = and(...conditions)
  const rows = db.select().from(schema.videoUpscaleJobs)
    .where(where)
    .orderBy(desc(schema.videoUpscaleJobs.id))
    .limit(limit)
    .offset(offset)
    .all()

  const statsBase = [isNull(schema.videoUpscaleJobs.deletedAt)]
  if (user.role !== 'admin') statsBase.push(eq(schema.videoUpscaleJobs.userId, user.id))
  const all = db.select({
    status: schema.videoUpscaleJobs.status,
  }).from(schema.videoUpscaleJobs).where(and(...statsBase)).all()

  let processing = 0
  let completed = 0
  let failed = 0
  for (const item of all) {
    if (item.status === 'completed') completed += 1
    else if (item.status === 'failed') failed += 1
    else processing += 1
  }

  return success(c, {
    items: formatVideoUpscaleJobs(rows),
    total: all.length,
    stats: { processing, completed, failed, total: all.length },
    pagination: { limit, offset, has_more: offset + rows.length < all.length },
  })
})

// POST /video-upscale — 上传并提交（支持多文件，字段名 files）
app.post('/', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.parseBody({ all: true })
  const engine = resolveVideoUpscaleEngine(typeof body.engine === 'string' ? body.engine : null)
  const resolution = resolveVolcEnhanceResolution(typeof body.resolution === 'string' ? body.resolution : null)
  const isVolc = engine === 'volc_enhance'

  if (isVolc) {
    if (!hasVolcOfficialSubtitleEraseConfig()) {
      return badRequest(c, '火山大模型增强未配置 MEDIAKIT_API_KEY，请联系管理员')
    }
  } else {
    try {
      resolveRunningHubIndexTts2Config()
    } catch {
      return badRequest(c, '服务暂未就绪，请联系管理员')
    }
  }

  const maxFiles = isVolc ? VOLC_ENHANCE_MAX_FILES_PER_BATCH : SEEDVR2_MAX_FILES_PER_BATCH
  const maxBytes = isVolc ? VOLC_ENHANCE_MAX_FILE_BYTES : SEEDVR2_MAX_FILE_BYTES
  const maxDuration = isVolc ? VOLC_ENHANCE_MAX_DURATION_SEC : SEEDVR2_MAX_DURATION_SEC
  const creditAction = isVolc ? CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE : CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2
  const instanceType = isVolc
    ? encodeVolcEnhanceInstanceType(resolution)
    : RUNNINGHUB_SEEDVR2_INSTANCE_TYPE

  const rawFiles = body.files ?? body.file
  const fileList = Array.isArray(rawFiles) ? rawFiles : (rawFiles ? [rawFiles] : [])
  const files = fileList.filter((f): f is File => f instanceof File)
  if (!files.length) return badRequest(c, '请上传 MP4 视频')
  if (files.length > maxFiles) {
    return badRequest(c, `单次最多 ${maxFiles} 个文件`)
  }

  const teamId = resolveActiveTeamId(c, user)
  const createdJobs = []

  for (const file of files) {
    const name = String(file.name || 'video.mp4')
    if (!/\.mp4$/i.test(name) && file.type && !file.type.includes('mp4')) {
      return badRequest(c, `仅支持 MP4：${name}`)
    }
    if (file.size > maxBytes) {
      return badRequest(c, `文件过大（上限 500MB）：${name}`)
    }

    const buffer = await file.arrayBuffer()
    const path = await saveUploadedFile(buffer, 'uploads/video-upscale', name)
    const duration = await probeVideoDuration(path)
    if (duration > maxDuration) {
      return badRequest(c, `单个文件时长不能超过 ${Math.floor(maxDuration / 60)} 分钟：${name}`)
    }

    const billedSeconds = Math.max(1, Math.ceil(duration || 1))
    const cost = getActionCost(creditAction, billedSeconds)
      || (isVolc
        ? resolveVideoUpscaleVolcEnhanceCreditCost(duration)
        : resolveVideoUpscaleSeedvr2CreditCost(duration))
    const charged = tryChargeUser(c, creditAction, {
      summary: isVolc ? `视频超分·火山大模型 ${name}` : `视频超分 ${name}`,
      quantity: billedSeconds,
      flatCost: cost,
      metadata: {
        filename: name,
        duration_sec: duration,
        billing_unit: 'second',
        provider: isVolc ? VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PROVIDER : 'runninghub_seedvr25',
        engine,
        resolution: isVolc ? resolution : undefined,
      },
    })
    if (charged.error) return charged.error

    const ts = now()
    const insert = db.insert(schema.videoUpscaleJobs).values({
      title: name,
      userId: user.id,
      teamId: teamId ?? null,
      status: 'queued',
      sourceVideoPath: path,
      durationSec: duration || null,
      fileSize: file.size,
      instanceType,
      creditTransactionId: charged.charge.transactionId ?? null,
      progress: 0,
      createdAt: ts,
      updatedAt: ts,
    }).run()
    const id = Number(insert.lastInsertRowid)
    createdJobs.push(id)

    logActivity(user, {
      action: isVolc ? 'video.upscale.volc_enhance.submit' : 'video.upscale.seedvr25.submit',
      summary: isVolc ? `提交火山大模型增强 #${id}` : `提交视频超分 #${id}`,
      resourceType: 'video_upscale',
      resourceId: id,
      creditCost: cost,
    })

    void processVideoUpscaleJob(id)
  }

  const rows = createdJobs.length
    ? db.select().from(schema.videoUpscaleJobs)
      .where(inArray(schema.videoUpscaleJobs.id, createdJobs))
      .all()
    : []

  return created(c, {
    items: formatVideoUpscaleJobs(rows),
    count: rows.length,
    balance: getUserBalance(user.id),
  })
})

const ACTIVE_UPSCALE_STATUSES = ['queued', 'uploading', 'processing'] as const

function canAccessVideoGeneration(
  c: Parameters<typeof getAuthUser>[0],
  row: typeof schema.videoGenerations.$inferSelect,
) {
  const user = getAuthUser(c)
  if (userCanAccessGeneration(row, user)) return user
  // 历史记录可能没有 user_id，按积分流水归属
  if (row.creditTransactionId) {
    const [tx] = db.select({ userId: schema.creditTransactions.userId })
      .from(schema.creditTransactions)
      .where(eq(schema.creditTransactions.id, row.creditTransactionId))
      .all()
    if (tx && Number(tx.userId) === Number(user.id)) return user
  }
  return null
}

async function resolveUpscaleSourceFromGeneration(
  row: typeof schema.videoGenerations.$inferSelect,
): Promise<{ sourcePath: string; fileSize: number }> {
  const local = String(row.localPath || '').trim()
  if (local) {
    const abs = await ensureLocalMediaPath(local)
    if (abs) {
      const normalized = local.replace(/^\/+/, '')
      return {
        sourcePath: normalized.startsWith('static/') ? normalized : `static/${normalized}`,
        fileSize: fs.statSync(abs).size,
      }
    }
  }
  const remote = String(row.videoUrl || '').trim()
  if (remote.startsWith('http://') || remote.startsWith('https://')) {
    const path = await downloadFile(remote, 'uploads/video-upscale', { syncOss: true })
    const abs = resolveMediaFilePath(path)
    const fileSize = abs && fs.existsSync(abs) ? fs.statSync(abs).size : 0
    return { sourcePath: path, fileSize }
  }
  if (remote) {
    const abs = await ensureLocalMediaPath(remote)
    if (abs) {
      const normalized = remote.replace(/^\/+/, '')
      return {
        sourcePath: normalized.startsWith('static/') ? normalized : `static/${normalized}`,
        fileSize: fs.statSync(abs).size,
      }
    }
  }
  throw new Error('视频文件不可用，请稍后重试')
}

async function resolveSourceFromCompletedUpscaleJob(
  job: typeof schema.videoUpscaleJobs.$inferSelect,
  videoGenerationId: number,
): Promise<{ sourcePath: string; fileSize: number }> {
  if (Number(job.videoGenerationId) !== Number(videoGenerationId)) {
    throw new Error('源任务与当前视频不匹配')
  }
  if (String(job.status || '') !== 'completed') {
    throw new Error('源任务尚未完成')
  }
  if (!isSubtitleEraseInstanceType(job.instanceType)) {
    throw new Error('高清仅支持基于去字幕成品继续处理')
  }
  const raw = String(job.outputVideoPath || '').trim()
  if (!raw) throw new Error('去字幕成品文件不可用')
  const normalized = raw.replace(/^\/+/, '')
  const sourcePath = normalized.startsWith('static/') ? normalized : `static/${normalized}`
  const abs = await ensureLocalMediaPath(sourcePath)
  if (!abs) throw new Error('去字幕成品文件不存在')
  return { sourcePath, fileSize: fs.statSync(abs).size }
}

function latestUpscaleJobForGeneration(
  videoGenerationId: number,
  opts?: {
    instanceTypes?: string[]
    excludeInstanceTypes?: string[]
    match?: (instanceType: string) => boolean
  },
) {
  const rows = db.select().from(schema.videoUpscaleJobs)
    .where(and(
      eq(schema.videoUpscaleJobs.videoGenerationId, videoGenerationId),
      isNull(schema.videoUpscaleJobs.deletedAt),
    ))
    .orderBy(desc(schema.videoUpscaleJobs.id))
    .all()

  const include = opts?.instanceTypes?.map(s => s.toLowerCase()) || null
  const exclude = new Set((opts?.excludeInstanceTypes || []).map(s => s.toLowerCase()))

  for (const row of rows) {
    const t = String(row.instanceType || '').trim().toLowerCase()
    if (opts?.match) {
      if (!opts.match(t)) continue
    } else if (include && !include.includes(t)) {
      continue
    }
    if (exclude.has(t)) continue
    return row
  }
  return null
}

function isSeedvr2CardUpscaleInstance(instanceType?: string | null): boolean {
  const t = String(instanceType || '').trim().toLowerCase()
  if (!t) return false
  if (isSubtitleEraseInstanceType(t)) return false
  if (isVolcEnhanceGenerativeInstance(t)) return false
  if (t === FUNSHION_ENHANCE_INSTANCE_TYPE) return false
  return t === String(RUNNINGHUB_SEEDVR2_INSTANCE_TYPE).toLowerCase() || t === 'plus'
}

function isSubtitleEraseInstanceType(instanceType?: string | null): boolean {
  const t = String(instanceType || '').trim().toLowerCase()
  return t === FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE || isVideoUpscaleRhSubtitleEraseInstance(t)
}

// GET /video-upscale/for-generations?ids=1,2,3&kind=upscale|subtitle_erase&engine=ltx|volc_pro|seedvr2|volc_enhance
app.get('/for-generations', (c) => {
  const user = getAuthUser(c)
  const raw = String(c.req.query('ids') || '').trim()
  const kind = String(c.req.query('kind') || 'upscale').trim().toLowerCase()
  const engineRaw = String(c.req.query('engine') || '').trim()
  const subtitleEngineFilter = kind === 'subtitle_erase' && engineRaw
    ? resolveSubtitleEraseEngine(engineRaw)
    : null
  const upscaleEngineFilter = kind !== 'subtitle_erase' && engineRaw
    ? resolveVideoUpscaleEngine(engineRaw)
    : null
  const ids = [...new Set(
    raw.split(',').map(s => Number(s.trim())).filter(n => Number.isFinite(n) && n > 0),
  )].slice(0, 100)
  if (!ids.length) return success(c, { items: {} })

  const rows = db.select().from(schema.videoUpscaleJobs)
    .where(and(
      inArray(schema.videoUpscaleJobs.videoGenerationId, ids),
      isNull(schema.videoUpscaleJobs.deletedAt),
    ))
    .orderBy(desc(schema.videoUpscaleJobs.id))
    .all()

  const teamId = resolveActiveTeamId(c, user)
  const picked: typeof rows = []
  const seen = new Set<string>()
  for (const row of rows) {
    const key = String(row.videoGenerationId || '')
    if (!key || seen.has(key)) continue
    const instanceType = String(row.instanceType || '').trim().toLowerCase()
    if (kind === 'subtitle_erase') {
      if (!isSubtitleEraseInstanceType(instanceType)) continue
      if (subtitleEngineFilter === 'ltx') {
        if (
          instanceType !== VIDEO_UPSCALE_SUBTITLE_ERASE_INSTANCE_TYPE
          && instanceType !== FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE
        ) continue
      } else if (subtitleEngineFilter === 'volc_pro') {
        if (instanceType !== VIDEO_UPSCALE_VOLC_SUBTITLE_ERASE_INSTANCE_TYPE) continue
      }
    } else if (isSubtitleEraseInstanceType(instanceType)) {
      continue
    } else if (upscaleEngineFilter === 'volc_enhance') {
      if (!isVolcEnhanceGenerativeInstance(instanceType)) continue
    } else if (upscaleEngineFilter === 'seedvr2') {
      if (!isSeedvr2CardUpscaleInstance(instanceType) && instanceType !== FUNSHION_ENHANCE_INSTANCE_TYPE) continue
    } else if (isVolcEnhanceGenerativeInstance(instanceType)) {
      // 未指定引擎时保持旧行为：不把火山高清当成 SeedVR2 任务
      continue
    }
    if (user.role !== 'admin' && row.userId !== user.id) {
      if (teamId == null || row.teamId !== teamId) continue
    }
    seen.add(key)
    picked.push(row)
  }
  const formatted = formatVideoUpscaleJobs(picked)
  const map: Record<string, (typeof formatted)[number]> = {}
  for (const item of formatted) {
    if (item.video_generation_id != null) map[String(item.video_generation_id)] = item
  }
  return success(c, { items: map })
})

// POST /video-upscale/from-generation — 从通道视频生成记录提交超分（留在原页）
// body.engine: seedvr2（默认）| volc_enhance；通道8 funshion 仍走橙星超分2K
app.post('/from-generation', async (c) => {
  const user = getAuthUser(c)

  const body = await c.req.json().catch(() => ({})) as {
    video_generation_id?: number
    engine?: string
    resolution?: string
    /** 可选：基于已完成的去字幕任务成品继续高清 */
    source_job_id?: number
  }
  const videoGenerationId = Number(body.video_generation_id)
  if (!Number.isFinite(videoGenerationId) || videoGenerationId <= 0) {
    return badRequest(c, '缺少 video_generation_id')
  }
  const engine = resolveVideoUpscaleEngine(body.engine)
  const resolution = resolveVolcEnhanceResolution(body.resolution)
  const isVolc = engine === 'volc_enhance'
  const sourceJobId = Number(body.source_job_id)

  const [video] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, videoGenerationId))
    .all()
  if (!video) return notFound(c, '视频不存在')
  if (!canAccessVideoGeneration(c, video)) return forbidden(c, '无权操作该视频')
  if (video.status !== 'completed') return badRequest(c, '仅已完成的视频可超分')

  const isFunshion = String(video.provider || '').trim() === 'funshion_web'
  if (isFunshion && isVolc) {
    return badRequest(c, '通道8请使用本页超分2K')
  }

  if (isVolc) {
    if (!hasVolcOfficialSubtitleEraseConfig()) {
      return badRequest(c, '火山高清未配置 MEDIAKIT_API_KEY，请联系管理员')
    }
  } else if (!isFunshion) {
    try {
      resolveRunningHubIndexTts2Config()
    } catch {
      return badRequest(c, '超分服务暂未就绪，请联系管理员')
    }
  }

  const existing = isFunshion
    ? latestUpscaleJobForGeneration(videoGenerationId, {
      instanceTypes: [FUNSHION_ENHANCE_INSTANCE_TYPE],
    })
    : isVolc
      ? latestUpscaleJobForGeneration(videoGenerationId, {
        match: (t) => isVolcEnhanceGenerativeInstance(t),
      })
      : latestUpscaleJobForGeneration(videoGenerationId, {
        match: (t) => isSeedvr2CardUpscaleInstance(t),
      })
  if (existing && (ACTIVE_UPSCALE_STATUSES as readonly string[]).includes(existing.status)) {
    return success(c, {
      item: formatVideoUpscaleJob(existing),
      reused: true,
      balance: getUserBalance(user.id),
    })
  }

  let sourcePath = ''
  let fileSize = 0
  let sourceFromEraseJobId: number | null = null
  if (Number.isFinite(sourceJobId) && sourceJobId > 0) {
    const [sourceJob] = db.select().from(schema.videoUpscaleJobs)
      .where(and(
        eq(schema.videoUpscaleJobs.id, sourceJobId),
        isNull(schema.videoUpscaleJobs.deletedAt),
      ))
      .all()
    if (!sourceJob) return badRequest(c, '指定的去字幕任务不存在')
    if (isFunshion) {
      if (String(sourceJob.instanceType || '') !== FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE) {
        return badRequest(c, '通道8高清仅可基于本通道去字幕成品')
      }
      if (sourceJob.status !== 'completed') {
        return badRequest(c, '去字幕任务尚未完成')
      }
      if (Number(sourceJob.videoGenerationId || 0) !== videoGenerationId) {
        return badRequest(c, '去字幕任务与源视频不匹配')
      }
      // 橙星超分吃擦除资源 ID；写入标记供 processFunshionEnhanceJob 解析
      sourcePath = `funshion-erase-job:${sourceJob.id}`
      sourceFromEraseJobId = sourceJob.id
      fileSize = Number(sourceJob.fileSize || 0) || 0
    } else {
      try {
        const resolved = await resolveSourceFromCompletedUpscaleJob(sourceJob, videoGenerationId)
        sourcePath = resolved.sourcePath
        fileSize = resolved.fileSize
        sourceFromEraseJobId = sourceJob.id
      } catch (err: any) {
        return badRequest(c, String(err?.message || '无法使用去字幕成品'))
      }
    }
  } else {
    try {
      const resolved = await resolveUpscaleSourceFromGeneration(video)
      sourcePath = resolved.sourcePath
      fileSize = resolved.fileSize
    } catch (err: any) {
      if (!isFunshion) {
        return badRequest(c, String(err?.message || '视频文件不可用'))
      }
      sourcePath = String(video.localPath || video.videoUrl || '').replace(/^\/+/, '')
      if (sourcePath && !sourcePath.startsWith('static/') && !/^https?:\/\//i.test(sourcePath)) {
        sourcePath = `static/${sourcePath}`
      }
    }
  }

  const maxBytes = isVolc ? VOLC_ENHANCE_MAX_FILE_BYTES : SEEDVR2_MAX_FILE_BYTES
  const maxDuration = isVolc ? VOLC_ENHANCE_MAX_DURATION_SEC : SEEDVR2_MAX_DURATION_SEC
  if (!isFunshion && fileSize > maxBytes) {
    return badRequest(c, '视频文件过大（上限 500MB）')
  }

  const duration = sourcePath && !/^https?:\/\//i.test(sourcePath)
    ? await probeVideoDuration(sourcePath)
    : 0
  const fallbackDuration = Number(video.duration) || 0
  const effectiveDuration = duration > 0 ? duration : fallbackDuration
  if (!isFunshion && effectiveDuration > maxDuration) {
    return badRequest(c, '单个文件时长不能超过 3 分钟')
  }

  const title = isFunshion
    ? (sourceFromEraseJobId
      ? `通道8超分1080p(去字幕后) #${videoGenerationId}.mp4`
      : `通道8超分1080p #${videoGenerationId}.mp4`)
    : isVolc
      ? (sourceFromEraseJobId
        ? `火山高清(去字幕后) #${videoGenerationId}.mp4`
        : `火山高清 #${videoGenerationId}.mp4`)
      : (sourceFromEraseJobId
        ? `SeedVR2高清(去字幕后) #${videoGenerationId}.mp4`
        : `通道视频 #${videoGenerationId}.mp4`)

  let cost = 0
  let charged: ReturnType<typeof tryChargeUser>
  let instanceType: string

  if (isFunshion) {
    instanceType = FUNSHION_ENHANCE_INSTANCE_TYPE
    cost = getActionCost(CREDIT_ACTIONS.VIDEO_UPSCALE_FUNSHION_2K, 1)
      || resolveVideoUpscaleFunshion2kCreditCost()
    charged = tryChargeUser(c, CREDIT_ACTIONS.VIDEO_UPSCALE_FUNSHION_2K, {
      summary: `通道8超分2K ${title}`,
      quantity: 1,
      flatCost: cost,
      resourceType: 'video_generation',
      resourceId: videoGenerationId,
      metadata: {
        video_generation_id: videoGenerationId,
        duration_sec: effectiveDuration,
        billing_unit: 'flat',
        provider: 'funshion_enhance',
        clarity: FUNSHION_ENHANCE_CLARITY,
        source: 'channel8_card',
      },
    })
  } else if (isVolc) {
    instanceType = encodeVolcEnhanceInstanceType(resolution)
    const billedSeconds = Math.max(1, Math.ceil(effectiveDuration || 1))
    cost = getActionCost(CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE, billedSeconds)
      || resolveVideoUpscaleVolcEnhanceCreditCost(effectiveDuration)
    charged = tryChargeUser(c, CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE, {
      summary: `火山高清 ${title}`,
      quantity: billedSeconds,
      flatCost: cost,
      resourceType: 'video_generation',
      resourceId: videoGenerationId,
      metadata: {
        video_generation_id: videoGenerationId,
        duration_sec: effectiveDuration,
        billing_unit: 'second',
        provider: VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PROVIDER,
        engine: 'volc_enhance',
        resolution,
        source: 'studio_card',
        ...(sourceFromEraseJobId ? { source_erase_job_id: sourceFromEraseJobId } : {}),
      },
    })
  } else {
    instanceType = RUNNINGHUB_SEEDVR2_INSTANCE_TYPE
    const billedSeconds = Math.max(1, Math.ceil(effectiveDuration || 1))
    cost = getActionCost(CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2, billedSeconds)
      || resolveVideoUpscaleSeedvr2CreditCost(effectiveDuration)
    charged = tryChargeUser(c, CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2, {
      summary: `视频超分 ${title}`,
      quantity: billedSeconds,
      flatCost: cost,
      resourceType: 'video_generation',
      resourceId: videoGenerationId,
      metadata: {
        video_generation_id: videoGenerationId,
        duration_sec: effectiveDuration,
        billing_unit: 'second',
        provider: 'runninghub_seedvr25',
        engine: 'seedvr2',
        source: 'channel2_card',
        ...(sourceFromEraseJobId ? { source_erase_job_id: sourceFromEraseJobId } : {}),
      },
    })
  }
  if (charged.error) return charged.error

  const teamId = resolveActiveTeamId(c, user)
  const ts = now()
  const insert = db.insert(schema.videoUpscaleJobs).values({
    title,
    userId: user.id,
    teamId: teamId ?? null,
    videoGenerationId,
    status: 'queued',
    sourceVideoPath: sourcePath || null,
    durationSec: effectiveDuration || null,
    fileSize: fileSize || null,
    instanceType,
    creditTransactionId: charged.charge.transactionId ?? null,
    progress: 0,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(insert.lastInsertRowid)

  logActivity(user, {
    action: isFunshion
      ? 'video.upscale.funshion.2k.submit'
      : isVolc
        ? 'video.upscale.volc_enhance.submit'
        : 'video.upscale.seedvr25.submit',
    summary: isFunshion
      ? `提交通道8超分2K #${id}（源视频 #${videoGenerationId}）`
      : isVolc
        ? `提交火山高清 #${id}（源视频 #${videoGenerationId}）`
        : `提交视频超分 #${id}（源视频 #${videoGenerationId}）`,
    resourceType: 'video_upscale',
    resourceId: id,
    creditCost: cost,
  })

  void processVideoUpscaleJob(id)

  const [job] = db.select().from(schema.videoUpscaleJobs)
    .where(eq(schema.videoUpscaleJobs.id, id))
    .all()

  return created(c, {
    item: formatVideoUpscaleJob(job),
    reused: false,
    balance: getUserBalance(user.id),
  })
})

function parseVideoCreatedAtMs(video: typeof schema.videoGenerations.$inferSelect): number {
  const raw = String(video.completedAt || video.createdAt || video.updatedAt || '').trim()
  if (!raw) return 0
  const ms = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T'))
  return Number.isFinite(ms) ? ms : 0
}

// POST /video-upscale/subtitle-erase-from-generation — 通道卡片去字幕
// body.engine: ltx（原 LTX2.3，默认）| volc_pro（火山精细版）；通道8仍走橙星免费链路
app.post('/subtitle-erase-from-generation', async (c) => {
  const user = getAuthUser(c)

  const body = await c.req.json().catch(() => ({})) as {
    video_generation_id?: number
    engine?: string
  }
  const videoGenerationId = Number(body.video_generation_id)
  if (!Number.isFinite(videoGenerationId) || videoGenerationId <= 0) {
    return badRequest(c, '缺少 video_generation_id')
  }
  const engine = resolveSubtitleEraseEngine(body.engine || 'ltx')

  const [video] = db.select().from(schema.videoGenerations)
    .where(eq(schema.videoGenerations.id, videoGenerationId))
    .all()
  if (!video) return notFound(c, '视频不存在')
  if (!canAccessVideoGeneration(c, video)) return forbidden(c, '无权操作该视频')
  if (video.status !== 'completed') return badRequest(c, '仅已完成的视频可去字幕')

  const isFunshion = String(video.provider || '').trim() === 'funshion_web'
  // 通道8：默认仍走橙星免费去字幕；显式 engine=volc_pro 时走火山官方精细版
  const useFunshionFreeErase = isFunshion && engine !== 'volc_pro'

  if (useFunshionFreeErase) {
    if (!hasFunshionVideoResHint(video)) {
      return badRequest(c, '该成片没有橙星资源 ID（常见于其他通道成片回填），无法走免费去字幕，请改用火山去字幕')
    }
    const existing = latestUpscaleJobForGeneration(videoGenerationId, {
      instanceTypes: [FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE],
    })
    if (existing && (ACTIVE_UPSCALE_STATUSES as readonly string[]).includes(existing.status)) {
      return success(c, {
        item: formatVideoUpscaleJob(existing),
        reused: true,
        tip: FUNSHION_SUBTITLE_ERASE_TIP,
        within_free_window: true,
        balance: getUserBalance(user.id),
      })
    }

    const createdAtMs = parseVideoCreatedAtMs(video)
    const withinFreeWindow = createdAtMs > 0
      ? (Date.now() - createdAtMs) <= FUNSHION_SUBTITLE_ERASE_FREE_WINDOW_MS
      : true

    let sourcePath = ''
    try {
      const resolved = await resolveUpscaleSourceFromGeneration(video)
      sourcePath = resolved.sourcePath
    } catch {
      sourcePath = String(video.localPath || video.videoUrl || '').replace(/^\/+/, '')
      if (sourcePath && !sourcePath.startsWith('static/') && !/^https?:\/\//i.test(sourcePath)) {
        sourcePath = `static/${sourcePath}`
      }
    }

    const title = `通道8去字幕 #${videoGenerationId}.mp4`
    const teamId = resolveActiveTeamId(c, user)
    const ts = now()
    const insert = db.insert(schema.videoUpscaleJobs).values({
      title,
      userId: user.id,
      teamId: teamId ?? null,
      videoGenerationId,
      status: 'queued',
      sourceVideoPath: sourcePath || null,
      durationSec: Number(video.duration) || null,
      fileSize: null,
      instanceType: FUNSHION_SUBTITLE_ERASE_INSTANCE_TYPE,
      creditTransactionId: null,
      progress: 0,
      createdAt: ts,
      updatedAt: ts,
    }).run()
    const id = Number(insert.lastInsertRowid)

    logActivity(user, {
      action: 'video.subtitle_erase.funshion.submit',
      summary: `提交通道8去字幕 #${id}（源视频 #${videoGenerationId}）`,
      resourceType: 'video_upscale',
      resourceId: id,
      creditCost: 0,
    })

    void processVideoUpscaleJob(id)

    const [job] = db.select().from(schema.videoUpscaleJobs)
      .where(eq(schema.videoUpscaleJobs.id, id))
      .all()

    return created(c, {
      item: formatVideoUpscaleJob(job),
      reused: false,
      tip: FUNSHION_SUBTITLE_ERASE_TIP,
      within_free_window: withinFreeWindow,
      balance: getUserBalance(user.id),
    })
  }

  if (engine === 'volc_pro') {
    try {
      const { resolveVolcOfficialSubtitleEraseConfig } = await import('../services/volc-subtitle-erase-mediakit.js')
      resolveVolcOfficialSubtitleEraseConfig()
    } catch (err: any) {
      return badRequest(c, String(err?.message || '火山精细版未配置 MEDIAKIT_API_KEY'))
    }
  } else {
    try {
      resolveRunningHubIndexTts2Config()
    } catch {
      return badRequest(c, 'LTX 去字幕服务暂未就绪，请联系管理员')
    }
  }

  const instanceType = resolveVideoUpscaleSubtitleEraseInstanceType(engine)
  const maxDuration = resolveSubtitleEraseMaxDurationSec(engine)
  const engineLabel = engine === 'volc_pro' ? '火山精细版' : 'LTX2.3'

  const existing = latestUpscaleJobForGeneration(videoGenerationId, {
    instanceTypes: [instanceType],
  })
  if (existing && (ACTIVE_UPSCALE_STATUSES as readonly string[]).includes(existing.status)) {
    return success(c, {
      item: formatVideoUpscaleJob(existing),
      reused: true,
      engine,
      balance: getUserBalance(user.id),
    })
  }

  let sourcePath = ''
  let fileSize = 0
  try {
    const resolved = await resolveUpscaleSourceFromGeneration(video)
    sourcePath = resolved.sourcePath
    fileSize = resolved.fileSize
  } catch (err: any) {
    return badRequest(c, String(err?.message || '视频文件不可用'))
  }

  if (fileSize > SUBTITLE_ERASE_MAX_FILE_BYTES) {
    return badRequest(c, '视频文件过大（上限 500MB）')
  }

  const duration = sourcePath && !/^https?:\/\//i.test(sourcePath)
    ? await probeVideoDuration(sourcePath)
    : 0
  const fallbackDuration = Number(video.duration) || 0
  const effectiveDuration = duration > 0 ? duration : fallbackDuration
  if (effectiveDuration > maxDuration) {
    return badRequest(c, `${engineLabel}单个文件时长不能超过 ${maxDuration} 秒`)
  }

  const billedSeconds = Math.max(1, Math.ceil(effectiveDuration || 1))
  const cost = getActionCost(CREDIT_ACTIONS.SUBTITLE_ERASE, billedSeconds)
    || resolveSubtitleEraseCreditCost(effectiveDuration)
  const provider = engine === 'volc_pro'
    ? RUNNINGHUB_VOLC_SUBTITLE_ERASE_PRO_PROVIDER
    : RUNNINGHUB_SUBTITLE_ERASE_PROVIDER
  const charged = tryChargeUser(c, CREDIT_ACTIONS.SUBTITLE_ERASE, {
    summary: `视频去字幕·${engineLabel} #${videoGenerationId}.mp4`,
    quantity: billedSeconds,
    flatCost: cost,
    resourceType: 'video_generation',
    resourceId: videoGenerationId,
    metadata: {
      video_generation_id: videoGenerationId,
      duration_sec: effectiveDuration,
      billing_unit: 'second',
      provider,
      engine,
      source: 'channel_card',
    },
  })
  if (charged.error) return charged.error

  const title = `视频去字幕·${engineLabel} #${videoGenerationId}.mp4`
  const teamId = resolveActiveTeamId(c, user)
  const ts = now()
  const insert = db.insert(schema.videoUpscaleJobs).values({
    title,
    userId: user.id,
    teamId: teamId ?? null,
    videoGenerationId,
    status: 'queued',
    sourceVideoPath: sourcePath || null,
    durationSec: effectiveDuration || null,
    fileSize: fileSize || null,
    instanceType,
    creditTransactionId: charged.charge.transactionId ?? null,
    progress: 0,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const id = Number(insert.lastInsertRowid)

  logActivity(user, {
    action: 'video.subtitle_erase.submit',
    summary: `提交视频去字幕 #${id}（${engineLabel}，源视频 #${videoGenerationId}）`,
    resourceType: 'video_upscale',
    resourceId: id,
    creditCost: cost,
  })

  void processVideoUpscaleJob(id)

  const [job] = db.select().from(schema.videoUpscaleJobs)
    .where(eq(schema.videoUpscaleJobs.id, id))
    .all()

  return created(c, {
    item: formatVideoUpscaleJob(job),
    reused: false,
    engine,
    balance: getUserBalance(user.id),
  })
})

// GET /video-upscale/:id
app.get('/:id', (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.videoUpscaleJobs)
    .where(and(eq(schema.videoUpscaleJobs.id, id), isNull(schema.videoUpscaleJobs.deletedAt)))
    .all()
  if (!row) return notFound(c, '任务不存在')
  if (!assertAccess(c, row)) return forbidden(c, '无权查看')
  return success(c, formatVideoUpscaleJob(row))
})

// GET /video-upscale/:id/download
app.get('/:id/download', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.videoUpscaleJobs)
    .where(and(eq(schema.videoUpscaleJobs.id, id), isNull(schema.videoUpscaleJobs.deletedAt)))
    .all()
  if (!row) return notFound(c, '任务不存在')
  if (!assertAccess(c, row)) return forbidden(c, '无权下载')
  if (!row.outputVideoPath) return badRequest(c, '成品尚未就绪')

  const filename = sanitizeDownloadFilename(
    `${String(row.title || 'video').replace(/\.mp4$/i, '')}-upscale.mp4`,
    `upscale-${id}.mp4`,
  )
  let stream: any
  try {
    stream = (await openMediaReadStream(row.outputVideoPath)).stream
  } catch {
    return notFound(c, '成品文件不存在')
  }
  const webStream = Readable.toWeb(stream) as ReadableStream
  return new Response(webStream, {
    headers: {
      'Content-Type': mimeForStaticPath(row.outputVideoPath) || 'video/mp4',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
})

export default app
