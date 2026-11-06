/**
 * 剧本助手 — APIMart DeepSeek 多轮 Chat Completions
 */
import { Hono } from 'hono'
import { CREDIT_ACTIONS } from '../constants/credit-actions.js'
import { getAuthUser, type AuthVariables } from '../middleware/auth.js'
import {
  chatScriptAssistant,
  clearScriptAssistantMessages,
  createScriptAssistantThread,
  deleteScriptAssistantThread,
  getScriptAssistantMeta,
  listScriptAssistantMessages,
  listScriptAssistantThreads,
} from '../services/script-assistant.js'
import {
  extractScriptAssistantFileText,
  isScriptAssistantImageFilename,
  saveScriptAssistantImage,
  SCRIPT_ASSISTANT_MAX_FILES,
  type ScriptAssistantAttachment,
} from '../services/script-assistant-files.js'
import { logActivity } from '../services/activity.js'
import { tryChargeUser } from '../utils/credit-charge.js'
import { badRequest, success } from '../utils/response.js'
import { logTaskError, logTaskStart, logTaskSuccess } from '../utils/task-logger.js'

const app = new Hono<{ Variables: AuthVariables }>()

function asUploadFile(value: unknown): { name: string; type: string; arrayBuffer: () => Promise<ArrayBuffer> } | null {
  if (!value || typeof value !== 'object') return null
  const file = value as { name?: string; filename?: string; type?: string; arrayBuffer?: () => Promise<ArrayBuffer> }
  if (typeof file.arrayBuffer !== 'function') return null
  return {
    name: String(file.name || file.filename || 'file'),
    type: String(file.type || ''),
    arrayBuffer: () => file.arrayBuffer!(),
  }
}

