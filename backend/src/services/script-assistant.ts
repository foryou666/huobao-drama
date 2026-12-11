/**
 * 剧本助手：APIMart DeepSeek 多轮 Chat Completions
 */
import {
  APIMART_CHAT_USER_INPUT_MAX,
} from '../constants/apimart-chat.js'
import { getCourseDay } from '../data/comic-course-curriculum.js'
import { randomUUID } from 'crypto'
import {
  appendThreadMessage,
  clearThreadMessages,
  createThread,
  deleteThreadForUser,
  getOrCreateThread,
  getThreadByIdForUser,
  listThreadMessages,
  listThreadsForUserByAgent,
} from './assistant-store.js'
import {
  apimartChatDefaultModel,
  buildApimartChatMessages,
  generateApimartChatText,
  isApimartChatReady,
  type ApimartChatContentPart,
} from './apimart-chat.js'
import { and, asc, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import type { AuthUser } from '../middleware/auth.js'
import {
  courseCampStartDate,
  getEnrollment,
  resolveStudentStudyDay,
} from './comic-course.js'
import { getUserTokenUsageSummary } from './llm-token-usage.js'
import { userCanAccessDrama } from './drama-shares.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import { listCharacterImages } from '../utils/character-image-variants.js'
import { listSceneImages } from '../utils/scene-image-variants.js'
import {
  formatAttachmentsForPrompt,
  SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS,
  SCRIPT_ASSISTANT_MAX_FILE_BYTES,
  SCRIPT_ASSISTANT_MAX_FILES,
  scriptAssistantImageToDataUrl,
  type ScriptAssistantAttachment,
} from './script-assistant-files.js'

import {
  ensureGenerationOfferCta,
  extractImagePromptFromAssistantReply,
  extractVideoPromptFromAssistantReply,
  looksLikeConfirmGenerateImage,
  looksLikeConfirmGenerateVideo,
  SCRIPT_ASSISTANT_SHOT_GRAMMAR,
} from '../constants/script-assistant-shot-grammar.js'
import {
  classifyScriptAssistantIntent,
  composeReplyWithMedia,
  looksLikeGenerateRequest,
  looksLikePromptOnlyRequest,
  parseMediaAttachments,
  refreshScriptAssistantMessageMedia,
  runScriptAssistantImageGeneration,
  runScriptAssistantMusicGeneration,
  runScriptAssistantVideoGeneration,
  serializeMediaAttachments,
  type ScriptAssistantIntent,
  type ScriptAssistantMediaItem,
} from './script-assistant-media.js'
import {
  getScriptAssistantVideoGeneratePrefs,
  normalizeScriptAssistantVideoOverrides,
} from './script-assistant-video-prefs.js'

/** 关联项目：只带文字资产清单，不挂参考图；历史缩短以控 token */
const PROJECT_TEXT_PROP_MAX = 40
const PROJECT_TEXT_STORYBOARD_MAX = 24
const PROJECT_TEXT_VIDEO_MAX = 12
/** 普通对话带回历史条数（控成本，避免整表反复回传） */
const SCRIPT_ASSISTANT_HISTORY_MSG_LIMIT = 8
/** 关联项目时更短：项目上下文已含设定/剧本 */
const SCRIPT_ASSISTANT_HISTORY_MSG_LIMIT_WITH_PROJECT = 6
const SCRIPT_ASSISTANT_HISTORY_TURNS = 8
const SCRIPT_ASSISTANT_HISTORY_TURNS_WITH_PROJECT = 6
/** 无台词的助手闲聊可短截；含台词/分镜的长回复必须多留，否则改站位/加语气时模型会丢台词 */
const SCRIPT_ASSISTANT_HISTORY_ASSIST_CLIP = 1600
const SCRIPT_ASSISTANT_HISTORY_ASSIST_CLIP_WITH_DIALOGUE = 9000

export const SCRIPT_ASSISTANT_EPISODE_ID = 0
export const SCRIPT_ASSISTANT_STEP_KEY = 'script-assistant'
export const SCRIPT_ASSISTANT_AGENT_TYPE = 'script_assistant'

const SYSTEM_RULES = [
  '你是「影光工场」站内的剧本助手，帮助用户做短剧/漫剧的拆戏、改词、分镜思路与提示词润色。',
  '回答简洁、可执行；优先给可直接粘贴使用的台词/镜头/提示词，少空话。',
  '默认竖屏 9:16、单镜约 15 秒；若用户或课表/项目写明横屏/时长，以用户与项目为准。',
  '不要提及竞品工具名称；专注帮用户把作业做完。',
  '若有附件文本，优先基于附件内容回答。',
  '若有「关联项目」上下文，人物外形/场景/道具/分镜/音色/成片清单以项目资料为准（仅文字清单，不含参考图文件）。',
  '分镜与提示词尽量可直接用于该项目出片；提及资产时只用角色名/场景名/道具名的文字描述，禁止输出 @图片 / @音频 挂载句。',
  '若有图片附件，先看图再回答：描述画面、人物造型、服装、构图与氛围，并给出可用于短剧/漫剧的建议。',
  '不确定时先给 1–2 个可选方案，再问一句关键澄清问题。',
  '用户明确要求生成图片/视频/背景音乐时，系统会直接调用生成能力并在对话中展示结果；你只需配合说明结果，禁止在回复中提及积分、扣费、价格或余额。',
  '硬约束：面向用户的任何回复中，禁止提及提示词写法的来源、内部方法论、训练思路、参考作者或任何真人姓名作为「写法出处」；只交付可用结果。',
  '硬约束：面向用户禁止写「本站」「外站」「站内」「平台上」等字样；分镜邀「要不要直接生成视频？」，场景图/角色图邀「要不要直接生成图片？」。',
  '硬约束：改分镜 / 加语气 / 出完整提示词时，必须保留用户已给出的全部台词原文；禁止删句、缩句、同义改写，禁止用「此处填原句」等占位符代替。若当前上下文看不到完整原台词，先请用户把含台词的上一版贴回，禁止自行编造。',
  '',
  SCRIPT_ASSISTANT_SHOT_GRAMMAR,
].join('\n')

function clip(text: string, max: number) {
  const s = String(text || '').trim()
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}

/** 历史里的助手长回复：优先保住台词行，避免只留风格/站位前言导致后续轮次丢词 */
function clipHistoryAssistantContent(text: string): string {
  const s = String(text || '').trim()
  if (!s) return s
  const hasDialogue = /台词|「[^」]{4,}」|<<\s*\[Chinese\]/i.test(s)
  const max = hasDialogue
    ? SCRIPT_ASSISTANT_HISTORY_ASSIST_CLIP_WITH_DIALOGUE
    : SCRIPT_ASSISTANT_HISTORY_ASSIST_CLIP
  if (s.length <= max) return s

  const dialLines = s
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => /台词|「[^」]{2,}」|接上[「"“]|<<\s*\[Chinese\]/i.test(line))
  const dialBlock = dialLines.length
    ? `\n\n【台词锁定·历史截断保底，逐字不得改】\n${[...new Set(dialLines)].join('\n')}`
    : ''
  const budget = Math.max(400, max - dialBlock.length - 8)
  return `${s.slice(0, budget)}…${dialBlock}`
}

export function buildCourseContextBlock(userId: number, courseDay?: number | null): string | null {
  const progress = resolveStudentStudyDay(userId)
  if (!progress) return null

  // 默认用学员进度日；若显式传入天数，仅允许在其已解锁范围内（1…maxContentDay）
  let dayNum = progress.studyDay
  const requested = Number(courseDay)
  if (Number.isFinite(requested) && requested > 0) {
    const want = Math.floor(requested)
    if (want >= 1 && want <= progress.maxContentDay) dayNum = want
  }

  const day = getCourseDay(dayNum)
  if (!day) return null

  const lines: string[] = [
    `【课表上下文】第 ${day.day} 天 · ${day.title}`,
  ]
  if (progress.calendarDay !== day.day) {
    lines.push(`说明：全营日历已到第 ${progress.calendarDay} 天；本学员按进度分析第 ${day.day} 天。`)
  }
  if (day.theme) lines.push(`主题：${day.theme}`)
  if (day.summary) lines.push(`概要：${clip(day.summary, 800)}`)
  if (day.dayRequirement) lines.push(`当日要求：${clip(day.dayRequirement, 1200)}`)
  if (day.focus?.length) lines.push(`焦点：${day.focus.slice(0, 8).join('、')}`)

  const taskBriefs = (day.tasks || [])
    .filter((t) => t && t.title)
    .slice(0, 10)
    .map((t, i) => {
      const bits = [`${i + 1}. ${t.title}`]
      if (t.brief) bits.push(clip(t.brief, 200))
      return bits.join(' — ')
    })
  if (taskBriefs.length) {
    lines.push('任务摘要：')
    lines.push(...taskBriefs)
  }
  return lines.join('\n')
}

function isLocalStaticPath(raw: string) {
  const s = String(raw || '').trim()
  if (!s || /^https?:\/\//i.test(s) || s.startsWith('data:')) return false
  return true
}

function normalizeAssetPath(raw: string | null | undefined) {
  return String(raw || '').trim().replace(/^\/+/, '')
}

/** 关联本站项目：注入剧名/人物/场景/道具/分镜/音色/成片（仅文字，不挂图） */
export function buildDramaProjectContextBlock(opts: {
  user: AuthUser
  dramaId: number
  episodeId?: number | null
}): {
  text: string
  drama_id: number
  drama_title: string
  episode_id: number | null
  episode_title: string | null
} | null {
  const dramaId = Math.floor(Number(opts.dramaId))
  if (!Number.isFinite(dramaId) || dramaId <= 0) return null
  const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, dramaId)).all()
  if (!drama || drama.deletedAt) throw new Error('关联项目不存在或已删除')
  if (!userCanAccessDrama(drama, opts.user)) throw new Error('无权关联该项目')

  const lines: string[] = [
    `【关联项目】《${drama.title}》`,
  ]
  if (drama.genre) lines.push(`题材：${clip(drama.genre, 80)}`)
  if (drama.style) lines.push(`画风：${clip(drama.style, 80)}`)
  if (drama.description) lines.push(`简介：${clip(drama.description, 600)}`)

  const chars = db.select().from(schema.characters)
    .where(and(eq(schema.characters.dramaId, dramaId), isNull(schema.characters.deletedAt)))
    .orderBy(asc(schema.characters.id))
    .all()
    .slice(0, 16)
  if (chars.length) {
    lines.push('人物：')
    for (const ch of chars) {
      const bits = [`#${ch.id} ${ch.name}`]
      if (ch.role) bits.push(`（${clip(ch.role, 40)}）`)
      const look = clip(String(ch.appearance || ch.description || '').trim(), 180)
      if (look) bits.push(`：${look}`)
      const imgs = listCharacterImages(ch)
      const primary = imgs[0]?.url || normalizeAssetPath(ch.localPath || ch.imageUrl)
      if (primary) bits.push(isLocalStaticPath(primary) ? '［有参考图］' : '［参考图URL］')
      const voice = String(ch.voiceSampleUrl || '').trim()
      if (voice) bits.push(`｜音色：${clip(voice, 120)}`)
      else if (ch.voiceStyle) bits.push(`｜声线：${clip(ch.voiceStyle, 60)}`)
      lines.push(`- ${bits.join('')}`)
    }
  }

  const scenes = db.select().from(schema.scenes)
    .where(and(eq(schema.scenes.dramaId, dramaId), isNull(schema.scenes.deletedAt)))
    .orderBy(asc(schema.scenes.id))
    .all()
    .slice(0, 16)
  if (scenes.length) {
    lines.push('场景：')
    for (const sc of scenes) {
      const loc = [sc.location, sc.time].filter(Boolean).join(' · ')
      const prompt = clip(String(sc.prompt || '').trim(), 160)
      const primary = listSceneImages(sc)[0]?.url || normalizeAssetPath(sc.localPath || sc.imageUrl)
      const tag = primary ? (isLocalStaticPath(primary) ? '［有参考图］' : '［参考图URL］') : ''
      lines.push(`- #${sc.id} ${loc}${prompt ? `：${prompt}` : ''}${tag}`)
    }
  }

  const props = db.select().from(schema.props)
    .where(and(eq(schema.props.dramaId, dramaId), isNull(schema.props.deletedAt)))
    .orderBy(asc(schema.props.id))
    .all()
  if (props.length) {
    lines.push(`道具（共${props.length}）：`)
    for (const prop of props.slice(0, PROJECT_TEXT_PROP_MAX)) {
      const bits = [`#${prop.id} ${prop.name}`]
      if (prop.type) bits.push(`（${clip(prop.type, 40)}）`)
      const desc = clip(String(prop.description || prop.prompt || '').trim(), 140)
      if (desc) bits.push(`：${desc}`)
      const img = normalizeAssetPath(prop.localPath || prop.imageUrl)
      if (img) bits.push(isLocalStaticPath(img) ? '［有参考图］' : '［参考图URL］')
      lines.push(`- ${bits.join('')}`)
    }
    if (props.length > PROJECT_TEXT_PROP_MAX) {
      lines.push(`- …其余 ${props.length - PROJECT_TEXT_PROP_MAX} 个道具已省略名称列表`)
    }
  }

  let episodeId: number | null = null
  let episodeTitle: string | null = null
  const wantEp = Number(opts.episodeId)
  if (Number.isFinite(wantEp) && wantEp > 0) {
    const [ep] = db.select().from(schema.episodes).where(eq(schema.episodes.id, Math.floor(wantEp))).all()
    if (!ep || ep.deletedAt || ep.dramaId !== dramaId) {
      throw new Error('关联分集不存在或不属于该项目')
    }
    episodeId = ep.id
    episodeTitle = `第${ep.episodeNumber}集 ${ep.title}`.trim()
    lines.push(`当前分集：${episodeTitle}`)
    const script = String(ep.scriptContent || ep.content || '').trim()
    if (script) lines.push(`分集剧本：\n${clip(script, 4500)}`)
    else if (ep.description) lines.push(`分集说明：${clip(ep.description, 800)}`)

    const boards = db.select().from(schema.storyboards)
      .where(and(eq(schema.storyboards.episodeId, episodeId), isNull(schema.storyboards.deletedAt)))
      .orderBy(asc(schema.storyboards.storyboardNumber), asc(schema.storyboards.id))
      .all()
    if (boards.length) {
      lines.push(`分镜表（本集共${boards.length}）：`)
      for (const sb of boards.slice(0, PROJECT_TEXT_STORYBOARD_MAX)) {
        const title = sb.title || `分镜${sb.storyboardNumber}`
        const bits = [
          `#${sb.id} ${title}`,
          sb.shotType ? `景别:${clip(sb.shotType, 24)}` : '',
          sb.angle ? `角度:${clip(sb.angle, 24)}` : '',
          sb.movement ? `运镜:${clip(sb.movement, 24)}` : '',
        ].filter(Boolean)
        const action = clip(String(sb.action || sb.description || sb.dialogue || '').trim(), 120)
        if (action) bits.push(action)
        if (sb.videoUrl || sb.composedVideoUrl) bits.push('［已有成片］')
        if (sb.ttsAudioUrl) bits.push('［有配音］')
        const frame = normalizeAssetPath(sb.firstFrameImage || sb.composedImage || sb.blockingImage)
        if (frame) bits.push('［有分镜图］')
        lines.push(`- ${bits.join('｜')}`)
      }
      if (boards.length > PROJECT_TEXT_STORYBOARD_MAX) {
        lines.push(`- …其余 ${boards.length - PROJECT_TEXT_STORYBOARD_MAX} 条分镜已省略`)
      }
    }

    const boardIds = new Set(boards.map((b) => b.id))
    const videos = db.select().from(schema.videoGenerations)
      .where(and(
        eq(schema.videoGenerations.dramaId, dramaId),
        isNull(schema.videoGenerations.deletedAt),
      ))
      .orderBy(desc(schema.videoGenerations.id))
      .all()
      .filter((v) => {
        if (String(v.status || '') !== 'completed') return false
        if (!v.localPath && !v.videoUrl && !v.minioUrl) return false
        if (v.storyboardId) return boardIds.has(v.storyboardId)
        return true
      })
      .slice(0, PROJECT_TEXT_VIDEO_MAX)
    if (videos.length) {
      lines.push(`成片/视频资产（本集相关 ${videos.length}）：`)
      for (const v of videos) {
        const path = normalizeAssetPath(v.localPath || v.videoUrl || v.minioUrl)
        lines.push(`- 视频#${v.id}${v.storyboardId ? ` 分镜#${v.storyboardId}` : ''} ${v.duration ? `${v.duration}s` : ''} ${path ? clip(path, 100) : ''}`.trim())
      }
    }

    const merges = db.select().from(schema.videoMerges)
      .where(and(
        eq(schema.videoMerges.episodeId, episodeId),
        isNull(schema.videoMerges.deletedAt),
      ))
      .orderBy(asc(schema.videoMerges.id))
      .all()
      .filter((m) => String(m.status || '') === 'completed' && m.mergedUrl)
      .slice(-6)
    if (merges.length) {
      lines.push('拼接成片：')
      for (const m of merges) {
        lines.push(`- 拼接#${m.id} ${clip(String(m.title || ''), 40)} ${clip(String(m.mergedUrl || ''), 100)}`)
      }
    }
  } else {
    // 未选集：仍给项目级近期成片概览，便于续作
    const videos = db.select().from(schema.videoGenerations)
      .where(and(
        eq(schema.videoGenerations.dramaId, dramaId),
        isNull(schema.videoGenerations.deletedAt),
      ))
      .orderBy(desc(schema.videoGenerations.id))
      .all()
      .filter((v) => String(v.status || '') === 'completed' && (v.localPath || v.videoUrl || v.minioUrl))
      .slice(0, PROJECT_TEXT_VIDEO_MAX)
    if (videos.length) {
      lines.push(`项目近期成片（${videos.length}）：`)
      for (const v of videos) {
        const path = normalizeAssetPath(v.localPath || v.videoUrl || v.minioUrl)
        lines.push(`- 视频#${v.id}${v.storyboardId ? ` 分镜#${v.storyboardId}` : ''} ${path ? clip(path, 100) : ''}`.trim())
      }
    }
  }

  lines.push('说明：参考图/音色/成片仅作文字标注与路径清单，不附带图片或音视频文件；出片时请在生成页挂对应资产。')

  return {
    text: lines.join('\n'),
    drama_id: dramaId,
    drama_title: drama.title,
    episode_id: episodeId,
    episode_title: episodeTitle,
  }
}


function titleFromMessages(messages: ReturnType<typeof listThreadMessages>) {
  const firstUser = messages.find((m) => m.role === 'user')
  const raw = String(firstUser?.content || '').replace(/\s+/g, ' ').trim()
  if (!raw) return '新对话'
  return raw.length > 28 ? `${raw.slice(0, 28)}…` : raw
}

function resolveOwnedThread(userId: number, threadId?: number | null) {
  if (threadId != null && Number(threadId) > 0) {
    const thread = getThreadByIdForUser(userId, Number(threadId))
    if (!thread) throw new Error('会话不存在或无权访问')
    if (thread.agentType !== SCRIPT_ASSISTANT_AGENT_TYPE) throw new Error('会话类型不匹配')
    return thread
  }
  return getOrCreateThread(
    userId,
    SCRIPT_ASSISTANT_EPISODE_ID,
    SCRIPT_ASSISTANT_STEP_KEY,
    SCRIPT_ASSISTANT_AGENT_TYPE,
  )
}

export function listScriptAssistantThreads(userId: number) {
  const threads = listThreadsForUserByAgent(userId, SCRIPT_ASSISTANT_AGENT_TYPE, 80)
  const items = threads.map((thread) => {
    const messages = listThreadMessages(thread.id, 80)
    return {
      id: thread.id,
      title: titleFromMessages(messages),
      updated_at: thread.updatedAt,
      created_at: thread.createdAt,
      message_count: messages.length,
      preview: messages.length ? String(messages[messages.length - 1]?.content || '').slice(0, 80) : '',
    }
  })
  return { items }
}

export function createScriptAssistantThread(userId: number) {
  const stepKey = `${SCRIPT_ASSISTANT_STEP_KEY}#${randomUUID().replace(/-/g, '').slice(0, 16)}`
  const thread = createThread(
    userId,
    SCRIPT_ASSISTANT_EPISODE_ID,
    stepKey,
    SCRIPT_ASSISTANT_AGENT_TYPE,
  )
  return {
    id: thread.id,
    title: '新对话',
    updated_at: thread.updatedAt,
    created_at: thread.createdAt,
    message_count: 0,
    preview: '',
  }
}

export function listScriptAssistantMessages(userId: number, threadId?: number | null) {
  const thread = resolveOwnedThread(userId, threadId)
  // 先刷新未完成媒体，再统一读列表（避免 N+1 重复拉全表）
  const raw = listThreadMessages(thread.id, 80)
  for (const row of raw) {
    if (row.role === 'assistant' && row.attachments) {
      refreshScriptAssistantMessageMedia(row.id)
    }
  }
  const rows = listThreadMessages(thread.id, 80)
  const items = rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    created_at: row.created_at,
    media: parseMediaAttachments(row.attachments).map((item) => ({
      ...item,
      url: resolveDisplayMediaUrl(item.url) || item.url || null,
    })),
  }))
  return {
    thread_id: thread.id,
    title: titleFromMessages(rows),
    items,
  }
}

