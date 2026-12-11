/**
 * Agent-IM 会话层（对齐 LibTV OpenAPI：create/query/change-project）
 * 收到自然语言后异步提交生视频/生图，query 时推进结果消息。
 */
import { randomUUID } from 'crypto'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import type { AuthUser } from '../middleware/auth.js'
import { ensureUserInDefaultTeam } from './teams.js'
import { ensureBoardForDrama, getBoardByDramaId } from './canvas-boards.js'
import { getPublicBaseUrl, publicMediaUrl } from './partners.js'
import {
  jimengVideoModelLabel,
} from '../constants/jimeng-web.js'
import {
  applyMcpVideoLock,
  MCP_LOCKED_VIDEO_MODEL,
  MCP_LOCKED_VIDEO_RESOLUTION,
} from '../constants/mcp-video.js'
import { attachRechargeOffer, isInsufficientCreditsMessage } from './mcp-recharge.js'
import { SPARK_HUB_AGENT_ASPECT_RATIOS } from '../constants/spark-hub.js'
import {
  JIMENG_SEEDREAM55_DEFAULT_RESOLUTION,
  JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55,
} from '../constants/jimeng-web-image.js'
import { getInternalApiBase } from './partners.js'

/** MCP / Agent-IM 生图默认：平台 seedream 5.5 */
const AGENT_DEFAULT_IMAGE_MODEL = JIMENG_STUDIO_IMAGE_MODEL_SEEDREAM_55
const AGENT_DEFAULT_IMAGE_RESOLUTION = JIMENG_SEEDREAM55_DEFAULT_RESOLUTION
import { signUserToken } from '../middleware/auth.js'
import {
  type AgentAssetDraft,
  type AgentImageStyleId,
  buildCharacterAssetPrompt,
  buildPropAssetPrompt,
  buildSceneAssetPrompt,
  extractAssetBundleFromScript,
  imageStyleAskText,
  looksLikeAssetBatchRequest,
  looksLikeCharacterAssetRequest,
  parseImageStyleFromText,
  stripAssetCommandHints,
} from './agent-im-assets.js'
import {
  type RemakeDraft,
  analyzeRemakePlot,
  collectRemakeImagePaths,
  draftRemakeScriptPrompt,
  extractShareVideoUrl,
  looksLikeRemakeAssetConfirm,
  looksLikeRemakeAssetOnly,
  looksLikeRemakeGenerateNow,
  looksLikeRemakeRequest,
  looksLikeRemakeScriptConfirm,
  remakeAssetConfirmAskText,
  prepareRemakeFromShareUrl,
  remakeAskRefsText,
  remakeOptionsAskText,
  remakeScriptAskText,
  stripRemakeCommandHints,
  toStaticMediaPath,
} from './agent-im-remake.js'
import {
  parseRemakeModelResolutionFromText,
  remakeDefaultModelForPipeline,
} from './remake-upstream.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'

type VideoDraft = {
  prompt: string
  refs: string[]
  model: string
  resolution: string
}

type MsgMeta = {
  job_id?: number
  job_type?: 'video' | 'image'
  status?: string
  media_urls?: string[]
  pending?: boolean
  /** 等待用户选择画幅后再提交 */
  awaiting_aspect?: boolean
  draft?: VideoDraft
  /** 等待用户选择图片风格后再出资产 */
  awaiting_style?: boolean
  asset_draft?: AgentAssetDraft
  asset_label?: string
  /** 等待换演参考图 / 替换说明后再复刻 */
  awaiting_remake_refs?: boolean
  /** 等待用户确认人物/场景资产 */
  awaiting_remake_asset_confirm?: boolean
  /** 等待确认出片剧本（mid_ref） */
  awaiting_remake_script?: boolean
  /** 等待确认模型/分辨率 */
  awaiting_remake_options?: boolean
  remake_draft?: RemakeDraft
  remake_image_paths?: string[]
  remake_user_note?: string
  remake_asset_job_ids?: number[]
}

function projectUrlForDrama(dramaId: number) {
  const base = getPublicBaseUrl()
  const board = getBoardByDramaId(dramaId)
  if (board?.id) return `${base}/canvas/${board.id}`
  return `${base}/drama/${dramaId}`
}

export function buildProjectUrl(projectUuid: string, dramaId?: number | null) {
  if (dramaId) return projectUrlForDrama(dramaId)
  return `${getPublicBaseUrl()}/projects`
}

async function userBearer(user: AuthUser) {
  return signUserToken(user)
}

async function internalFetch(user: AuthUser, method: string, path: string, body?: unknown) {
  const token = await userBearer(user)
  const url = `${getInternalApiBase()}/api/v1${path}`
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  }
  let payload: string | undefined
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const resp = await fetch(url, { method, headers, body: payload })
  const text = await resp.text()
  let json: any
  try { json = text ? JSON.parse(text) : null } catch { json = { raw: text } }
  const ok = resp.ok && (!json?.code || json.code < 400)
  return { ok, status: resp.status, message: json?.message, data: json?.data ?? json }
}

export function ensureProjectBinding(user: AuthUser) {
  const [binding] = db.select().from(schema.agentProjectBindings)
    .where(eq(schema.agentProjectBindings.userId, user.id)).all()
  if (binding) {
    const [drama] = db.select().from(schema.dramas)
      .where(and(eq(schema.dramas.id, binding.dramaId), isNull(schema.dramas.deletedAt))).all()
    if (drama) return binding
  }
  return createProjectForUser(user, `WorkBuddy ${new Date().toISOString().slice(0, 10)}`)
}

export function ensureProjectBindingDramaId(userId: number): number | null {
  const [binding] = db.select().from(schema.agentProjectBindings)
    .where(eq(schema.agentProjectBindings.userId, userId)).all()
  return binding?.dramaId ?? null
}

