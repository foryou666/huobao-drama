import { Hono } from 'hono'
import { and, desc, eq, inArray, isNull, like, or, sql } from 'drizzle-orm'
import { success, badRequest } from '../utils/response.js'
import type { AuthVariables } from '../middleware/auth.js'
import { getAuthUser } from '../middleware/auth.js'
import { db, schema } from '../db/index.js'
import {
  prepareViralRemake,
  prepareViralRemakeFromLocal,
  prepareViralRemakeFromMediaUrl,
  resolveViralRemakeShare,
  ensureRemakeClipWithinLimit,
  SHORT_REMAKE_MAX_SEC,
  MID_REMAKE_MAX_SEC,
  NEAR_MID_REMAKE_MAX_SEC,
  SEGMENT_MAX_SEC,
  classifyRemakePipeline,
  snapRemakeTargetDuration,
  buildRemakeContentRefs,
  ensureRemakeRefNoBurntSubtitles,
  REMAKE_ASPECT,
  REMAKE_MODEL,
  REMAKE_STYLE,
  REMAKE_SURCHARGE_YUAN,
  REMAKE_YUAN_PER_SEC,
  resolveViralRemakeCreditCost,
  remakeSurchargeCredits,
} from '../services/viral-remake.js'
import {
  assertRemakeUpstreamReady,
  enforceRemakeModelForPipeline,
  getRemakeUpstreamOptions,
  normalizeRemakeDuration,
  remakeHangMaxSecForModel,
  resolveRemakeChoice,
} from '../services/remake-upstream.js'
import { generateVideo } from '../services/video-generation.js'
import { tryChargeUser, tryRefundCharge } from '../utils/credit-charge.js'
import { CREDITS_PER_YUAN, CREDIT_ACTIONS } from '../constants/credit-actions.js'
import {
  findRecentUserVideoSubmit,
  videoSubmitIntervalMs,
} from '../utils/video-submit-dedup.js'
import {
  VIRAL_REMAKE_COURSE_PACKS,
  getViralRemakeCoursePack,
} from '../data/viral-remake-course-packs.js'
const app = new Hono<{ Variables: AuthVariables }>()

function publicRemakeError(err: unknown): string {
  let msg = String((err as any)?.message || '处理失败，请稍后重试')
  msg = msg
    .replace(/Hypit|hypit/gi, '')
    .replace(/净影|VidTidy|vidtidy|VIDTIDY/gi, '')
    .replace(/BlobDraw|iblob|blobdraw/gi, '')
    .replace(/wan3\.0-video|wan3\.0|wan-3\.0|Seedance|MiniMax|doubao_seedance|S\s*2\.5|S\s*2\.0/gi, '')
    .replace(/API Key|SHANGHAIOPC|BLOBDRAW/gi, '')
    .replace(/解析|下载|转存|分段/g, '处理')
    .replace(/通道\s*\d+|spark[_\s-]?hub/gi, '服务')
  if (/未配置|无效|余额不足|密钥|上游.*积分不足|服务账户余额不足/.test(msg)) {
    return '服务暂不可用，请稍后重试'
  }
  if (/图集/.test(msg)) return '该链接不是视频，请换一条视频链接'
  // 仅保留本站积分提示；上游积分/余额类一律不透出
  if (/^积分不足：本次需要\s+\d+\s+积分/.test(msg) || /^本站积分不足：/.test(msg)) return msg
  if (/积分不足|余额不足|额度不足/.test(msg)) return '处理失败，请稍后重试'
  return msg.trim() || '处理失败，请换一条链接重试'
}

function stripPrivatePrepareFields(result: Awaited<ReturnType<typeof prepareViralRemake>>) {
  // mode_hint 可公开（如「已截取前30秒」）；隐藏 prompt / model / studio
  const { default_prompt: _p, studio: _s, recommended_model: _m, ...publicData } = result
  return publicData
}

