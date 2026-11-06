/**
 * 剧本助手：APIMart DeepSeek 多轮 Chat Completions
 */
import {
  APIMART_CHAT_HISTORY_TURNS,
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
import { computeCurrentDay, courseCampStartDate, getEnrollment } from './comic-course.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import {
  formatAttachmentsForPrompt,
  SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS,
  SCRIPT_ASSISTANT_MAX_FILE_BYTES,
  SCRIPT_ASSISTANT_MAX_FILES,
  scriptAssistantImageToDataUrl,
  type ScriptAssistantAttachment,
} from './script-assistant-files.js'
import {
  classifyScriptAssistantIntent,
  composeReplyWithMedia,
  looksLikeGenerateRequest,
  parseMediaAttachments,
  refreshScriptAssistantMessageMedia,
  runScriptAssistantImageGeneration,
  runScriptAssistantMusicGeneration,
  runScriptAssistantVideoGeneration,
  serializeMediaAttachments,
  type ScriptAssistantMediaItem,
} from './script-assistant-media.js'

export const SCRIPT_ASSISTANT_EPISODE_ID = 0
export const SCRIPT_ASSISTANT_STEP_KEY = 'script-assistant'
export const SCRIPT_ASSISTANT_AGENT_TYPE = 'script_assistant'

const SYSTEM_RULES = [
  '你是「影光工场」站内的剧本助手，帮助用户做短剧/漫剧的拆戏、改词、分镜思路与提示词润色。',
  '回答简洁、可执行；优先给可直接粘贴使用的台词/镜头/提示词，少空话。',
  '默认竖屏 9:16、单镜约 15 秒；若用户或课表写明横屏/时长，以用户与课表为准。',
  '不要提及竞品工具名称；专注帮用户把本站作业做完。',
  '若有附件文本，优先基于附件内容回答。',
  '若有图片附件，先看图再回答：描述画面、人物造型、服装、构图与氛围，并给出可用于短剧/漫剧的建议。',
  '不确定时先给 1–2 个可选方案，再问一句关键澄清问题。',
  '用户明确要求生成图片/视频/背景音乐时，系统会直接调用本站生成能力并在对话中展示结果；你只需配合说明结果，禁止在回复中提及积分、扣费、价格或余额。',
].join('\n')

function clip(text: string, max: number) {
  const s = String(text || '').trim()
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}

export function buildCourseContextBlock(userId: number, courseDay?: number | null): string | null {
  const enrollment = getEnrollment(userId)
  if (!enrollment) return null
  const fallbackDay = computeCurrentDay(courseCampStartDate())
  const dayNum = Number(courseDay) > 0
    ? Math.floor(Number(courseDay))
    : fallbackDay
  const day = getCourseDay(dayNum)
  if (!day) return null

  const lines: string[] = [
    `【课表上下文】第 ${day.day} 天 · ${day.title}`,
  ]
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

export async function chatScriptAssistant(opts: {
  userId: number
  threadId?: number | null
  message: string
  courseDay?: number | null
  includeCourseContext?: boolean
  attachments?: ScriptAssistantAttachment[]
  authHeader?: string | null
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
  const attachmentsText = formatAttachmentsForPrompt(attachments)
  const imageAttachments = attachments.filter((a) => a.kind === 'image' && a.url)

  const thread = resolveOwnedThread(opts.userId, opts.threadId)
  const history = listThreadMessages(thread.id, 24).map((m) => ({
    role: m.role,
    content: m.content,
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

  // 明确要出图/出视频/配乐：走本站生成（站内积分扣费；会话文案不提积分）
  if (authHeader && message && looksLikeGenerateRequest(message)) {
    const intent = await classifyScriptAssistantIntent({ userMessage: message, history })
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
          attachment_names: attachments.map((a) => a.filename),
          generation_action: intent.action,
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
          attachment_names: attachments.map((a) => a.filename),
          generation_action: intent.action,
        }
      }
    }
  }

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
    attachmentsText,
    history,
    userMessage: message || (imageParts.length ? '请分析这些图片，说明画面内容，并给出可用于短剧/漫剧的建议。' : '请根据附件内容给出可执行建议。'),
    historyTurns: APIMART_CHAT_HISTORY_TURNS,
    imageParts,
  })

  const result = await generateApimartChatText({ messages })
  const reply = String(result.text || '')
    .replace(/[（(]?\s*(?:已)?(?:为你)?(?:扣除|扣减|花费|消耗)\s*\d+\s*积分\s*[)）]?/g, '')
    .replace(/(?:本次|将)?(?:扣除|扣减|花费|消耗)\s*\d+\s*积分[。.!！]?/g, '')
    .trim()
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
    attachment_names: attachments.map((a) => a.filename),
  }
}

export function getScriptAssistantMeta(userId: number) {
  const ready = isApimartChatReady()
  const enrollment = getEnrollment(userId)
  const currentDay = enrollment ? computeCurrentDay(courseCampStartDate()) : null
  return {
    ready,
    model: apimartChatDefaultModel(),
    course: enrollment
      ? {
          enrolled: true,
          current_day: currentDay,
          start_date: courseCampStartDate(),
        }
      : { enrolled: false, current_day: null as number | null, start_date: null as string | null },
    upload: {
      max_files: SCRIPT_ASSISTANT_MAX_FILES,
      max_file_bytes: SCRIPT_ASSISTANT_MAX_FILE_BYTES,
      max_chars: SCRIPT_ASSISTANT_EXTRACT_MAX_CHARS,
      accept: '.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.markdown,.docx,.json,.csv,.srt,.vtt,image/png,image/jpeg,image/webp,image/gif,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
      accept_image: 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif',
      accept_file: '.txt,.md,.markdown,.docx,.json,.csv,.srt,.vtt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
    },
    detail: ready ? '已就绪' : '暂未配置上游密钥',
  }
}