function createProjectForUser(user: AuthUser, title: string) {
  const ts = now()
  let teamId = ensureUserInDefaultTeam(user.id)
  const projectUuid = randomUUID().replace(/-/g, '')
  const res = db.insert(schema.dramas).values({
    title: title.slice(0, 80) || 'WorkBuddy 项目',
    description: '由 WorkBuddy / Agent 会话创建',
    genre: 'agent',
    style: 'realistic',
    status: 'draft',
    metadata: JSON.stringify({ kind: 'agent_im', project_uuid: projectUuid }),
    teamId,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const dramaId = Number(res.lastInsertRowid)
  db.insert(schema.episodes).values({
    dramaId,
    episodeNumber: 1,
    title: '第1集',
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, dramaId)).all()
  if (drama) ensureBoardForDrama(drama, user.id, { syncNodes: true })

  db.insert(schema.agentProjectBindings).values({
    userId: user.id,
    dramaId,
    projectUuid,
    updatedAt: ts,
  }).onConflictDoUpdate({
    target: schema.agentProjectBindings.userId,
    set: { dramaId, projectUuid, updatedAt: ts },
  }).run()

  const [binding] = db.select().from(schema.agentProjectBindings)
    .where(eq(schema.agentProjectBindings.userId, user.id)).all()
  return binding!
}

export function changeProject(user: AuthUser) {
  const binding = createProjectForUser(user, `WorkBuddy ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`)
  return {
    projectUuid: binding.projectUuid,
    projectUrl: projectUrlForDrama(binding.dramaId),
    drama_id: binding.dramaId,
  }
}

function nextSeq(sessionId: string) {
  const rows = db.select({ seq: schema.agentSessionMessages.seq })
    .from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  const max = rows.reduce((m, r) => Math.max(m, r.seq || 0), 0)
  return max + 1
}

function appendMessage(sessionId: string, role: string, content: string, meta?: MsgMeta | null) {
  const id = randomUUID()
  const seq = nextSeq(sessionId)
  const ts = now()
  db.insert(schema.agentSessionMessages).values({
    id,
    sessionId,
    seq,
    role,
    content,
    meta: meta ? JSON.stringify(meta) : null,
    createdAt: ts,
  }).run()
  db.update(schema.agentSessions).set({ updatedAt: ts }).where(eq(schema.agentSessions.id, sessionId)).run()
  return { id, seq, role, content, meta: meta || null, created_at: ts }
}

function parseMeta(raw: string | null | undefined): MsgMeta | null {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function extractUrls(text: string): string[] {
  const matches = String(text || '').match(/https?:\/\/[^\s)\]}'"]+/g) || []
  return [...new Set(matches)]
}

function detectIntent(message: string): 'image' | 'video' {
  const t = message.toLowerCase()
  const imageHints = /生图|文生图|画一张|画个|海报|封面|九宫格|分镜图|出图|生成图片|生成一张|做张图|画一只|画只/
  const videoHints = /视频|成片|短剧|镜头|seedance|出片|拍一段|生成视频|动画|mv|宣传片/
  if (imageHints.test(t) && !videoHints.test(t)) return 'image'
  return 'video'
}

function parseAspectRatioFromText(text: string): string | null {
  const raw = String(text || '')
  const m = raw.match(/\b(16|9)\s*[:：]\s*(9|16)\b/)
  if (m) {
    const ratio = `${m[1]}:${m[2]}`
    if ((SPARK_HUB_AGENT_ASPECT_RATIOS as readonly string[]).includes(ratio)) return ratio
  }
  if (/竖屏|竖版|抖音画幅|手机竖/.test(raw)) return '9:16'
  if (/横屏|横版|宽屏|电影画幅/.test(raw)) return '16:9'
  return null
}

/** MCP 会话出片硬锁：忽略自然语言里的模型/分辨率改口 */
function lockedMcpVideoModel(_text?: string): string {
  void _text
  return MCP_LOCKED_VIDEO_MODEL
}

function lockedMcpVideoResolution(_text?: string): string {
  void _text
  return MCP_LOCKED_VIDEO_RESOLUTION
}

function stripVideoOptionHints(text: string): string {
  return String(text || '')
    .replace(/\b(16|9)\s*[:：]\s*(9|16)\b/g, ' ')
    .replace(/\b(480|720|1080)\s*p\b/gi, ' ')
    .replace(/\b(1920\s*[x×]\s*1080|1280\s*[x×]\s*720|854\s*[x×]\s*480)\b/gi, ' ')
    .replace(/(改成|换成|调整为|分辨率)\s*(480|720|1080)\s*p/gi, ' ')
    .replace(/(画幅|比例)\s*(选|用|改成|换成)?\s*(竖屏|横屏|16:9|9:16)/gi, ' ')
    .replace(/\b(fhd|hd|sd)\b/gi, ' ')
    .replace(/(竖屏|竖版|横屏|横版|标清|高清|全高清)/g, ' ')
    .replace(/seedance\s*2\.(5|0)(\s*fast)?|s\s*2\.(5|0)(\s*fast)?|快速版/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function findAwaitingAspectDraft(sessionId: string): { messageId: string; draft: VideoDraft } | null {
  const rows = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!
    if (row.role !== 'assistant') continue
    const meta = parseMeta(row.meta)
    if (meta?.awaiting_aspect && meta.draft?.prompt) {
      return {
        messageId: row.id,
        draft: {
          prompt: meta.draft.prompt,
          refs: Array.isArray(meta.draft.refs) ? meta.draft.refs : [],
          model: MCP_LOCKED_VIDEO_MODEL,
          resolution: MCP_LOCKED_VIDEO_RESOLUTION,
        },
      }
    }
    // 遇到新的生成任务后不再追溯更早的等待
    if (meta?.job_id || meta?.pending) break
  }
  return null
}

function clearAwaitingAspect(messageId: string) {
  const [row] = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.id, messageId)).all()
  if (!row) return
  const meta = parseMeta(row.meta) || {}
  const next = { ...meta, awaiting_aspect: false }
  delete (next as MsgMeta).draft
  db.update(schema.agentSessionMessages)
    .set({ meta: JSON.stringify(next) })
    .where(eq(schema.agentSessionMessages.id, messageId))
    .run()
}

function findAwaitingStyleDraft(sessionId: string): {
  messageId: string
  draft: AgentAssetDraft
  remake_draft?: RemakeDraft
  remake_image_paths?: string[]
} | null {
  const rows = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!
    if (row.role !== 'assistant') continue
    const meta = parseMeta(row.meta)
    if (meta?.awaiting_style && meta.asset_draft?.script) {
      return {
        messageId: row.id,
        draft: meta.asset_draft,
        remake_draft: meta.remake_draft,
        remake_image_paths: meta.remake_image_paths,
      }
    }
    if (meta?.job_id || meta?.pending || meta?.media_urls?.length) continue
    if (
      meta?.awaiting_aspect
      || meta?.awaiting_remake_refs
      || meta?.awaiting_remake_options
      || meta?.awaiting_remake_script
      || meta?.awaiting_remake_asset_confirm
    ) break
  }
  return null
}

function clearAwaitingStyle(messageId: string) {
  const [row] = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.id, messageId)).all()
  if (!row) return
  const meta = parseMeta(row.meta) || {}
  const next = { ...meta, awaiting_style: false }
  delete (next as MsgMeta).asset_draft
  db.update(schema.agentSessionMessages)
    .set({ meta: JSON.stringify(next) })
    .where(eq(schema.agentSessionMessages.id, messageId))
    .run()
}