function parseThreadId(raw: unknown): number | null {
  if (raw == null || String(raw).trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null
}

const FORM_SKIP_KEYS = new Set([
  'message', 'text', 'thread_id', 'course_day', 'include_course_context', 'attachment_texts',
])

async function collectAttachmentsFromForm(form: Record<string, unknown>) {
  const list: unknown[] = []
  const named = form.files ?? form.file ?? form['files[]']
  if (named != null) {
    if (Array.isArray(named)) list.push(...named)
    else list.push(named)
  }
  for (const [key, value] of Object.entries(form)) {
    if (FORM_SKIP_KEYS.has(key) || key === 'files' || key === 'file' || key === 'files[]') continue
    if (Array.isArray(value)) list.push(...value)
    else list.push(value)
  }
  const files = list.map((item) => asUploadFile(item)).filter((x): x is NonNullable<typeof x> => !!x)
  if (files.length > SCRIPT_ASSISTANT_MAX_FILES) {
    throw new Error(`最多上传 ${SCRIPT_ASSISTANT_MAX_FILES} 个文件`)
  }
  const out: ScriptAssistantAttachment[] = []
  for (const file of files) {
    const buf = Buffer.from(await file.arrayBuffer())
    const name = file.name || 'file'
    if (isScriptAssistantImageFilename(name, file.type)) {
      out.push(await saveScriptAssistantImage({ filename: name, buffer: buf }))
      continue
    }
    const extracted = await extractScriptAssistantFileText({
      filename: name,
      buffer: buf,
    })
    out.push({ filename: extracted.filename, text: extracted.text, kind: 'text' })
  }
  return out
}

app.get('/meta', (c) => {
  const user = getAuthUser(c)
  return success(c, getScriptAssistantMeta(user.id))
})

app.get('/threads', (c) => {
  const user = getAuthUser(c)
  return success(c, listScriptAssistantThreads(user.id))
})

app.post('/threads', (c) => {
  const user = getAuthUser(c)
  return success(c, createScriptAssistantThread(user.id))
})

app.delete('/threads/:id', (c) => {
  const user = getAuthUser(c)
  const id = parseThreadId(c.req.param('id'))
  if (!id) return badRequest(c, '无效会话')
  try {
    return success(c, deleteScriptAssistantThread(user.id, id))
  } catch (err: any) {
    return badRequest(c, String(err?.message || err || '删除失败'))
  }
})

app.get('/messages', (c) => {
  const user = getAuthUser(c)
  const threadId = parseThreadId(c.req.query('thread_id'))
  try {
    return success(c, listScriptAssistantMessages(user.id, threadId))
  } catch (err: any) {
    return badRequest(c, String(err?.message || err || '加载失败'))
  }
})

app.delete('/messages', (c) => {
  const user = getAuthUser(c)
  const threadId = parseThreadId(c.req.query('thread_id'))
  try {
    return success(c, clearScriptAssistantMessages(user.id, threadId))
  } catch (err: any) {
    return badRequest(c, String(err?.message || err || '清空失败'))
  }
})

app.post('/chat', async (c) => {
  const user = getAuthUser(c)
  const contentType = c.req.header('content-type') || ''

  let message = ''
  let courseDay: number | null = null
  let includeCourseContext = true
  let threadId: number | null = null
  let attachments: ScriptAssistantAttachment[] = []

  try {
    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.parseBody({ all: true }) as Record<string, unknown>
      message = String(form.message || form.text || '').trim()
      threadId = parseThreadId(form.thread_id)
      const dayRaw = form.course_day
      if (dayRaw != null && String(dayRaw).trim() !== '') {
        const n = Number(dayRaw)
        courseDay = Number.isFinite(n) ? n : null
      }
      const includeRaw = form.include_course_context
      if (includeRaw != null) {
        includeCourseContext = !['0', 'false', 'no', 'off'].includes(String(includeRaw).trim().toLowerCase())
      }
      attachments = await collectAttachmentsFromForm(form)
      const extraRaw = form.attachment_texts
      const extraList = Array.isArray(extraRaw) ? extraRaw : extraRaw != null ? [extraRaw] : []
      for (const item of extraList) {
        try {
          const parsed = typeof item === 'string' ? JSON.parse(item) : item
          const filename = String(parsed?.filename || 'attachment').trim() || 'attachment'
          const text = String(parsed?.text || '').trim()
          if (text) attachments.push({ filename, text, kind: 'text' })
        } catch {
          /* ignore */
        }
      }
    } else {
      const body = await c.req.json().catch(() => ({})) as {
        message?: string
        thread_id?: number | null
        course_day?: number | null
        include_course_context?: boolean
        attachments?: Array<{ filename?: string; text?: string; kind?: string; url?: string }>
      }
      message = String(body.message || '').trim()
      threadId = parseThreadId(body.thread_id)
      courseDay = body.course_day ?? null
      includeCourseContext = body.include_course_context !== false
      attachments = (body.attachments || [])
        .map((a) => ({
          filename: String(a.filename || 'attachment').trim() || 'attachment',
          text: String(a.text || '').trim(),
          kind: String(a.kind || '').toLowerCase() === 'image' ? 'image' as const : 'text' as const,
          url: String(a.url || '').trim() || undefined,
        }))
        .filter((a) => a.text || a.kind === 'image')
    }
  } catch (err: any) {
    return badRequest(c, String(err?.message || err || '请求解析失败'))
  }

  if (!message && !attachments.length) return badRequest(c, '请输入内容，或上传图片 / 文件')

  const billed = tryChargeUser(c, CREDIT_ACTIONS.SCRIPT_ASSISTANT_CHAT, {
    summary: '剧本助手对话',
    metadata: { course_day: courseDay, attachment_count: attachments.length, thread_id: threadId },
  })
  if (billed.error) return billed.error

  logTaskStart('ScriptAssistant', 'chat', {
    userId: user.id,
    threadId,
    message: message.slice(0, 80),
    attachments: attachments.map((a) => a.filename),
  })

  try {
    const result = await chatScriptAssistant({
      userId: user.id,
      threadId,
      message,
      courseDay,
      includeCourseContext,
      attachments,
      authHeader: c.req.header('authorization') || c.req.header('Authorization') || '',
    })
    logActivity(user, {
      action: 'script_assistant.chat',
      summary: result.generation_action
        ? `剧本助手 · ${
          result.generation_action === 'generate_video'
            ? '生成视频'
            : result.generation_action === 'generate_music'
              ? '生成配乐'
              : '生成图片'
        }`
        : '剧本助手对话',
      creditCost: billed.charge.cost,
      metadata: {
        thread_id: result.thread_id,
        upstream_task_id: result.upstream_task_id,
        upstream_credit_cost: result.upstream_credit_cost,
        course_context_attached: result.course_context_attached,
        attachment_names: result.attachment_names,
        generation_action: result.generation_action || null,
        media: result.media || [],
        credit_tx_id: billed.charge.transactionId,
      },
    })
    logTaskSuccess('ScriptAssistant', 'chat', {
      upstream_task_id: result.upstream_task_id,
      model: result.model,
      generation_action: result.generation_action || null,
    })
    return success(c, result)
  } catch (err: any) {
    const msg = String(err?.message || err || '对话失败')
    logTaskError('ScriptAssistant', 'chat', { error: msg })
    return badRequest(c, msg)
  }
})

export default app
