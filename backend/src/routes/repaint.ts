import { Hono } from 'hono'
import { desc, eq, isNull } from 'drizzle-orm'
import ffmpeg from 'fluent-ffmpeg'
import { db, schema } from '../db/index.js'
import { success, badRequest, notFound, created, now } from '../utils/response.js'
import { saveUploadedFile } from '../utils/storage.js'
import { ensureFfmpegConfigured } from '../utils/ffmpeg-path.js'
import { ensureLocalMediaPath, resolveMediaFilePath } from '../utils/media-path.js'
import { getAuthUser } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import { resolveActiveTeamId } from '../services/team-access.js'
import { ensureUserInDefaultTeam } from '../services/teams.js'
import { normalizeDirectorStyle } from '../prompts/director-styles.js'
import { toSnakeCase } from '../utils/transform.js'
import { runRepaintAnalysis } from '../services/repaint-analysis.js'
import { parseRepaintAnalysis, type RepaintAnalysis } from '../services/repaint-types.js'
import { syncRepaintEntitiesToDrama } from '../services/repaint-entities.js'
import { logTaskError, logTaskStart } from '../utils/task-logger.js'
import { trySyncStaticToOss } from '../utils/oss-entity-sync.js'
import {
  rebuildRepaintSegments,
} from '../services/repaint-segments.js'
import { mergeRepaintJobSegments } from '../services/repaint-merge.js'
import { generateVideo } from '../services/video-generation.js'
import {
  downloadViralSource,
  REMAKE_YUAN_PER_SEC,
  REMAKE_SURCHARGE_YUAN,
  resolveViralRemakeCreditCost,
} from '../services/viral-remake.js'
import {
  assertRemakeUpstreamReady,
  normalizeRemakeDuration,
  resolveRemakeChoice,
} from '../services/remake-upstream.js'
import { parseShareUrl } from '../services/vidtidy-client.js'
import { tryChargeUser, tryRefundCharge } from '../utils/credit-charge.js'
import { getDramaImageAspectRatio } from '../utils/image-size.js'
import type { VideoContentRef } from '../utils/seedance-content.js'
import { CREDIT_ACTIONS } from '../constants/credit-actions.js'

const app = new Hono()

const MAX_SOURCE_DURATION_SEC = 300

const STAGE_ORDER = ['upload', 'analysis', 'assets', 'prompts', 'generate', 'merge', 'completed'] as const

function stageIndex(stage: string) {
  const idx = STAGE_ORDER.indexOf(stage as typeof STAGE_ORDER[number])
  return idx >= 0 ? idx : 0
}

function formatJob(row: typeof schema.videoRepaintJobs.$inferSelect) {
  const analysis = parseRepaintAnalysis(row.analysisJson)
  return toSnakeCase({
    ...row,
    analysis,
    source_video_url: row.sourceVideoPath ? `/${row.sourceVideoPath}` : null,
    merged_video_url: row.mergedVideoPath ? `/${row.mergedVideoPath}` : null,
  })
}

function getJobOr404(id: number) {
  const [row] = db.select().from(schema.videoRepaintJobs)
    .where(eq(schema.videoRepaintJobs.id, id))
    .all()
  if (!row || row.deletedAt) return null
  return row
}

function assertJobAccess(c: Parameters<typeof getAuthUser>[0], row: typeof schema.videoRepaintJobs.$inferSelect) {
  const user = getAuthUser(c)
  if (user.role === 'admin') return user
  if (row.userId !== user.id) return null
  return user
}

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