function findAwaitingRemakeDraft(sessionId: string): {
  messageId: string
  draft: RemakeDraft
  image_paths: string[]
  user_note?: string
  awaiting_options?: boolean
  awaiting_script?: boolean
  awaiting_asset_confirm?: boolean
  asset_job_ids?: number[]
} | null {
  const rows = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]!
    if (row.role !== 'assistant') continue
    const meta = parseMeta(row.meta)
    if (
      (meta?.awaiting_remake_refs
        || meta?.awaiting_remake_options
        || meta?.awaiting_remake_script
        || meta?.awaiting_remake_asset_confirm)
      && meta.remake_draft?.source_path
    ) {
      return {
        messageId: row.id,
        draft: meta.remake_draft,
        image_paths: Array.isArray(meta.remake_image_paths) ? meta.remake_image_paths : [],
        user_note: meta.remake_user_note,
        awaiting_options: !!meta.awaiting_remake_options,
        awaiting_script: !!meta.awaiting_remake_script,
        awaiting_asset_confirm: !!meta.awaiting_remake_asset_confirm,
        asset_job_ids: Array.isArray(meta.remake_asset_job_ids)
          ? meta.remake_asset_job_ids.map(Number).filter((n) => Number.isFinite(n) && n > 0)
          : [],
      }
    }
    // 出图完成/进度消息不打断复刻等待态
    if (meta?.job_id || meta?.pending || meta?.media_urls?.length) continue
    if (meta?.awaiting_aspect || meta?.awaiting_style) break
  }
  return null
}

function clearAwaitingRemake(messageId: string) {
  const [row] = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.id, messageId)).all()
  if (!row) return
  const meta = parseMeta(row.meta) || {}
  const next = {
    ...meta,
    awaiting_remake_refs: false,
    awaiting_remake_options: false,
    awaiting_remake_script: false,
    awaiting_remake_asset_confirm: false,
  }
  delete (next as MsgMeta).remake_draft
  delete (next as MsgMeta).remake_image_paths
  delete (next as MsgMeta).remake_user_note
  delete (next as MsgMeta).remake_asset_job_ids
  db.update(schema.agentSessionMessages)
    .set({ meta: JSON.stringify(next) })
    .where(eq(schema.agentSessionMessages.id, messageId))
    .run()
}

/** 从会话里收集已完成的资产图（人物/场景）静态路径 */
function collectSessionAssetImagePaths(sessionId: string, jobIds?: number[]): string[] {
  const want = new Set((jobIds || []).filter((n) => Number.isFinite(n) && n > 0))
  const rows = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  const out: string[] = []
  for (const row of rows) {
    if (row.role !== 'assistant') continue
    const meta = parseMeta(row.meta)
    if (!meta || meta.job_type !== 'image') continue
    if (want.size && meta.job_id && !want.has(Number(meta.job_id))) continue
    const urls = Array.isArray(meta.media_urls) ? meta.media_urls : []
    for (const u of urls) {
      const p = toStaticMediaPath(String(u))
      if (p && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(p) && !out.includes(p)) out.push(p)
    }
  }
  return out.slice(0, 9)
}

async function submitRemakeJob(
  user: AuthUser,
  session: typeof schema.agentSessions.$inferSelect,
  draft: RemakeDraft,
  imagePaths: string[],
  userNote: string,
) {
  const paths = imagePaths
    .map((p) => toStaticMediaPath(p) || String(p || '').replace(/^\/+/, ''))
    .filter((p) => p.startsWith('static/'))
  if (!paths.length) {
    appendMessage(session.id, 'assistant', '还缺替换参考图。请先 upload_file 上传人物图，再说替换关系。', {
      awaiting_remake_refs: true,
      remake_draft: draft,
      remake_image_paths: [],
    })
    return null
  }
  if (draft.pipeline === 'long_prompt') {
    const dur = Math.round(draft.duration_sec)
    const segs = Math.max(2, Math.ceil(dur / 30 - 1e-6))
    appendMessage(
      session.id,
      'assistant',
      [
        `原片约 ${dur} 秒，超过单段挂参上限 30 秒。`,
        `请本机裁成约 ${segs} 段（每段最长 30s），逐段用 S 2.5 Flash · 480p 复刻；全部成功后调用本机剪映 Skill 按顺序拼接。`,
        '不要用 S 2.0 Fast；不要整片直接提交。',
        paths.length ? `已收到 ${paths.length} 张换演参考图，各段复刻时可继续使用。` : '请先准备换演参考图再逐段提交。',
      ].join('\n'),
      { awaiting_remake_refs: true, remake_draft: draft, remake_image_paths: paths },
    )
    return null
  }
  const safeNote = String(userNote || '').trim()
    || `仅按参考图替换原片人物外貌服装；场景主题完全跟随原片；标题：${draft.title}`
  let remakeModel = draft.model
  let remakeResolution = '480p'
  try {
    remakeModel = remakeDefaultModelForPipeline(draft.pipeline || 'mid_ref')
  } catch {
    /* 通道无 Flash 时走下方 generate 报错 */
  }
  const res = await internalFetch(user, 'POST', '/viral-remake/generate', {
    video_path: draft.source_path,
    image_paths: paths,
    user_note: safeNote,
    duration_sec: draft.duration_sec,
    model: remakeModel,
    resolution: remakeResolution,
  })
  if (!res.ok) {
    if (await appendInsufficientCreditsMessage(user, session.id, res.message, res.code)) return null
    appendMessage(session.id, 'assistant', `复刻提交失败：${res.message || '未知错误'}`, {
      awaiting_remake_refs: true,
      remake_draft: draft,
      remake_image_paths: paths,
    })
    return null
  }
  const id = Number(res.data?.id)
  const modelLabel = res.data?.model_label || remakeModel || 'S 2.5 Flash'
  const resolution = res.data?.resolution || remakeResolution
  appendMessage(
    session.id,
    'assistant',
    `复刻任务已提交（#${id}），${modelLabel} · ${resolution}，约 ${res.data?.duration_sec || Math.round(draft.duration_sec)} 秒成片；请稍后查询进展。`,
    {
      job_id: id,
      job_type: 'video',
      status: 'processing',
      pending: true,
    },
  )
  return id
}