export function clearScriptAssistantMessages(userId: number, threadId?: number | null) {
  const thread = resolveOwnedThread(userId, threadId)
  clearThreadMessages(thread.id)
  return { cleared: true, thread_id: thread.id }
}

export function deleteScriptAssistantThread(userId: number, threadId: number) {
  const ok = deleteThreadForUser(userId, threadId)
  if (!ok) throw new Error('会话不存在或无权访问')
  return { deleted: true, thread_id: threadId }
}

export type ScriptAssistantVideoOverrides = {
  model?: string
  aspect_ratio?: string
  resolution?: string
  duration?: number
}

export async function chatScriptAssistant(opts: {
  userId: number
  user?: AuthUser | null
  threadId?: number | null
  message: string
  courseDay?: number | null
  includeCourseContext?: boolean
  dramaId?: number | null
  episodeId?: number | null
  attachments?: ScriptAssistantAttachment[]
  authHeader?: string | null
  videoOverrides?: ScriptAssistantVideoOverrides | null
}) {
  const message = String(opts.message || '').trim()
  const attachments = (opts.attachments || []).filter((a) => a?.text?.trim() || a?.kind === 'image')
  if (!message && !attachments.length) throw new Error('请输入内容，或上传图片 / 文件')
  if (message.length > APIMART_CHAT_USER_INPUT_MAX) throw new Error('单次输入过长，请精简后再发')
  if (!isApimartChatReady()) throw new Error('剧本助手暂未就绪，请稍后重试')

  const includeCourse = opts.includeCourseContext !== false
  const courseContext = includeCourse
    ? buildCourseContextBlock(opts.userId, opts.courseDay)
    : null

  let projectContext: string | null = null
  let projectMeta: {
    drama_id: number
    drama_title: string
    episode_id: number | null
    episode_title: string | null
  } | null = null
  const dramaId = Number(opts.dramaId)
  if (Number.isFinite(dramaId) && dramaId > 0) {
    if (!opts.user) throw new Error('关联项目需要登录用户')
    const built = buildDramaProjectContextBlock({
      user: opts.user,
      dramaId,
      episodeId: opts.episodeId,
    })
    if (built) {
      projectContext = built.text
      projectMeta = {
        drama_id: built.drama_id,
        drama_title: built.drama_title,
        episode_id: built.episode_id,
        episode_title: built.episode_title,
      }
    }
  }

  const attachmentsText = formatAttachmentsForPrompt(attachments)
  const imageAttachments = attachments.filter((a) => a.kind === 'image' && a.url)

  const thread = resolveOwnedThread(opts.userId, opts.threadId)
  const historyLimit = projectContext
    ? SCRIPT_ASSISTANT_HISTORY_MSG_LIMIT_WITH_PROJECT
    : SCRIPT_ASSISTANT_HISTORY_MSG_LIMIT
  const historyTurns = projectContext
    ? SCRIPT_ASSISTANT_HISTORY_TURNS_WITH_PROJECT
    : SCRIPT_ASSISTANT_HISTORY_TURNS
  // 助手长回复进上游需控 token，但含台词的分镜不得只截前 1k（否则改站位/加语气会丢词）
  const history = listThreadMessages(thread.id, historyLimit).map((m) => ({
    role: m.role,
    content: m.role === 'assistant' ? clipHistoryAssistantContent(m.content) : m.content,
  }))

  const displayMessage = [
    message || (imageAttachments.length ? '请分析这些图片。' : '请根据附件内容给出建议。'),
    attachments.length
      ? `（附件：${attachments.map((a) => a.filename).join('、')}）`
      : '',
  ].filter(Boolean).join('\n')

  const userUploadMedia = imageAttachments.map((a) => ({
    kind: 'image' as const,
    status: 'completed' as const,
    generation_id: 0,
    url: a.url || null,
    title: a.filename,
    source: 'upload' as const,
  }))
  const userRow = appendThreadMessage(
    thread.id,
    'user',
    displayMessage,
    null,
    userUploadMedia.length ? serializeMediaAttachments(userUploadMedia) : null,
  )
  const authHeader = String(opts.authHeader || '').trim()

  // 明确要出图/出视频/配乐；「重出提示词」等只要文案时绝不进生成
  const promptOnly = looksLikePromptOnlyRequest(message)
  const wantMedia = !!(authHeader && message && !promptOnly && (
    looksLikeGenerateRequest(message)
    || looksLikeConfirmGenerateVideo(message)
    || looksLikeConfirmGenerateImage(message)
  ))
  if (wantMedia) {
    let intent: ScriptAssistantIntent = await classifyScriptAssistantIntent({
      userMessage: message,
      history,
    })

    const priorAssistant = listThreadMessages(thread.id, 40)
      .filter((m) => m.id < userRow.id && m.role === 'assistant')
      .pop()
    const priorText = String(priorAssistant?.content || '')

    // 确认生成视频：以上一条完整助手提示词为准
    if (
      (intent.action === 'chat' || intent.action === 'generate_video')
      && looksLikeConfirmGenerateVideo(message)
      && !looksLikeConfirmGenerateImage(message)
    ) {
      const fromPrior = priorAssistant
        ? extractVideoPromptFromAssistantReply(priorText)
        : ''
      const explicitVideo = /(?:生成|出).{0,8}(?:视频|短片|成片)|用上面的提示词(?:直接)?生成|直接生成(?:一条约?\d*秒)?视频/.test(message)
      const priorOffered = /要不要直接生成视频|是否直接生成视频|直接生成视频吗/.test(priorText)
      const shortConfirm = message.length <= 80
      if (fromPrior.length >= 80 && (explicitVideo || (priorOffered && shortConfirm))) {
        const prefs = normalizeScriptAssistantVideoOverrides(opts.videoOverrides, opts.userId)
        const landscapeHint = /16\s*:\s*9|横屏/.test(fromPrior)
        intent = {
          action: 'generate_video',
          prompt: fromPrior,
          duration: prefs.duration,
          aspect_ratio: opts.videoOverrides?.aspect_ratio
            ? prefs.aspect_ratio
            : (landscapeHint ? '16:9' : prefs.aspect_ratio),
          resolution: prefs.resolution,
          model: prefs.model,
          message: '好的，正在用上面的提示词为你生成视频。',
        }
      }
    }

    // 确认生成图片：仅短确认/明确「生成图片」，禁止长文粘贴误触
    if (
      (intent.action === 'chat' || intent.action === 'generate_image')
      && looksLikeConfirmGenerateImage(message)
    ) {
      const fromPrior = priorAssistant
        ? extractImagePromptFromAssistantReply(priorText)
        : ''
      const priorOffered = /要不要直接生成图片|是否直接生成图片|直接生成图片吗|生成这张/.test(priorText)
      const explicitImage = /用上面的提示词(?:直接)?生成图片|(?:直接|现在|马上)?生成图片|出一张图|画一张/.test(message)
      const shortConfirm = message.length <= 80
      if (fromPrior.length >= 60 && (explicitImage || (priorOffered && shortConfirm))) {
        const landscape = /16\s*:\s*9|横屏|横构图/.test(fromPrior)
        intent = {
          action: 'generate_image',
          prompt: fromPrior,
          aspect_ratio: landscape ? '16:9' : '3:4',
          resolution: '1k',
          message: '好的，正在用上面的提示词为你生成图片。',
        }
      }
    }

    // 分类器直接出视频时也套用用户确认/上次参数（无价格文案）
    if (intent.action === 'generate_video') {
      const prefs = normalizeScriptAssistantVideoOverrides({
        model: intent.model || opts.videoOverrides?.model,
        aspect_ratio: opts.videoOverrides?.aspect_ratio || intent.aspect_ratio,
        resolution: opts.videoOverrides?.resolution || intent.resolution,
        duration: opts.videoOverrides?.duration || intent.duration,
      }, opts.userId)
      intent = {
        ...intent,
        model: prefs.model,
        aspect_ratio: prefs.aspect_ratio,
        resolution: prefs.resolution,
        duration: prefs.duration,
      }
    }

    if (
      intent.action === 'generate_image'
      || intent.action === 'generate_video'
      || intent.action === 'generate_music'
    ) {
      try {
        const generated = intent.action === 'generate_image'
          ? await runScriptAssistantImageGeneration({ authHeader, intent })
          : intent.action === 'generate_video'
            ? await runScriptAssistantVideoGeneration({ authHeader, intent })
            : await runScriptAssistantMusicGeneration({ authHeader, intent })
        const media = generated.media
        const reply = composeReplyWithMedia(generated.replyPrefix, media)
        const assistantRow = appendThreadMessage(
          thread.id,
          'assistant',
          reply,
          intent.action,
          serializeMediaAttachments(media),
        )
        return {
          thread_id: thread.id,
          title: titleFromMessages(listThreadMessages(thread.id, 8)),
          user_message_id: userRow.id,
          assistant_message_id: assistantRow.id,
          reply,
          media,
          model: apimartChatDefaultModel(),
          upstream_task_id: null as string | null,
          upstream_credit_cost: null as number | null,
          usage: null,
          course_context_attached: !!courseContext,
          project_context_attached: !!projectContext,
          project: projectMeta,
          attachment_names: attachments.map((a) => a.filename),
          generation_action: intent.action,
          offer_generate_video: false,
          offer_generate_image: false,
        }
      } catch (err: any) {
        const failText = String(err?.message || '生成失败，请稍后重试。').replace(/积分/g, '额度')
        const assistantRow = appendThreadMessage(thread.id, 'assistant', failText)
        return {
          thread_id: thread.id,
          title: titleFromMessages(listThreadMessages(thread.id, 8)),
          user_message_id: userRow.id,
          assistant_message_id: assistantRow.id,
          reply: failText,
          media: [] as ScriptAssistantMediaItem[],
          model: apimartChatDefaultModel(),
          upstream_task_id: null as string | null,
          upstream_credit_cost: null as number | null,
          usage: null,
          course_context_attached: !!courseContext,
          project_context_attached: !!projectContext,
          project: projectMeta,
          attachment_names: attachments.map((a) => a.filename),
          generation_action: intent.action,
          offer_generate_video: false,
          offer_generate_image: false,
        }
      }
    }
  }

  // 仅用户主动上传的图片才看图；关联项目不挂参考图，避免视觉 token 暴涨
  const imageParts: ApimartChatContentPart[] = []
  for (const img of imageAttachments) {
    if (!img.url) continue
    const dataUrl = await scriptAssistantImageToDataUrl(img.url)
    if (dataUrl) imageParts.push({ type: 'image_url' as const, image_url: { url: dataUrl } })
  }
  if (imageAttachments.length && !imageParts.length) {
    throw new Error('图片读取失败，请换一张再试')
  }

  const messages = buildApimartChatMessages({
    system: SYSTEM_RULES,
    courseContext,
    projectContext,
    attachmentsText,
    history,
    userMessage: message || (imageParts.length ? '请分析这些图片，说明画面内容，并给出可用于短剧/漫剧的建议。' : '请根据附件内容给出可执行建议。'),
    historyTurns,
    imageParts,
  })

  const result = await generateApimartChatText({ messages })
  const rawReply = String(result.text || '')
    .replace(/[（(]?\s*(?:已)?(?:为你)?(?:扣除|扣减|花费|消耗)\s*\d+\s*积分\s*[)）]?/g, '')
    .replace(/(?:本次|将)?(?:扣除|扣减|花费|消耗)\s*\d+\s*积分[。.!！]?/g, '')
    // 双保险：去掉偶发的来源透露 / 站内外说法 / 资产挂载句
    .replace(/王\s*斌|wangbing|wang\s*bin/gi, '')
    .replace(/@图片\s*\d+[^\n]*/g, '')
    .replace(/@音频\s*\d+[^\n]*/g, '')
    .replace(/在本站/g, '')
    .replace(/本站/g, '')
    .replace(/外站/g, '')
    .replace(/站内/g, '')
    .trim()
  const {
    reply,
    offer_generate_video,
    offer_generate_image,
  } = ensureGenerationOfferCta(rawReply)
  const assistantRow = appendThreadMessage(thread.id, 'assistant', reply)

  return {
    thread_id: thread.id,
    title: titleFromMessages(listThreadMessages(thread.id, 8)),
    user_message_id: userRow.id,
    assistant_message_id: assistantRow.id,
    reply,
    media: [] as ScriptAssistantMediaItem[],
    model: result.model,
    upstream_task_id: null as string | null,
    upstream_credit_cost: null as number | null,
    usage: result.usage,
    course_context_attached: !!courseContext,
    project_context_attached: !!projectContext,
    project: projectMeta,
    attachment_names: attachments.map((a) => a.filename),
    offer_generate_video,
    offer_generate_image,
  }
}

