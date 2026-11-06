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
import { getStudioUnifiedUpstreamChannel } from './studio-unified-upstream.js'
import { JIMENG_DEFAULT_VIDEO_MODEL } from '../constants/jimeng-web.js'
import { SPARK_HUB_DEFAULT_VIDEO_MODEL, SPARK_HUB_DEFAULT_RESOLUTION } from '../constants/spark-hub.js'
import { OFFICIAL_CHANNEL2_DEFAULT_MODEL, OFFICIAL_CHANNEL2_LOCKED_RESOLUTION } from '../constants/seedance.js'
import { getInternalApiBase } from './partners.js'
import { signUserToken } from '../middleware/auth.js'

type MsgMeta = {
  job_id?: number
  job_type?: 'video' | 'image'
  status?: string
  media_urls?: string[]
  pending?: boolean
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

function buildVideoBody(prompt: string, dramaId: number, refs: string[]) {
  const studio = getStudioUnifiedUpstreamChannel()
  const body: Record<string, unknown> = {
    prompt,
    drama_id: dramaId,
    aspect_ratio: '9:16',
  }
  if (refs.length) {
    body.reference_image_urls = refs
    body.first_frame_url = refs[0]
  }
  if (studio.mode === 'spark_hub') {
    body.spark_hub = true
    body.model = SPARK_HUB_DEFAULT_VIDEO_MODEL
    body.resolution = SPARK_HUB_DEFAULT_RESOLUTION
  } else if (studio.mode === 'official') {
    body.official = true
    body.model = OFFICIAL_CHANNEL2_DEFAULT_MODEL
    body.resolution = OFFICIAL_CHANNEL2_LOCKED_RESOLUTION
  } else {
    body.jimeng = true
    body.provider = 'jimeng_web'
    body.model = JIMENG_DEFAULT_VIDEO_MODEL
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

async function processUserMessage(
  user: AuthUser,
  session: typeof schema.agentSessions.$inferSelect,
  message: string,
) {
  const refs = extractUrls(message).filter(u => /\.(png|jpe?g|webp|gif|mp4|mov|webm)(\?|$)/i.test(u) || /\/static\//.test(u) || /oss|cdn|upload/i.test(u))
  const intent = detectIntent(message)
  appendMessage(session.id, 'assistant', '收到，正在生成中…', { pending: true, status: 'processing', job_type: intent })

  try {
    if (intent === 'image') {
      const res = await internalFetch(user, 'POST', '/images', {
        prompt: message,
        drama_id: session.dramaId,
        resolution: '1k',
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

    const body = buildVideoBody(message, session.dramaId, refs)
    const res = await internalFetch(user, 'POST', '/videos', body)
    if (!res.ok) {
      appendMessage(session.id, 'assistant', `生成失败：${res.message || '未知错误'}`)
      return
    }
    const id = res.data?.id
    appendMessage(session.id, 'assistant', `视频任务已提交（#${id}），请稍后查询进展。`, {
      job_id: Number(id),
      job_type: 'video',
      status: 'processing',
      pending: true,
    })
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
      appendMessage(sessionId, 'assistant', `任务 #${meta.job_id} 失败：${res.data.error_msg || status}`)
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