function extractSourceVideoUrl(row: typeof schema.videoGenerations.$inferSelect) {
  // 优先 imageUrl（生成时写入的参考视频路径）
  const fromImage = String(row.imageUrl || '').trim()
  if (fromImage) {
    if (/^https?:\/\//i.test(fromImage)) return fromImage
    return fromImage.startsWith('/') ? fromImage : `/${fromImage}`
  }
  try {
    const raw = String(row.referencePayload || '').trim()
    if (!raw) return ''
    const refs = JSON.parse(raw)
    if (!Array.isArray(refs)) return ''
    const video = refs.find((r: any) => String(r?.type || '').toLowerCase() === 'video' && r?.url)
    const url = String(video?.url || '').trim()
    if (!url) return ''
    if (/^https?:\/\//i.test(url)) return url
    return url.startsWith('/') ? url : `/${url}`
  } catch {
    return ''
  }
}

app.get('/meta', (c) => {
  const upstream = getRemakeUpstreamOptions()
  return success(c, {
    short_max_sec: SHORT_REMAKE_MAX_SEC,
    mid_max_sec: MID_REMAKE_MAX_SEC,
    near_mid_max_sec: NEAR_MID_REMAKE_MAX_SEC,
    segment_max_sec: SEGMENT_MAX_SEC,
    yuan_per_sec: REMAKE_YUAN_PER_SEC,
    surcharge_yuan: REMAKE_SURCHARGE_YUAN,
    surcharge_credits: remakeSurchargeCredits(),
    credits_per_yuan: CREDITS_PER_YUAN,
    /** 5s 参考价：5×100 + 1000 = 1500 */
    sample_cost: resolveViralRemakeCreditCost(5),
    modes: [
      { id: 'link', label: '抖音链接' },
      { id: 'upload', label: '上传视频' },
    ],
    upstream,
    default_model: upstream.default_model,
    default_resolution: upstream.default_resolution,
    pipelines: {
      mid_ref: { max_sec: MID_REMAKE_MAX_SEC, hint: 'S 2.5 Flash · 480p 单段挂参' },
      long_prompt: {
        min_sec: MID_REMAKE_MAX_SEC,
        hint: '本机多段≤30s + Flash·480p，成功后剪映拼接',
      },
    },
  })
})

/** 训练营练习包列表 */
app.get('/course-packs', (c) => {
  getAuthUser(c)
  return success(c, {
    items: VIRAL_REMAKE_COURSE_PACKS.map((p) => ({
      id: p.id,
      title: p.title,
      summary: p.summary,
      douyin_url: p.douyin_url || null,
      duration_sec: p.duration_sec ?? null,
      image_count: p.images.length,
      has_demo: !!p.demo_result_path,
    })),
  })
})

/** 单个练习包详情（含路径，供复刻页一键预填） */
app.get('/course-packs/:id', (c) => {
  getAuthUser(c)
  const pack = getViralRemakeCoursePack(c.req.param('id'))
  if (!pack) return badRequest(c, '练习包不存在')
  return success(c, pack)
})

function publicVideoSrc(row: typeof schema.videoGenerations.$inferSelect) {
  const raw = String(row.localPath || row.videoUrl || row.minioUrl || '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  return raw.startsWith('/') ? raw : `/${raw}`
}

function maskOperatorName(name: string | null | undefined) {
  const raw = String(name || '').trim()
  if (!raw) return '用户'
  if (raw.length <= 2) return `${raw[0]}*`
  return `${raw.slice(0, 1)}***${raw.slice(-1)}`
}

/**
 * GET /viral-remake/feed?scope=all|mine&limit=&offset=
 * 默认全站复刻作品（含生成中）；切换 mine 仅看自己的
 */
app.get('/feed', (c) => {
  const user = getAuthUser(c)
  const scope = String(c.req.query('scope') || 'all').toLowerCase() === 'mine' ? 'mine' : 'all'
  const limit = Math.min(Math.max(Number(c.req.query('limit') || 24), 1), 60)
  const offset = Math.max(Number(c.req.query('offset') || 0), 0)

  // style 标记 或 历史漏标的复刻提示词（管理员/早期任务）
  const remakeMatch = or(
    eq(schema.videoGenerations.style, REMAKE_STYLE),
    and(
      eq(schema.videoGenerations.model, REMAKE_MODEL),
      like(schema.videoGenerations.prompt, '严格跟随@视频1%'),
    ),
  )!
  const conditions = [
    isNull(schema.videoGenerations.deletedAt),
    remakeMatch,
  ]
  if (scope === 'mine') {
    conditions.push(eq(schema.videoGenerations.userId, user.id))
  }

  const where = and(...conditions)
  const totalRow = db.select({ n: sql<number>`count(*)` })
    .from(schema.videoGenerations)
    .where(where)
    .all()[0]
  const total = Number(totalRow?.n || 0)

  const rows = db.select().from(schema.videoGenerations)
    .where(where)
    .orderBy(desc(schema.videoGenerations.id))
    .limit(limit)
    .offset(offset)
    .all()

  const userIds = [...new Set(
    rows.map(r => r.userId).filter((id): id is number => Number.isFinite(id as number) && (id as number) > 0),
  )]
  const userMap = new Map(
    userIds.length
      ? db.select({
        id: schema.users.id,
        username: schema.users.username,
        displayName: schema.users.displayName,
      }).from(schema.users).where(inArray(schema.users.id, userIds)).all()
        .map(u => [u.id, u] as const)
      : [],
  )

  const items = rows.map((row) => {
    const owner = row.userId ? userMap.get(row.userId) : null
    const status = String(row.status || 'pending')
    const videoUrl = status === 'completed' ? publicVideoSrc(row) : ''
    const sourceUrl = extractSourceVideoUrl(row)
    return {
      id: row.id,
      status,
      duration_sec: row.duration || null,
      video_url: videoUrl,
      source_url: sourceUrl,
      created_at: row.createdAt,
      is_mine: row.userId === user.id,
      operator_name: maskOperatorName(owner?.displayName || owner?.username),
      // 不返回 model / prompt / channel
    }
  })

  return success(c, {
    scope,
    items,
    pagination: {
      limit,
      offset,
      total,
      has_more: offset + items.length < total,
    },
  })
})

/**
 * POST /viral-remake/resolve
 * 仅解析抖音分享链 → 无水印直链（不下片）。供 WorkBuddy 本机下载。
 * body: { url: string }
 */
app.post('/resolve', async (c) => {
  getAuthUser(c)
  let body: { url?: string }
  try {
    body = await c.req.json()
  } catch {
    return badRequest(c, '无效的 JSON')
  }
  try {
    const result = await resolveViralRemakeShare(String(body?.url || '').trim())
    return success(c, result)
  } catch (e: unknown) {
    console.error('[viral-remake/resolve]', e)
    return badRequest(c, publicRemakeError(e))
  }
})

/**
 * POST /viral-remake/prepare
 * body: { url?: string, video_path?: string, media_url?: string, title?: string }
 */
app.post('/prepare', async (c) => {
  let body: { url?: string; video_path?: string; media_url?: string; title?: string }
  try {
    body = await c.req.json()
  } catch {
    return badRequest(c, '无效的 JSON')
  }

  try {
    const videoPath = String(body?.video_path || '').trim()
    const mediaUrl = String(body?.media_url || '').trim()
    const title = String(body?.title || '').trim() || undefined
    let result

    if (videoPath) {
      result = await prepareViralRemakeFromLocal(videoPath, title)
    } else if (mediaUrl && /^https?:\/\//i.test(mediaUrl) && !/douyin|tiktok|kuaishou|xiaohongshu|xhslink/i.test(mediaUrl)) {
      result = await prepareViralRemakeFromMediaUrl(mediaUrl, title)
    } else {
      let url = String(body?.url || mediaUrl || '').trim()
      if (!url) return badRequest(c, '请粘贴视频链接或上传视频')
      if (!/^https?:\/\//i.test(url)) {
        const m = url.match(/https?:\/\/[^\s]+/i)
        if (!m) return badRequest(c, '请粘贴有效的视频链接')
        url = m[0]
      }
      result = await prepareViralRemake(url.replace(/[，。；;\s]+$/g, ''))
    }

    return success(c, stripPrivatePrepareFields(result))
  } catch (e: unknown) {
    console.error('[viral-remake/prepare]', e)
    return badRequest(c, publicRemakeError(e))
  }
})

/**
 * POST /viral-remake/generate — 固定 S 2.5 Flash · 480p；单段≤30s
 * 扣费=1秒1元 + 10元服务费（固定）
 */
app.post('/generate', async (c) => {
  let body: {
    video_path?: string
    image_paths?: string[]
    image_labels?: string[]
    user_note?: string
    duration_sec?: number
    model?: string
    resolution?: string
    /** 原片超过模型挂参上限时是否允许截断；默认 false */
    allow_trim?: boolean | number | string
  }
  try {
    body = await c.req.json()
  } catch {
    return badRequest(c, '无效的 JSON')
  }

  const rawVideoPath = String(body?.video_path || '').replace(/^\/+/, '')
  const imagePaths = Array.isArray(body?.image_paths)
    ? body.image_paths.map((p) => String(p || '').replace(/^\/+/, '')).filter(Boolean)
    : []
  const imageLabels = Array.isArray(body?.image_labels)
    ? body.image_labels.map((s) => String(s || '').trim().slice(0, 40))
    : []
  // 须与 buildRemakePrompt 一致：MCP/会话会把完整【逐镜锁定】剧本放进 user_note（上限 6000）
  const userNote = String(body?.user_note || '').trim().slice(0, 6000)

  let choice: ReturnType<typeof resolveRemakeChoice>
  try {
    choice = resolveRemakeChoice(body?.model, body?.resolution)
    assertRemakeUpstreamReady(choice)
  } catch (e: unknown) {
    return badRequest(c, publicRemakeError(e))
  }

  let videoPath = rawVideoPath
  let originalSourcePath = rawVideoPath.startsWith('static/')
    ? rawVideoPath
    : `static/${rawVideoPath}`
  let hangMax = remakeHangMaxSecForModel(choice.model)
  let duration = normalizeRemakeDuration(
    Math.round(Number(body?.duration_sec) || 10),
    choice.model,
  )
  try {
    const ensured = await ensureRemakeClipWithinLimit(
      rawVideoPath.startsWith('static/') ? rawVideoPath : `static/${rawVideoPath}`,
      hangMax,
    )
    originalSourcePath = ensured.source_path || originalSourcePath
    videoPath = ensured.path
    const allowTrim = body?.allow_trim === true || body?.allow_trim === 1 || body?.allow_trim === '1'
    const sourceDur = Number(ensured.source_duration_sec) || 0
    // 复刻硬锁 Flash·480p；单段≤30s。超长应本机多段，勿靠服务器静默截断
    const sourceForSnap = Number(ensured.source_duration_sec) || Number(ensured.duration_sec) || 10
    const pipeline = classifyRemakePipeline(sourceForSnap)
    choice = resolveRemakeChoice(
      enforceRemakeModelForPipeline(pipeline, choice.model),
      '480p',
    )
    hangMax = remakeHangMaxSecForModel(choice.model)
    if (ensured.trimmed && !allowTrim && sourceDur > MID_REMAKE_MAX_SEC + 0.05) {
      return badRequest(
        c,
        `原片约 ${Math.round(sourceDur)} 秒，超过单段上限 ${MID_REMAKE_MAX_SEC} 秒。请本机裁成多段（每段≤${MID_REMAKE_MAX_SEC}s）逐段复刻，完成后用剪映拼接；若只要前 ${MID_REMAKE_MAX_SEC} 秒请传 allow_trim=true。`,
      )
    }
    const snapped = snapRemakeTargetDuration(
      Math.min(sourceForSnap, ensured.duration_sec || sourceForSnap),
      pipeline,
    )
    duration = normalizeRemakeDuration(
      Math.min(hangMax, snapped, Math.round(ensured.duration_sec) || snapped),
      choice.model,
    )
    if (pipeline === 'mid_ref' && Number(ensured.duration_sec) >= 25) {
      duration = normalizeRemakeDuration(MID_REMAKE_MAX_SEC, choice.model)
    }
  } catch (e: unknown) {
    return badRequest(c, publicRemakeError(e))
  }

  // 挂参前抹底部烧录字幕（保留原声）；作品流原片仍用 originalSourcePath
  try {
    const nosub = await ensureRemakeRefNoBurntSubtitles(videoPath)
    if (nosub.blurred && nosub.path) videoPath = nosub.path
  } catch {
    /* 模糊失败则仍挂原片，靠 prompt 无字幕锁兜底 */
  }

  // 对白以调用方传入的 user_note/script 为准（MCP=WorkBuddy 本机听写原片）；服务端不跑百炼 ASR
  let built: ReturnType<typeof buildRemakeContentRefs>
  try {
    built = buildRemakeContentRefs(videoPath, imagePaths, {
      userNote,
      imageLabels,
    })
  } catch (e: unknown) {
    return badRequest(c, publicRemakeError(e))
  }

  const authUser = getAuthUser(c)
  const intervalMs = videoSubmitIntervalMs(authUser.role === 'admin')
  const recent = findRecentUserVideoSubmit(authUser.id, intervalMs)
  if (recent) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((Date.parse(recent.createdAt) + intervalMs - Date.now()) / 1000)
        || Math.ceil(intervalMs / 1000),
    )
    return badRequest(c, `提交过于频繁，请 ${retryAfterSec} 秒后再试`)
  }

  // 扣费 = 1秒1元等值积分 + 10元服务费（固定，不打折）；流水对外只显示「视频复刻」
  const cost = resolveViralRemakeCreditCost(duration)
  const flatCost = cost.total_credits
  const chargeAction = CREDIT_ACTIONS.VIRAL_REMAKE
  const chargeContext: Record<string, unknown> = {
    summary: '视频复刻',
    quantity: 1,
    resourceType: 'viral_remake',
    flatCost,
    metadata: {
      billed_seconds: duration,
      billing_unit: 'yuan_per_sec_plus_surcharge',
      yuan_per_sec: REMAKE_YUAN_PER_SEC,
      has_reference_video: true,
      viral_remake: true,
      video_credits: cost.video_credits,
      surcharge_yuan: REMAKE_SURCHARGE_YUAN,
      surcharge_credits: cost.surcharge_credits,
      remake_channel: choice.channel_id,
      remake_model: choice.model,
      remake_resolution: choice.resolution,
    },
  }

  const billed = tryChargeUser(c, chargeAction, chargeContext as any)
  if (billed.error) return billed.error

  try {
    // 挂给上游的是静音参考片（避免版权配乐拦截）；作品流「原片」仍用带声音的源片
    const silentPath = videoPath.startsWith('static/')
      ? videoPath
      : `static/${videoPath.replace(/^static\//, '')}`
    const originalPath = String(originalSourcePath || silentPath).replace(/^\/+/, '')
    const sourcePath = originalPath.startsWith('static/')
      ? originalPath
      : `static/${originalPath}`
    const id = await generateVideo({
      prompt: built.prompt,
      model: choice.model,
      provider: choice.provider as any,
      referenceMode: 'multiple',
      referenceImageUrls: built.referenceImageUrls,
      contentRefs: built.contentRefs as any,
      duration,
      aspectRatio: REMAKE_ASPECT,
      resolution: choice.resolution,
      configId: choice.configId,
      creditTransactionId: billed.charge.transactionId,
      userId: authUser.id,
      submitGraceSeconds: 15,
      isAdmin: authUser.role === 'admin',
      // 入库即标记，避免异步处理后 style 丢失导致作品流漏掉
      style: REMAKE_STYLE,
      imageUrl: sourcePath,
    })

    // 再写一次兜底（防复用/竞态）
    db.update(schema.videoGenerations)
      .set({
        style: REMAKE_STYLE,
        imageUrl: sourcePath,
      })
      .where(eq(schema.videoGenerations.id, id))
      .run()

    const [record] = db.select().from(schema.videoGenerations)
      .where(eq(schema.videoGenerations.id, id)).all()

    return success(c, {
      id,
      status: record?.status || 'pending',
      duration_sec: duration,
      credit_cost: flatCost,
      model: choice.model,
      resolution: choice.resolution,
      channel_id: choice.channel_id,
      model_label: choice.model_label,
    })
  } catch (e: unknown) {
    tryRefundCharge(billed.charge.transactionId, {
      summary: '视频复刻',
      metadata: { viral_remake: true },
    })
    console.error('[viral-remake/generate]', e)
    return badRequest(c, publicRemakeError(e))
  }
})

export default app