function createRepaintDrama(userId: number, teamId: number | null, title: string) {
  const ts = now()
  const res = db.insert(schema.dramas).values({
    title,
    description: '视频转绘自动创建的项目空间，用于角色/场景/道具与分段生成',
    style: 'realistic',
    metadata: JSON.stringify({ source: 'video_repaint' }),
    directorStyle: normalizeDirectorStyle('north_america_director'),
    teamId,
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const dramaId = Number(res.lastInsertRowid)
  const epRes = db.insert(schema.episodes).values({
    dramaId,
    episodeNumber: 1,
    title: '转绘',
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return { dramaId, episodeId: Number(epRes.lastInsertRowid), ts }
}

// GET /repaint — 转绘任务列表
app.get('/', (c) => {
  const user = getAuthUser(c)
  const teamId = resolveActiveTeamId(c, user)
  const rows = db.select().from(schema.videoRepaintJobs)
    .where(isNull(schema.videoRepaintJobs.deletedAt))
    .orderBy(desc(schema.videoRepaintJobs.updatedAt))
    .all()
    .filter((row) => {
      if (user.role === 'admin') return true
      if (teamId != null && row.teamId === teamId) return true
      return row.userId === user.id
    })

  return success(c, { items: rows.map(formatJob) })
})

async function createRepaintJobFromSource(opts: {
  user: ReturnType<typeof getAuthUser>
  teamId: number | null
  sourcePath: string
  title: string
}) {
  const duration = await probeVideoDuration(opts.sourcePath)
  if (duration <= 0) throw new Error('无法读取视频时长，请确认文件有效或换一条链接')
  if (duration > MAX_SOURCE_DURATION_SEC) {
    throw new Error(`原片时长不能超过 ${MAX_SOURCE_DURATION_SEC / 60} 分钟（当前 ${Math.ceil(duration)} 秒）`)
  }
  const { dramaId, episodeId, ts } = createRepaintDrama(opts.user.id, opts.teamId, `转绘 · ${opts.title}`)
  const res = db.insert(schema.videoRepaintJobs).values({
    title: opts.title,
    dramaId,
    episodeId,
    userId: opts.user.id,
    teamId: opts.teamId,
    status: 'uploaded',
    stage: 'upload',
    sourceVideoPath: opts.sourcePath,
    sourceDuration: duration,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const jobId = Number(res.lastInsertRowid)
  logActivity(opts.user, {
    action: 'repaint.create',
    summary: `创建视频转绘：${opts.title}`,
    resourceType: 'repaint_job',
    resourceId: jobId,
    dramaId,
  })
  const [createdJob] = db.select().from(schema.videoRepaintJobs)
    .where(eq(schema.videoRepaintJobs.id, jobId)).all()
  return createdJob
}

// POST /repaint — 上传原片或抖音链接并创建任务
app.post('/', async (c) => {
  const user = getAuthUser(c)
  let teamId = resolveActiveTeamId(c, user)
  if (teamId == null) teamId = ensureUserInDefaultTeam(user.id)

  const contentType = String(c.req.header('content-type') || '').toLowerCase()
  if (contentType.includes('application/json')) {
    const json = await c.req.json().catch(() => ({}))
    const titleHint = String(json.title || '').trim().slice(0, 120)
    const localPath = String(json.video_path || json.source_path || '').replace(/^\/+/, '').trim()
    // 已下载到本站的原片（MCP / 一键复刻 prepare 后转长片）
    if (localPath.startsWith('static/')) {
      try {
        const job = await createRepaintJobFromSource({
          user,
          teamId,
          sourcePath: localPath,
          title: titleHint || '长视频复刻',
        })
        return created(c, formatJob(job))
      } catch (err: any) {
        return badRequest(c, err?.message || '创建长视频复刻失败')
      }
    }
    const shareUrl = String(json.url || json.share_url || '').trim()
    if (!shareUrl) return badRequest(c, '请粘贴抖音分享链接，或提供本站 video_path')
    try {
      const parsed = await parseShareUrl(shareUrl)
      const remoteUrl = String(parsed.data.url || '').trim()
      if (!remoteUrl) return badRequest(c, '未解析到视频地址')
      const title = String(json.title || parsed.data.title || parsed.data.desc || '长视频复刻').trim().slice(0, 120)
      const sourcePath = await downloadViralSource(remoteUrl)
      const job = await createRepaintJobFromSource({ user, teamId, sourcePath, title: title || '长视频复刻' })
      return created(c, formatJob(job))
    } catch (err: any) {
      return badRequest(c, err?.message || '解析抖音链接失败')
    }
  }

  const body = await c.req.parseBody()
  const file = body['file']
  if (!file || !(file instanceof File)) return badRequest(c, '请上传视频文件，或改用抖音链接')

  const mime = String(file.type || '').toLowerCase()
  const lowerName = String(file.name || '').toLowerCase()
  const isVideo = mime.startsWith('video/')
    || lowerName.endsWith('.mp4')
    || lowerName.endsWith('.mov')
    || lowerName.endsWith('.webm')
    || lowerName.endsWith('.m4v')
  if (!isVideo) return badRequest(c, '仅支持 MP4 / MOV / WebM / M4V')

  const titleRaw = String(body['title'] || '').trim()
  const baseName = file.name.replace(/\.[^.]+$/, '') || '未命名转绘'
  const title = titleRaw || baseName

  const buffer = await file.arrayBuffer()
  const path = await saveUploadedFile(buffer, 'uploads/repaint', file.name)
  try {
    const job = await createRepaintJobFromSource({ user, teamId, sourcePath: path, title })
    return created(c, formatJob(job))
  } catch (err: any) {
    return badRequest(c, err?.message || '创建转绘任务失败')
  }
})

// GET /repaint/:id
app.get('/:id', (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')

  return success(c, formatJob(row))
})

// PATCH /repaint/:id — 更新标题等
app.patch('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')

  const body = await c.req.json().catch(() => ({}))
  const updates: Partial<typeof schema.videoRepaintJobs.$inferInsert> = { updatedAt: now() }
  if (body.title?.trim()) updates.title = String(body.title).trim()

  db.update(schema.videoRepaintJobs).set(updates).where(eq(schema.videoRepaintJobs.id, id)).run()
  const [next] = db.select().from(schema.videoRepaintJobs).where(eq(schema.videoRepaintJobs.id, id)).all()
  return success(c, formatJob(next!))
})

function advanceStage(row: typeof schema.videoRepaintJobs.$inferSelect, targetStage: string) {
  const currentIdx = stageIndex(row.stage)
  const targetIdx = stageIndex(targetStage)
  if (targetIdx < currentIdx) {
    throw new Error('不能回退到尚未解锁的步骤，请在页面内编辑当前步骤内容')
  }
  const ts = now()
  const status = targetStage === 'completed' ? 'completed' : row.status === 'failed' ? 'uploaded' : row.status
  db.update(schema.videoRepaintJobs).set({
    stage: targetStage,
    status: targetStage === 'completed' ? 'completed' : status,
    updatedAt: ts,
    errorMsg: null,
  }).where(eq(schema.videoRepaintJobs.id, row.id)).run()
}

// PATCH /repaint/:id/analysis — 编辑分析结果（镜头/台词/实体草稿）
app.patch('/:id/analysis', async (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')

  const body = await c.req.json().catch(() => ({}))
  const current = parseRepaintAnalysis(row.analysisJson) || {
    version: 1 as const,
    shots: [],
    utterances: [],
    characters: [],
    scenes: [],
    props: [],
    shot_assignments: [],
  }

  const next: RepaintAnalysis = {
    ...current,
    version: 1,
    shots: Array.isArray(body.shots) ? body.shots : current.shots,
    utterances: Array.isArray(body.utterances) ? body.utterances : current.utterances,
    characters: Array.isArray(body.characters) ? body.characters : current.characters,
    scenes: Array.isArray(body.scenes) ? body.scenes : current.scenes,
    props: Array.isArray(body.props) ? body.props : current.props,
    shot_assignments: Array.isArray(body.shot_assignments)
      ? body.shot_assignments
      : current.shot_assignments,
    shot_visuals: Array.isArray(body.shot_visuals) ? body.shot_visuals : current.shot_visuals,
    video_summary: body.video_summary != null ? String(body.video_summary) : current.video_summary,
  }

  db.update(schema.videoRepaintJobs).set({
    analysisJson: JSON.stringify(next),
    status: 'analyzed',
    stage: 'analysis',
    updatedAt: now(),
  }).where(eq(schema.videoRepaintJobs.id, id)).run()

  const [updated] = db.select().from(schema.videoRepaintJobs).where(eq(schema.videoRepaintJobs.id, id)).all()
  return success(c, formatJob(updated!))
})

// POST /repaint/:id/analyze — 切镜 + ASR + 实体抽取
app.post('/:id/analyze', async (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')
  if (!row.sourceVideoPath) return badRequest(c, '缺少原片')

  const body = await c.req.json().catch(() => ({}))
  const skipAsr = !!body.skip_asr

  db.update(schema.videoRepaintJobs).set({
    status: 'analyzing',
    errorMsg: null,
    updatedAt: now(),
  }).where(eq(schema.videoRepaintJobs.id, id)).run()

  logTaskStart('RepaintAPI', 'analyze', { jobId: id, skipAsr })

  try {
    await trySyncStaticToOss(row.sourceVideoPath, row.dramaId ?? undefined)
    const analysis = await runRepaintAnalysis({
      sourceVideoPath: row.sourceVideoPath,
      sourceDuration: row.sourceDuration || 0,
      dramaId: row.dramaId,
      skipAsr,
    })

    db.update(schema.videoRepaintJobs).set({
      status: 'analyzed',
      stage: 'analysis',
      analysisJson: JSON.stringify(analysis),
      errorMsg: null,
      updatedAt: now(),
    }).where(eq(schema.videoRepaintJobs.id, id)).run()
  } catch (err: any) {
    logTaskError('RepaintAPI', 'analyze', { jobId: id, error: err.message })
    db.update(schema.videoRepaintJobs).set({
      status: 'failed',
      errorMsg: err.message || '分析失败',
      updatedAt: now(),
    }).where(eq(schema.videoRepaintJobs.id, id)).run()
    return badRequest(c, err.message || '分析失败')
  }

  const [next] = db.select().from(schema.videoRepaintJobs).where(eq(schema.videoRepaintJobs.id, id)).all()
  return success(c, formatJob(next!))
})

// POST /repaint/:id/confirm — 检查点确认，进入下一阶段
app.post('/:id/confirm', async (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')

  const body = await c.req.json().catch(() => ({}))
  const stage = String(body.stage || '').trim()
  const nextMap: Record<string, string> = {
    analysis: 'assets',
    assets: 'prompts',
    prompts: 'generate',
    generate: 'merge',
    merge: 'completed',
  }
  const nextStage = nextMap[stage]
  if (!nextStage) return badRequest(c, '无效的 stage')

  if (stageIndex(row.stage) < stageIndex(stage)) {
    return badRequest(c, '请先完成当前步骤')
  }

  let analysisJson = row.analysisJson
  if (stage === 'analysis' && row.dramaId && row.episodeId && row.analysisJson) {
    const parsed = parseRepaintAnalysis(row.analysisJson)
    if (parsed) {
      const synced = syncRepaintEntitiesToDrama(row.dramaId, row.episodeId, parsed)
      analysisJson = JSON.stringify(synced)
      db.update(schema.videoRepaintJobs).set({
        analysisJson,
        updatedAt: now(),
      }).where(eq(schema.videoRepaintJobs.id, id)).run()
    }
  }

  if (stage === 'assets' && row.dramaId && analysisJson) {
    const parsed = parseRepaintAnalysis(analysisJson)
    if (parsed?.shots?.length) {
      await rebuildRepaintSegments(id, parsed, row.dramaId, row.sourceVideoPath)
    }
  }

  try {
    advanceStage(row, nextStage)
  } catch (err: any) {
    return badRequest(c, err.message)
  }

  const user = getAuthUser(c)
  logActivity(user, {
    action: 'repaint.confirm',
    summary: `转绘确认步骤：${stage} → ${nextStage}`,
    resourceType: 'repaint_job',
    resourceId: id,
    dramaId: row.dramaId ?? undefined,
    metadata: { from: stage, to: nextStage },
  })

  const [next] = db.select().from(schema.videoRepaintJobs).where(eq(schema.videoRepaintJobs.id, id)).all()
  return success(c, formatJob(next!))
})

// GET /repaint/:id/asset-readiness — 资产就绪检查（复用 drama 实体）
app.get('/:id/asset-readiness', (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')
  if (!row.dramaId) return success(c, { ready: false, missing: [], message: '未绑定项目' })

  const analysis = parseRepaintAnalysis(row.analysisJson)
  const expectedChars = analysis?.characters?.length || 0
  const expectedScenes = analysis?.scenes?.length || 0
  const expectedProps = analysis?.props?.length || 0

  const chars = db.select().from(schema.characters)
    .where(eq(schema.characters.dramaId, row.dramaId)).all()
    .filter(item => !item.deletedAt)
  const scenes = db.select().from(schema.scenes)
    .where(eq(schema.scenes.dramaId, row.dramaId)).all()
    .filter(item => !item.deletedAt)
  const props = db.select().from(schema.props)
    .where(eq(schema.props.dramaId, row.dramaId)).all()
    .filter(item => !item.deletedAt)

  const missing: Array<{ type: string; id: number; name: string; reason: string; draft_id?: string }> = []
  for (const char of chars) {
    if (!char.imageUrl && !char.localPath) {
      missing.push({ type: 'character', id: char.id, name: char.name, reason: '缺少四视图定妆照' })
    }
  }
  for (const scene of scenes) {
    if (!scene.imageUrl && !scene.localPath) {
      missing.push({ type: 'scene', id: scene.id, name: scene.location, reason: '缺少场景主图' })
    }
  }
  for (const prop of props) {
    if (!prop.imageUrl && !prop.localPath) {
      missing.push({ type: 'prop', id: prop.id, name: prop.name, reason: '缺少道具图' })
    }
  }

  if (analysis) {
    for (const draft of analysis.characters) {
      if (draft.character_id && !missing.some(m => m.type === 'character' && m.id === draft.character_id)) continue
      if (!draft.character_id) {
        missing.push({
          type: 'character',
          id: draft.character_id || 0,
          draft_id: draft.id,
          name: draft.name,
          reason: '尚未同步到项目，请确认分析步骤',
        })
      }
    }
  }

  const needEntities = expectedChars + expectedScenes + expectedProps
  const ready = needEntities === 0 ? missing.length === 0 : missing.length === 0 && chars.length + scenes.length + props.length > 0

  return success(c, {
    ready,
    missing,
    counts: {
      characters: chars.length,
      scenes: scenes.length,
      props: props.length,
      expected_characters: expectedChars,
      expected_scenes: expectedScenes,
      expected_props: expectedProps,
    },
  })
})

function formatSegment(row: typeof schema.videoRepaintSegments.$inferSelect) {
  let shotIds: string[] = []
  let contentRefs: VideoContentRef[] = []
  try {
    if (row.shotIds) shotIds = JSON.parse(row.shotIds)
  } catch { /* ignore */ }
  try {
    if (row.contentRefs) contentRefs = JSON.parse(row.contentRefs)
  } catch { /* ignore */ }

  let videoGen: typeof schema.videoGenerations.$inferSelect | null = null
  if (row.videoGenerationId) {
    [videoGen] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, row.videoGenerationId)).all()
  }

  return toSnakeCase({
    ...row,
    shot_ids: shotIds,
    content_refs: contentRefs,
    video_url: videoGen?.localPath ? `/${videoGen.localPath}` : videoGen?.videoUrl,
    video_status: videoGen?.status,
    video_error: videoGen?.errorMsg,
  })
}

function listJobSegments(jobId: number) {
  return db.select().from(schema.videoRepaintSegments)
    .where(eq(schema.videoRepaintSegments.jobId, jobId))
    .all()
    .sort((a, b) => a.segmentIndex - b.segmentIndex)
}

// GET /repaint/:id/segments
app.get('/:id/segments', (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')
  return success(c, { items: listJobSegments(id).map(formatSegment) })
})

// POST /repaint/:id/segments/build — 重新打包分段与 Prompt
app.post('/:id/segments/build', async (c) => {
  const id = Number(c.req.param('id'))
  const row = getJobOr404(id)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')
  if (!row.dramaId) return badRequest(c, '未绑定项目')
  const analysis = parseRepaintAnalysis(row.analysisJson)
  if (!analysis?.shots?.length) return badRequest(c, '请先完成分析')

  const items = await rebuildRepaintSegments(id, analysis, row.dramaId, row.sourceVideoPath)
  return success(c, { items: items.map(formatSegment) })
})

// PATCH /repaint/:id/segments/:segmentId
app.patch('/:id/segments/:segmentId', async (c) => {
  const jobId = Number(c.req.param('id'))
  const segmentId = Number(c.req.param('segmentId'))
  const row = getJobOr404(jobId)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')

  const [seg] = db.select().from(schema.videoRepaintSegments)
    .where(eq(schema.videoRepaintSegments.id, segmentId)).all()
  if (!seg || seg.jobId !== jobId) return notFound(c, '分段不存在')

  const body = await c.req.json().catch(() => ({}))
  const updates: Partial<typeof schema.videoRepaintSegments.$inferInsert> = { updatedAt: now() }
  if (body.video_prompt != null) updates.videoPrompt = String(body.video_prompt)
  if (body.status) updates.status = String(body.status)

  db.update(schema.videoRepaintSegments).set(updates)
    .where(eq(schema.videoRepaintSegments.id, segmentId)).run()

  const [next] = db.select().from(schema.videoRepaintSegments)
    .where(eq(schema.videoRepaintSegments.id, segmentId)).all()
  return success(c, formatSegment(next!))
})

// POST /repaint/:id/segments/:segmentId/generate — 通道10 Seedance 2.0 Fast；扣费同短片复刻
app.post('/:id/segments/:segmentId/generate', async (c) => {
  const jobId = Number(c.req.param('id'))
  const segmentId = Number(c.req.param('segmentId'))
  const row = getJobOr404(jobId)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')
  if (!row.dramaId) return badRequest(c, '未绑定项目')

  const [seg] = db.select().from(schema.videoRepaintSegments)
    .where(eq(schema.videoRepaintSegments.id, segmentId)).all()
  if (!seg || seg.jobId !== jobId) return notFound(c, '分段不存在')
  if (!seg.videoPrompt?.trim()) return badRequest(c, '分段 Prompt 为空')

  let contentRefs: VideoContentRef[] = []
  try {
    contentRefs = seg.contentRefs ? JSON.parse(seg.contentRefs) : []
  } catch { /* ignore */ }
  if (!contentRefs.length) return badRequest(c, '分段缺少参考图（需原片关键帧或角色/场景/道具图），请重新打包分段')

  const body = await c.req.json().catch(() => ({} as any))
  let choice: ReturnType<typeof resolveRemakeChoice>
  try {
    choice = resolveRemakeChoice(body?.model, body?.resolution)
    assertRemakeUpstreamReady(choice)
  } catch (e: unknown) {
    return badRequest(c, String((e as Error)?.message || '服务暂不可用，请稍后重试'))
  }

  const duration = normalizeRemakeDuration(
    Math.max(4, Math.min(15, Math.round(Number(seg.durationSec) || 5))),
    choice.model,
  )
  // 与一键复刻一致：1 秒 1 元 + 每段 10 元服务费（不走通道折扣）
  const cost = resolveViralRemakeCreditCost(duration)
  const chargeAction = CREDIT_ACTIONS.VIRAL_REMAKE
  const billed = tryChargeUser(c, chargeAction, {
    summary: `长视频复刻分段 #${seg.segmentIndex + 1}`,
    dramaId: row.dramaId,
    resourceType: 'repaint_segment',
    resourceId: segmentId,
    flatCost: cost.total_credits,
    metadata: {
      provider: choice.provider || choice.mode,
      model: choice.model,
      resolution: choice.resolution,
      billed_seconds: duration,
      billing_unit: 'yuan_per_sec_plus_surcharge',
      yuan_per_sec: REMAKE_YUAN_PER_SEC,
      long_repaint: true,
      channel: Number(choice.channel_id) || choice.channel_id,
      video_credits: cost.video_credits,
      surcharge_yuan: REMAKE_SURCHARGE_YUAN,
      surcharge_credits: cost.surcharge_credits,
    },
  } as any)
  if (billed.error) return billed.error

  const aspectRatio = getDramaImageAspectRatio(row.dramaId)
  const imageUrls = contentRefs
    .filter((ref) => String(ref?.type || '').toLowerCase() === 'image' && String(ref?.url || '').trim())
    .map((ref) => String(ref.url).replace(/^\/+/, ''))

  try {
    db.update(schema.videoRepaintSegments).set({
      status: 'generating',
      errorMsg: null,
      updatedAt: now(),
    }).where(eq(schema.videoRepaintSegments.id, segmentId)).run()

    const genId = await generateVideo({
      dramaId: row.dramaId,
      prompt: seg.videoPrompt,
      model: choice.model,
      provider: choice.provider as any,
      referenceMode: 'multiple',
      referenceImageUrls: imageUrls,
      contentRefs,
      duration,
      aspectRatio,
      resolution: choice.resolution,
      configId: choice.configId,
      creditTransactionId: billed.charge.transactionId,
      userId: getAuthUser(c).id,
      style: 'long_repaint',
    })

    db.update(schema.videoRepaintSegments).set({
      videoGenerationId: genId,
      status: 'generating',
      updatedAt: now(),
    }).where(eq(schema.videoRepaintSegments.id, segmentId)).run()

    const [next] = db.select().from(schema.videoRepaintSegments)
      .where(eq(schema.videoRepaintSegments.id, segmentId)).all()
    return success(c, {
      segment: formatSegment(next!),
      video_generation_id: genId,
      credits_balance: billed.charge.balance,
      credit_cost: cost.total_credits,
      duration_sec: duration,
    })
  } catch (err: any) {
    tryRefundCharge(billed.charge.transactionId, {
      summary: '长视频复刻分段失败退款',
      dramaId: row.dramaId,
      resourceType: 'repaint_segment',
      resourceId: segmentId,
      metadata: { reason: err.message, long_repaint: true },
    })
    db.update(schema.videoRepaintSegments).set({
      status: 'failed',
      errorMsg: err.message,
      updatedAt: now(),
    }).where(eq(schema.videoRepaintSegments.id, segmentId)).run()
    return badRequest(c, err.message)
  }
})

// POST /repaint/:id/merge — ffmpeg 按镜头顺序拼接成片
app.post('/:id/merge', async (c) => {
  const jobId = Number(c.req.param('id'))
  const row = getJobOr404(jobId)
  if (!row) return notFound(c, '转绘任务不存在')
  if (!assertJobAccess(c, row)) return notFound(c, '转绘任务不存在')

  try {
    const result = await mergeRepaintJobSegments(jobId)
    const [next] = db.select().from(schema.videoRepaintJobs)
      .where(eq(schema.videoRepaintJobs.id, jobId)).all()
    return success(c, {
      job: formatJob(next!),
      merged_video_path: result.mergedVideoPath,
      duration: result.duration,
      clip_count: result.clipCount,
    })
  } catch (err: any) {
    return badRequest(c, err.message || '拼接失败')
  }
})

export default app