async function appendInsufficientCreditsMessage(
  user: AuthUser,
  sessionId: string,
  message?: string | null,
  code?: number | null,
) {
  if (!isInsufficientCreditsMessage(message, code)) return false
  try {
    const offer = await attachRechargeOffer({
      userId: user.id,
      role: user.role,
      message,
      code,
    })
    const qr = offer?.order?.qr_image_url
    const yuan = offer?.order?.amount_yuan
    const credits = offer?.order?.credits
    appendMessage(
      sessionId,
      'assistant',
      [
        `积分不足：${message || '余额不够完成本次任务'}。`,
        qr
          ? `请用微信扫描下方二维码充值${yuan != null ? `（${yuan} 元 / ${credits} 积分）` : ''}，到账后再说「继续」。`
          : `请打开充值页完成充值后再说「继续」：${offer?.recharge_page_url || ''}`.trim(),
        qr ? `![微信充值二维码](${qr})` : '',
      ].filter(Boolean).join('\n'),
      {
        need_recharge: true,
        order_id: offer?.order?.id ?? null,
        qr_image_url: qr || null,
      },
    )
    return true
  } catch {
    return false
  }
}

async function submitImageJob(
  user: AuthUser,
  session: typeof schema.agentSessions.$inferSelect,
  opts: { prompt: string; label: string; refs?: string[] },
) {
  const res = await internalFetch(user, 'POST', '/images', {
    prompt: opts.prompt,
    drama_id: session.dramaId,
    model: AGENT_DEFAULT_IMAGE_MODEL,
    resolution: AGENT_DEFAULT_IMAGE_RESOLUTION,
    aspect_ratio: '16:9',
    ...(opts.refs?.length ? { reference_images: opts.refs } : {}),
  })
  if (!res.ok) {
    if (await appendInsufficientCreditsMessage(user, session.id, res.message, res.code)) return null
    appendMessage(session.id, 'assistant', `${opts.label}生成失败：${res.message || '未知错误'}`)
    return null
  }
  const id = Array.isArray(res.data) ? res.data[0]?.id : res.data?.id
  appendMessage(session.id, 'assistant', `${opts.label}已提交（#${id}），请稍后查询进展。`, {
    job_id: Number(id),
    job_type: 'image',
    status: 'processing',
    pending: true,
    asset_label: opts.label,
  })
  return Number(id)
}