export function getScriptAssistantMeta(userId: number) {
  const ready = isApimartChatReady()
  const enrollment = getEnrollment(userId)
  const progress = enrollment ? resolveStudentStudyDay(userId) : null
  const studyDayDef = progress ? getCourseDay(progress.studyDay) : null
  return {
    ready,
    model: apimartChatDefaultModel(),
    course: enrollment && progress
      ? {
          enrolled: true,
          /** 学员当日课表日（按个人进度） */
          current_day: progress.studyDay,
          /** 当日课程标题，供前端悬停提示 */
          current_day_title: studyDayDef?.title || null,
          /** 全营日历日（对照用） */
          calendar_day: progress.calendarDay,
          max_content_day: progress.maxContentDay,
          incomplete_days: progress.incompleteDays,
          start_date: courseCampStartDate(),
        }
      : {
          enrolled: false,
          current_day: null as number | null,
          current_day_title: null as string | null,
          calendar_day: null as number | null,
          max_content_day: null as number | null,
          incomplete_days: [] as number[],
          start_date: null as string | null,
        },
    upload: {
      max_files: SCRIPT_ASSISTANT_MAX_FILES,
      max_file_bytes: SCRIPT_ASSISTANT_MAX_FILE_BYTES,
      max_chars: SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS,
      accept: '.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.markdown,.docx,.json,.csv,.srt,.vtt,image/png,image/jpeg,image/webp,image/gif,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
      accept_image: 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif',
      accept_file: '.txt,.md,.markdown,.docx,.json,.csv,.srt,.vtt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
    },
    /** 出视频二次确认用：无积分/价格字段 */
    video_generate: getScriptAssistantVideoGeneratePrefs(userId),
    detail: ready ? '已就绪' : '暂未配置上游密钥',
    token_usage: getUserTokenUsageSummary(userId, 'script_assistant'),
  }
}