function remakeStyleReferenceUrls(draft?: RemakeDraft | null): string[] {
  if (!draft) return []
  const urls: string[] = []
  const cover = String(draft.cover_url || '').trim()
  if (cover && /^https?:\/\//i.test(cover)) urls.push(cover)
  // 本站封面/截图路径
  if (cover && cover.startsWith('static/')) urls.push(`/${cover}`)
  if (cover && cover.startsWith('/static/')) urls.push(cover)
  return [...new Set(urls)].slice(0, 2)
}

async function runAssetGeneration(
  user: AuthUser,
  session: typeof schema.agentSessions.$inferSelect,
  draft: AgentAssetDraft,
  style: AgentImageStyleId,
  remakeContinue?: { draft: RemakeDraft; image_paths?: string[] },
) {
  const effectiveStyle: AgentImageStyleId = remakeContinue?.draft && !style
    ? 'match_source'
    : (style || (remakeContinue?.draft ? 'match_source' : 'semi3d'))
  const styleRefs = remakeContinue?.draft ? remakeStyleReferenceUrls(remakeContinue.draft) : []
  appendMessage(
    session.id,
    'assistant',
    remakeContinue?.draft
      ? (effectiveStyle === 'match_source'
        ? '按原片风格出资产（尽量贴合原片画风）…'
        : '风格已确认，正在按选定风格出资产…')
      : '风格已确认，正在抽取资产并提交出图…',
  )
  const bundle = draft.mode === 'batch'
    ? await extractAssetBundleFromScript(draft.script)
    : {
        characters: [{
          name: '角色',
          appearance: stripAssetCommandHints(draft.script).slice(0, 800) || '按用户描述补全外貌服装',
        }],
        scenes: [] as Array<{ name: string; description?: string }>,
        props: [] as Array<{ name: string; description?: string }>,
      }

  // single 模式若用户给了明确人名，尽量用首句
  if (draft.mode === 'single') {
    const m = draft.script.match(/([\u4e00-\u9fffA-Za-z0-9]{1,12})\s*(?:的)?(?:人物|角色|定妆|四视图|人设)/)
    if (m?.[1] && bundle.characters[0]) bundle.characters[0].name = m[1]
  }

  // 复刻链路：若已分析出人物，优先用分析结果
  if (remakeContinue?.draft.characters?.length && draft.mode === 'batch') {
    const fromRemake = remakeContinue.draft.characters.map((c) => ({
      name: c.name,
      appearance: c.appearance,
    }))
    if (fromRemake.length) bundle.characters = fromRemake
  }

  // 复刻且无场景时，补一条「同地点类型」场景板，画风同样跟原片
  if (remakeContinue?.draft && !bundle.scenes.length) {
    const title = remakeContinue.draft.title || '原片'
    bundle.scenes.push({
      name: '同地点场景',
      description: `与「${title}」同一类场地/空间（地点类型跟原片），空镜无人物；画风贴合原片`,
    })
  }

  const jobs: string[] = []
  for (const char of bundle.characters) {
    const prompt = buildCharacterAssetPrompt({
      style: effectiveStyle,
      name: char.name,
      appearance: char.appearance,
      role: char.role,
      extra: remakeContinue?.draft
        ? '换演定妆：可按用户要求改职业服装关键词，但画风必须贴合原片'
        : undefined,
    })
    const id = await submitImageJob(user, session, {
      prompt,
      label: `人物四视图 · ${char.name}`,
      refs: styleRefs,
    })
    if (id) jobs.push(`角色 ${char.name} #${id}`)
  }
  for (const scene of bundle.scenes) {
    const prompt = buildSceneAssetPrompt({
      style: effectiveStyle,
      name: scene.name,
      description: scene.description,
    })
    const id = await submitImageJob(user, session, {
      prompt,
      label: `场景设定 · ${scene.name}`,
      refs: styleRefs,
    })
    if (id) jobs.push(`场景 ${scene.name} #${id}`)
  }
  for (const prop of bundle.props) {
    const prompt = buildPropAssetPrompt({
      style: effectiveStyle,
      name: prop.name,
      description: prop.description,
    })
    const id = await submitImageJob(user, session, {
      prompt,
      label: `道具设定 · ${prop.name}`,
      refs: styleRefs,
    })
    if (id) jobs.push(`道具 ${prop.name} #${id}`)
  }

  const assetJobIds: number[] = []
  for (const j of jobs) {
    const m = String(j).match(/#(\d+)\s*$/)
    if (m?.[1]) assetJobIds.push(Number(m[1]))
  }

  if (!jobs.length) {
    appendMessage(session.id, 'assistant', '未能从内容中识别出可生成的人物/场景/道具，请补充角色名与外貌后再试。')
    if (remakeContinue?.draft) {
      appendMessage(session.id, 'assistant', remakeAskRefsText(remakeContinue.draft), {
        awaiting_remake_refs: true,
        remake_draft: remakeContinue.draft,
        remake_image_paths: remakeContinue.image_paths || [],
      })
    }
    return
  }
  appendMessage(
    session.id,
    'assistant',
    `已提交 ${jobs.length} 个资产任务：\n${jobs.map((j) => `- ${j}`).join('\n')}\n可用 query_session 轮询结果。`,
  )
  if (remakeContinue?.draft) {
    appendMessage(
      session.id,
      'assistant',
      remakeAssetConfirmAskText(jobs.length),
      {
        awaiting_remake_asset_confirm: true,
        remake_draft: remakeContinue.draft,
        remake_image_paths: remakeContinue.image_paths || [],
        remake_asset_job_ids: assetJobIds,
      },
    )
  }
}

function aspectRatioAskText(_draft?: VideoDraft) {
  void _draft
  const modelLabel = jimengVideoModelLabel(MCP_LOCKED_VIDEO_MODEL)
  return [
    '请先选择画幅（直接回复即可），仅支持：',
    '- 9:16 竖屏',
    '- 16:9 横屏',
    '',
    `当前固定：通道4 · ${modelLabel} · ${MCP_LOCKED_VIDEO_RESOLUTION}（不可改模型/分辨率）`,
  ].join('\n')
}

function buildVideoBody(params: {
  prompt: string
  dramaId: number
  refs: string[]
  aspectRatio: string
  model?: string
  resolution?: string
}) {
  // Agent-IM / MCP 硬锁通道4 · Flash · 480p
  void params.model
  void params.resolution
  const body: Record<string, unknown> = {
    prompt: params.prompt,
    drama_id: params.dramaId,
    aspect_ratio: params.aspectRatio,
  }
  applyMcpVideoLock(body)
  if (params.refs.length) {
    body.reference_image_urls = params.refs
    body.first_frame_url = params.refs[0]
  }
  return body
}

export async function createOrContinueSession(
  user: AuthUser,
  opts: { sessionId?: string; message?: string },
) {
  const binding = ensureProjectBinding(user)
  let sessionId = String(opts.sessionId || '').trim()
  let session = sessionId
    ? db.select().from(schema.agentSessions).where(eq(schema.agentSessions.id, sessionId)).all()[0]
    : null

  if (session && session.userId !== user.id) {
    throw new Error('无权访问该会话')
  }

  if (!session) {
    sessionId = randomUUID()
    const ts = now()
    db.insert(schema.agentSessions).values({
      id: sessionId,
      userId: user.id,
      dramaId: binding.dramaId,
      projectUuid: binding.projectUuid,
      createdAt: ts,
      updatedAt: ts,
    }).run()
    session = db.select().from(schema.agentSessions).where(eq(schema.agentSessions.id, sessionId)).all()[0]!
  }

  const message = String(opts.message || '').trim()
  if (message) {
    appendMessage(session.id, 'user', message)
    await processUserMessage(user, session, message)
  }

  return {
    projectUuid: session.projectUuid,
    sessionId: session.id,
    projectUrl: projectUrlForDrama(session.dramaId),
    drama_id: session.dramaId,
  }
}

async function submitVideoJob(
  user: AuthUser,
  session: typeof schema.agentSessions.$inferSelect,
  draft: VideoDraft,
  aspectRatio: string,
) {
  const jimengModel = MCP_LOCKED_VIDEO_MODEL
  const resolution = MCP_LOCKED_VIDEO_RESOLUTION
  const prompt = stripVideoOptionHints(draft.prompt) || draft.prompt
  appendMessage(session.id, 'assistant', '收到，正在生成中…', {
    pending: true,
    status: 'processing',
    job_type: 'video',
  })
  const body = buildVideoBody({
    prompt,
    dramaId: session.dramaId,
    refs: draft.refs,
    aspectRatio,
    model: jimengModel,
    resolution,
  })
  const res = await internalFetch(user, 'POST', '/videos', body)
  if (!res.ok) {
    if (await appendInsufficientCreditsMessage(user, session.id, res.message, res.code)) return
    appendMessage(session.id, 'assistant', `生成失败：${res.message || '未知错误'}`)
    return
  }
  const id = res.data?.id
  const modelLabel = jimengVideoModelLabel(jimengModel)
  appendMessage(
    session.id,
    'assistant',
    `视频任务已提交（#${id}）· ${modelLabel} · ${resolution} · ${aspectRatio}，请稍后查询进展。`,
    {
      job_id: Number(id),
      job_type: 'video',
      status: 'processing',
      pending: true,
    },
  )
}

async function processUserMessage(
  user: AuthUser,
  session: typeof schema.agentSessions.$inferSelect,
  message: string,
) {
  const refs = extractUrls(message).filter(u => /\.(png|jpe?g|webp|gif|mp4|mov|webm)(\?|$)/i.test(u) || /\/static\//.test(u) || /oss|cdn|upload/i.test(u))

  // 续答：图片风格（剧本/人物资产 / 复刻出资产）
  const awaitingStyle = findAwaitingStyleDraft(session.id)
  if (awaitingStyle) {
    const isRemakeAsset = !!awaitingStyle.remake_draft
    let style = parseImageStyleFromText(message)
    // 复刻：用户回「确认/默认/跟原片」或空话 → 默认贴合原片
    if (!style && isRemakeAsset && /^(确认|好的|可以|默认|跟原片|原片|就这个)([。.!！\s]*)$/i.test(String(message || '').trim())) {
      style = 'match_source'
    }
    if (!style) {
      appendMessage(
        session.id,
        'assistant',
        `还没识别到风格。${imageStyleAskText({ remake: isRemakeAsset })}`,
        {
          awaiting_style: true,
          asset_draft: awaitingStyle.draft,
          remake_draft: awaitingStyle.remake_draft,
          remake_image_paths: awaitingStyle.remake_image_paths,
        },
      )
      clearAwaitingStyle(awaitingStyle.messageId)
      return
    }
    clearAwaitingStyle(awaitingStyle.messageId)
    try {
      await runAssetGeneration(
        user,
        session,
        awaitingStyle.draft,
        style,
        awaitingStyle.remake_draft
          ? { draft: awaitingStyle.remake_draft, image_paths: awaitingStyle.remake_image_paths }
          : undefined,
      )
    } catch (err: any) {
      appendMessage(session.id, 'assistant', `资产生成失败：${err?.message || err}`)
    }
    return
  }

  // 续答：抖音复刻 — 等换演参考图 / 资产确认 / 剧本 / 模型分辨率
  const awaitingRemake = findAwaitingRemakeDraft(session.id)
  if (awaitingRemake) {
    // 确认资产前先刷新未完成出图，便于自动带上会话里的成品图
    if (awaitingRemake.awaiting_asset_confirm) {
      await refreshPendingJobs(user, session.id)
    }
    const sessionAssetPaths = awaitingRemake.awaiting_asset_confirm
      ? collectSessionAssetImagePaths(session.id, awaitingRemake.asset_job_ids)
      : []
    const imagePaths = collectRemakeImagePaths(message, [
      ...awaitingRemake.image_paths,
      ...sessionAssetPaths,
      ...refs,
    ])
    const note = stripRemakeCommandHints(message)

    if (awaitingRemake.awaiting_asset_confirm) {
      if (looksLikeRemakeAssetOnly(message) || /重出资产|重新出资产|资产重出/.test(message)) {
        clearAwaitingRemake(awaitingRemake.messageId)
        const analysis = await analyzeRemakePlot({
          title: awaitingRemake.draft.title,
          userNote: note || awaitingRemake.draft.plot_summary,
        })
        const remakeDraft: RemakeDraft = {
          ...awaitingRemake.draft,
          plot_summary: analysis.summary,
          characters: analysis.characters,
        }
        const script = [
          remakeDraft.title,
          remakeDraft.plot_summary,
          ...analysis.characters.map((c) => `${c.name}：${c.appearance || ''}`),
          note,
        ].filter(Boolean).join('\n')
        const assetDraft: AgentAssetDraft = { script, mode: 'batch' }
        // 复刻资产默认跟原片风格；用户可在同句指定其它风格覆盖
        const style = parseImageStyleFromText(message) || 'match_source'
        try {
          await runAssetGeneration(user, session, assetDraft, style, {
            draft: remakeDraft,
            image_paths: imagePaths,
          })
        } catch (err: any) {
          appendMessage(session.id, 'assistant', `资产生成失败：${err?.message || err}`)
        }
        return
      }

      const confirmed = looksLikeRemakeAssetConfirm(message)
      if (!confirmed) {
        if (looksLikeRemakeGenerateNow(message)) {
          appendMessage(session.id, 'assistant', `还没确认资产，不能出片。\n${remakeAssetConfirmAskText()}`, {
            awaiting_remake_asset_confirm: true,
            remake_draft: awaitingRemake.draft,
            remake_image_paths: imagePaths,
            remake_asset_job_ids: awaitingRemake.asset_job_ids || [],
            remake_user_note: awaitingRemake.user_note || note,
          })
          clearAwaitingRemake(awaitingRemake.messageId)
          return
        }
        // 用户可能只是贴了替换图：收下并继续等确认
        if (imagePaths.length > (awaitingRemake.image_paths.length || 0)) {
          appendMessage(
            session.id,
            'assistant',
            `已收到参考图（共 ${imagePaths.length} 张）。满意请回复「确认资产」；要重出可以说「重出资产」。`,
            {
              awaiting_remake_asset_confirm: true,
              remake_draft: awaitingRemake.draft,
              remake_image_paths: imagePaths,
              remake_asset_job_ids: awaitingRemake.asset_job_ids || [],
              remake_user_note: awaitingRemake.user_note || note,
            },
          )
          clearAwaitingRemake(awaitingRemake.messageId)
          return
        }
        appendMessage(session.id, 'assistant', remakeAssetConfirmAskText(), {
          awaiting_remake_asset_confirm: true,
          remake_draft: awaitingRemake.draft,
          remake_image_paths: imagePaths,
          remake_asset_job_ids: awaitingRemake.asset_job_ids || [],
          remake_user_note: awaitingRemake.user_note || note,
        })
        clearAwaitingRemake(awaitingRemake.messageId)
        return
      }

      if (!imagePaths.length) {
        appendMessage(
          session.id,
          'assistant',
          '还没拿到可用的人物/场景图。请等出图完成后再「确认资产」，或上传参考图后再确认。',
          {
            awaiting_remake_asset_confirm: true,
            remake_draft: awaitingRemake.draft,
            remake_image_paths: [],
            remake_asset_job_ids: awaitingRemake.asset_job_ids || [],
            remake_user_note: awaitingRemake.user_note || note,
          },
        )
        clearAwaitingRemake(awaitingRemake.messageId)
        return
      }

      clearAwaitingRemake(awaitingRemake.messageId)
      const draft: RemakeDraft = { ...awaitingRemake.draft }
      const userNote = awaitingRemake.user_note || note || ''
      appendMessage(
        session.id,
        'assistant',
        `资产已确认（${imagePaths.length} 张）。请说明替换关系（如「图1换男主，图2/3是场景」），再说「开始复刻」。`,
        {
          awaiting_remake_refs: true,
          remake_draft: draft,
          remake_image_paths: imagePaths,
          remake_user_note: userNote,
        },
      )
      return
    }

    if (awaitingRemake.awaiting_options) {
      const parsed = parseRemakeModelResolutionFromText(
        message,
        undefined,
        awaitingRemake.draft.pipeline,
      )
      if (!parsed?.confirmed) {
        appendMessage(session.id, 'assistant', `还没确认模型/分辨率。${remakeOptionsAskText(awaitingRemake.draft)}`, {
          awaiting_remake_options: true,
          remake_draft: awaitingRemake.draft,
          remake_image_paths: imagePaths,
          remake_user_note: awaitingRemake.user_note || note,
        })
        clearAwaitingRemake(awaitingRemake.messageId)
        return
      }
      clearAwaitingRemake(awaitingRemake.messageId)
      const draft: RemakeDraft = {
        ...awaitingRemake.draft,
        model: parsed.model,
        resolution: parsed.resolution,
        options_confirmed: true,
      }
      try {
        await submitRemakeJob(
          user,
          session,
          draft,
          imagePaths,
          awaitingRemake.user_note || note || draft.script_prompt || '',
        )
      } catch (err: any) {
        appendMessage(session.id, 'assistant', `复刻失败：${err?.message || err}`)
      }
      return
    }

    if (awaitingRemake.awaiting_script) {
      clearAwaitingRemake(awaitingRemake.messageId)
      let draft: RemakeDraft = { ...awaitingRemake.draft }
      if (looksLikeRemakeScriptConfirm(message)) {
        draft.script_confirmed = true
        draft.script_prompt = draft.script_prompt || draftRemakeScriptPrompt({
          draft,
          userNote: awaitingRemake.user_note,
        })
      } else {
        // 用户发来修改：整段替换或追加说明后重拟
        const edit = stripRemakeCommandHints(message) || message.trim()
        draft.script_prompt = edit.length > 40
          ? edit
          : draftRemakeScriptPrompt({
            draft,
            userNote: [awaitingRemake.user_note, edit].filter(Boolean).join('\n'),
          })
        draft.script_confirmed = true
      }
      appendMessage(session.id, 'assistant', remakeOptionsAskText(draft), {
        awaiting_remake_options: true,
        remake_draft: draft,
        remake_image_paths: imagePaths,
        remake_user_note: awaitingRemake.user_note || note || draft.script_prompt,
      })
      return
    }

    if (looksLikeRemakeAssetOnly(message)) {
      clearAwaitingRemake(awaitingRemake.messageId)
      const analysis = await analyzeRemakePlot({
        title: awaitingRemake.draft.title,
        userNote: note || awaitingRemake.draft.plot_summary,
      })
      const remakeDraft: RemakeDraft = {
        ...awaitingRemake.draft,
        plot_summary: analysis.summary,
        characters: analysis.characters,
      }
      const script = [
        remakeDraft.title,
        remakeDraft.plot_summary,
        ...analysis.characters.map((c) => `${c.name}：${c.appearance || ''}`),
        note,
      ].filter(Boolean).join('\n')
      const assetDraft: AgentAssetDraft = { script, mode: 'batch' }
      // 复刻资产默认跟原片风格；用户可在同句指定其它风格覆盖
      const style = parseImageStyleFromText(message) || 'match_source'
      try {
        await runAssetGeneration(user, session, assetDraft, style, {
          draft: remakeDraft,
          image_paths: imagePaths,
        })
      } catch (err: any) {
        appendMessage(session.id, 'assistant', `资产生成失败：${err?.message || err}`)
      }
      return
    }

    const readyToGenerate = imagePaths.length > 0 && (
      looksLikeRemakeGenerateNow(message) || note.length >= 2
    )
    if (readyToGenerate) {
      clearAwaitingRemake(awaitingRemake.messageId)
      const draft: RemakeDraft = { ...awaitingRemake.draft }
      // mid_ref：先确认剧本，再确认模型（默认 Flash）
      if (draft.pipeline === 'mid_ref' && !draft.script_confirmed) {
        draft.script_prompt = draftRemakeScriptPrompt({ draft, userNote: note })
        appendMessage(session.id, 'assistant', remakeScriptAskText(draft, note), {
          awaiting_remake_script: true,
          remake_draft: draft,
          remake_image_paths: imagePaths,
          remake_user_note: note,
        })
        return
      }
      if (!draft.options_confirmed) {
        appendMessage(session.id, 'assistant', remakeOptionsAskText(draft), {
          awaiting_remake_options: true,
          remake_draft: draft,
          remake_image_paths: imagePaths,
          remake_user_note: note || draft.script_prompt,
        })
        return
      }
      try {
        await submitRemakeJob(user, session, draft, imagePaths, note || draft.script_prompt || '')
      } catch (err: any) {
        appendMessage(session.id, 'assistant', `复刻失败：${err?.message || err}`)
      }
      return
    }

    clearAwaitingRemake(awaitingRemake.messageId)
    if (imagePaths.length) {
      appendMessage(
        session.id,
        'assistant',
        `已收到 ${imagePaths.length} 张参考图。请补充替换说明（如「图1换女主」），再说「开始复刻」；也可说「先出资产图」。`,
        {
          awaiting_remake_refs: true,
          remake_draft: awaitingRemake.draft,
          remake_image_paths: imagePaths,
        },
      )
      return
    }
    appendMessage(session.id, 'assistant', remakeAskRefsText(awaitingRemake.draft), {
      awaiting_remake_refs: true,
      remake_draft: awaitingRemake.draft,
      remake_image_paths: [],
    })
    return
  }

  // 新请求：抖音/分享链接复刻
  const shareUrl = extractShareVideoUrl(message)
  if (shareUrl || looksLikeRemakeRequest(message)) {
    if (!shareUrl) {
      appendMessage(session.id, 'assistant', '请粘贴抖音分享链接（或口令里的 https://v.douyin.com/...），我来下载原片并帮你换演出片。')
      return
    }
    appendMessage(session.id, 'assistant', '收到链接，正在下载并准备原片…')
    try {
      const draft = await prepareRemakeFromShareUrl(shareUrl)
      const analysis = await analyzeRemakePlot({
        title: draft.title,
        userNote: stripRemakeCommandHints(message),
      })
      // 保留 ASR 逐镜锁定；人物/摘要可与 LLM 推断合并
      draft.plot_summary = [draft.plot_summary, analysis.summary].filter(Boolean).join('；') || analysis.summary
      draft.characters = analysis.characters
      appendMessage(session.id, 'assistant', remakeAskRefsText(draft), {
        awaiting_remake_refs: true,
        remake_draft: draft,
        remake_image_paths: [],
      })
    } catch (err: any) {
      appendMessage(session.id, 'assistant', `原片准备失败：${err?.message || err}`)
    }
    return
  }

  // 新请求：剧本批量资产 / 人物四视图 → 先问风格
  if (looksLikeAssetBatchRequest(message) || looksLikeCharacterAssetRequest(message)) {
    const style = parseImageStyleFromText(message)
    const draft: AgentAssetDraft = {
      script: message,
      mode: looksLikeAssetBatchRequest(message) ? 'batch' : 'single',
    }
    if (!style) {
      appendMessage(session.id, 'assistant', imageStyleAskText(), {
        awaiting_style: true,
        asset_draft: draft,
      })
      return
    }
    try {
      await runAssetGeneration(user, session, draft, style)
    } catch (err: any) {
      appendMessage(session.id, 'assistant', `资产生成失败：${err?.message || err}`)
    }
    return
  }

  const awaiting = findAwaitingAspectDraft(session.id)

  // 续答：补画幅后再提交（模型/分辨率已硬锁 Flash·480p）
  if (awaiting) {
    const model = lockedMcpVideoModel(message)
    const resolution = lockedMcpVideoResolution(message)
    const aspect = parseAspectRatioFromText(message)
    const cleaned = stripVideoOptionHints(message)
    const looksLikeNewPrompt = cleaned.length >= 12 && detectIntent(message) === 'video' && !aspect

    if (looksLikeNewPrompt) {
      clearAwaitingAspect(awaiting.messageId)
      // fall through as new request
    } else {
      if (!aspect) {
        appendMessage(
          session.id,
          'assistant',
          `还没识别到画幅。${aspectRatioAskText({
            ...awaiting.draft,
            model,
            resolution,
          })}`,
          {
            awaiting_aspect: true,
            draft: {
              ...awaiting.draft,
              model,
              resolution,
              refs: refs.length ? [...awaiting.draft.refs, ...refs] : awaiting.draft.refs,
            },
          },
        )
        clearAwaitingAspect(awaiting.messageId)
        return
      }
      clearAwaitingAspect(awaiting.messageId)
      try {
        await submitVideoJob(user, session, {
          prompt: awaiting.draft.prompt,
          refs: refs.length ? [...awaiting.draft.refs, ...refs] : awaiting.draft.refs,
          model,
          resolution,
        }, aspect)
      } catch (err: any) {
        appendMessage(session.id, 'assistant', `生成失败：${err?.message || err}`)
      }
      return
    }
  }

  const intent = detectIntent(message)

  try {
    if (intent === 'image') {
      appendMessage(session.id, 'assistant', '收到，正在生成中…', {
        pending: true,
        status: 'processing',
        job_type: 'image',
      })
      const res = await internalFetch(user, 'POST', '/images', {
        prompt: message,
        drama_id: session.dramaId,
        model: AGENT_DEFAULT_IMAGE_MODEL,
        resolution: AGENT_DEFAULT_IMAGE_RESOLUTION,
        ...(refs.length ? { reference_images: refs } : {}),
      })
      if (!res.ok) {
        appendMessage(session.id, 'assistant', `生成失败：${res.message || '未知错误'}`)
        return
      }
      const id = Array.isArray(res.data) ? res.data[0]?.id : res.data?.id
      appendMessage(session.id, 'assistant', `图片任务已提交（#${id}），请稍后查询进展。`, {
        job_id: Number(id),
        job_type: 'image',
        status: 'processing',
        pending: true,
      })
      return
    }

    const model = lockedMcpVideoModel(message)
    const resolution = lockedMcpVideoResolution(message)
    const aspect = parseAspectRatioFromText(message)
    const prompt = stripVideoOptionHints(message) || message
    const draft: VideoDraft = { prompt, refs, model, resolution }

    if (!aspect) {
      appendMessage(session.id, 'assistant', aspectRatioAskText(draft), {
        awaiting_aspect: true,
        draft,
      })
      return
    }

    await submitVideoJob(user, session, draft, aspect)
  } catch (err: any) {
    appendMessage(session.id, 'assistant', `生成失败：${err?.message || err}`)
  }
}

async function refreshPendingJobs(user: AuthUser, sessionId: string) {
  const rows = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()

  for (const row of rows) {
    const meta = parseMeta(row.meta)
    if (!meta?.pending || !meta.job_id || !meta.job_type) continue
    const path = meta.job_type === 'image' ? `/images/${meta.job_id}` : `/videos/${meta.job_id}`
    const res = await internalFetch(user, 'GET', path)
    if (!res.ok || !res.data) continue
    const status = String(res.data.status || '')
    const done = /completed|success|done|succeeded/i.test(status)
    const failed = /fail|error|cancel/i.test(status)
    if (!done && !failed) continue

    // 标记旧消息不再 pending
    db.update(schema.agentSessionMessages)
      .set({ meta: JSON.stringify({ ...meta, pending: false, status }) })
      .where(eq(schema.agentSessionMessages.id, row.id))
      .run()

    if (failed) {
      const reason = sanitizeUserFacingProviderError(
        res.data.error_msg || status,
        { medium: meta.job_type === 'image' ? 'image' : 'video' },
      )
      appendMessage(sessionId, 'assistant', `任务 #${meta.job_id} 失败：${reason || status}`)
      continue
    }

    let media: string | null = null
    if (meta.job_type === 'image') {
      media = publicMediaUrl(res.data.oss_url || res.data.image_url || res.data.local_path || res.data.url)
    } else {
      media = publicMediaUrl(res.data.local_path || res.data.video_url || res.data.minio_url || res.data.oss_url)
    }
    const content = media
      ? `生成完成：${media}`
      : `任务 #${meta.job_id} 已完成，请打开工作室查看。`
    appendMessage(sessionId, 'assistant', content, {
      job_id: meta.job_id,
      job_type: meta.job_type,
      status: 'completed',
      media_urls: media ? [media] : [],
      pending: false,
      ...(meta.asset_label ? { asset_label: meta.asset_label } : {}),
    })
  }
}

export async function querySession(
  user: AuthUser,
  sessionId: string,
  afterSeq = 0,
) {
  const [session] = db.select().from(schema.agentSessions)
    .where(eq(schema.agentSessions.id, sessionId)).all()
  if (!session || session.userId !== user.id) throw new Error('会话不存在')

  await refreshPendingJobs(user, sessionId)

  let q = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  if (afterSeq > 0) q = q.filter(m => m.seq > afterSeq)

  return {
    messages: q.map(m => ({
      id: m.id,
      seq: m.seq,
      role: m.role,
      content: m.content,
      meta: parseMeta(m.meta),
      created_at: m.createdAt,
    })),
    projectUuid: session.projectUuid,
    projectUrl: projectUrlForDrama(session.dramaId),
    drama_id: session.dramaId,
  }
}

export function listSessionResultUrls(user: AuthUser, sessionId: string) {
  const [session] = db.select().from(schema.agentSessions)
    .where(eq(schema.agentSessions.id, sessionId)).all()
  if (!session || session.userId !== user.id) throw new Error('会话不存在')
  const rows = db.select().from(schema.agentSessionMessages)
    .where(eq(schema.agentSessionMessages.sessionId, sessionId))
    .orderBy(asc(schema.agentSessionMessages.seq))
    .all()
  const urls: string[] = []
  for (const m of rows) {
    if (m.role !== 'assistant') continue
    const meta = parseMeta(m.meta)
    if (meta?.media_urls?.length) urls.push(...meta.media_urls)
    else urls.push(...extractUrls(m.content).filter(u => /\.(mp4|mov|webm|png|jpe?g|webp)(\?|$)/i.test(u) || /\/static\//.test(u)))
  }
  return {
    urls: [...new Set(urls)],
    projectUrl: projectUrlForDrama(session.dramaId),
    projectUuid: session.projectUuid,
  }
}
