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
import {
  assertUserTokenAllowed,
  listRecentTokenUsage,
  listTokenUsageByUser,
  recordLlmTokenUsage,
  resolveUsageTokens,
} from '../services/llm-token-usage.js'
import { tryChargeUser } from '../utils/credit-charge.js'
import { badRequest, forbidden, success } from '../utils/response.js'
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
  'message', 'text', 'thread_id', 'course_day', 'include_course_context',
  'drama_id', 'episode_id', 'attachment_texts', 'video_overrides',
])

function parsePositiveId(raw: unknown): number | null {
  if (raw == null || String(raw).trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null
}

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
  let dramaId: number | null = null
  let episodeId: number | null = null
  let attachments: ScriptAssistantAttachment[] = []
  let videoOverrides: {
    model?: string
    aspect_ratio?: string
    resolution?: string
    duration?: number
  } | null = null

  function parseVideoOverrides(raw: unknown) {
    if (!raw || typeof raw !== 'object') return null
    const o = raw as Record<string, unknown>
    const model = String(o.model || '').trim()
    const aspect_ratio = String(o.aspect_ratio || '').trim()
    const resolution = String(o.resolution || '').trim()
    const durationNum = Number(o.duration)
    const out: {
      model?: string
      aspect_ratio?: string
      resolution?: string
      duration?: number
    } = {}
    if (model) out.model = model
    if (aspect_ratio) out.aspect_ratio = aspect_ratio
    if (resolution) out.resolution = resolution
    if (Number.isFinite(durationNum) && durationNum > 0) out.duration = Math.floor(durationNum)
    return Object.keys(out).length ? out : null
  }

  try {
    if (contentType.includes('multipart/form-data')) {
      const form = await c.req.parseBody({ all: true }) as Record<string, unknown>
      message = String(form.message || form.text || '').trim()
      threadId = parseThreadId(form.thread_id)
      dramaId = parsePositiveId(form.drama_id)
      episodeId = parsePositiveId(form.episode_id)
      const dayRaw = form.course_day
      if (dayRaw != null && String(dayRaw).trim() !== '') {
        const n = Number(dayRaw)
        courseDay = Number.isFinite(n) ? n : null
      }
      const includeRaw = form.include_course_context
      if (includeRaw != null) {
        includeCourseContext = !['0', 'false', 'no', 'off'].includes(String(includeRaw).trim().toLowerCase())
      }
      if (form.video_overrides != null) {
        try {
          const raw = typeof form.video_overrides === 'string'
            ? JSON.parse(String(form.video_overrides))
            : form.video_overrides
          videoOverrides = parseVideoOverrides(raw)
        } catch {
          videoOverrides = null
        }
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
        drama_id?: number | null
        episode_id?: number | null
        video_overrides?: Record<string, unknown>
        attachments?: Array<{ filename?: string; text?: string; kind?: string; url?: string }>
      }
      message = String(body.message || '').trim()
      threadId = parseThreadId(body.thread_id)
      courseDay = body.course_day ?? null
      includeCourseContext = body.include_course_context !== false
      dramaId = parsePositiveId(body.drama_id)
      episodeId = parsePositiveId(body.episode_id)
      videoOverrides = parseVideoOverrides(body.video_overrides)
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

  // 预留额度检查：当前只统计不拦截
  assertUserTokenAllowed(user.id)

  const billed = tryChargeUser(c, CREDIT_ACTIONS.SCRIPT_ASSISTANT_CHAT, {
    summary: '剧本助手对话',
    metadata: {
      course_day: courseDay,
      attachment_count: attachments.length,
      thread_id: threadId,
      drama_id: dramaId,
      episode_id: episodeId,
    },
  })
  if (billed.error) return billed.error

  logTaskStart('ScriptAssistant', 'chat', {
    userId: user.id,
    threadId,
    dramaId,
    episodeId,
    message: message.slice(0, 80),
    attachments: attachments.map((a) => a.filename),
  })

  try {
    const result = await chatScriptAssistant({
      userId: user.id,
      user,
      threadId,
      message,
      courseDay,
      includeCourseContext,
      dramaId,
      episodeId,
      attachments,
      authHeader: c.req.header('authorization') || c.req.header('Authorization') || '',
      videoOverrides,
    })
    const tokenResolved = resolveUsageTokens({
      usage: result.usage,
      estimateInputChars: Number(result.project?.drama_id ? 8000 : 2000)
        + String(message || '').length
        + (attachments?.reduce((s, a) => s + String(a.text || '').length, 0) || 0),
      estimateOutputChars: String(result.reply || '').length,
    })
    const usageId = recordLlmTokenUsage({
      userId: user.id,
      feature: 'script_assistant',
      model: result.model,
      inputTokens: tokenResolved.input_tokens,
      outputTokens: tokenResolved.output_tokens,
      totalTokens: tokenResolved.total_tokens,
      cachedInputTokens: tokenResolved.cached_input_tokens,
      estimated: tokenResolved.estimated,
      threadId: result.thread_id,
      dramaId: result.project?.drama_id ?? dramaId,
      episodeId: result.project?.episode_id ?? episodeId,
      metadata: {
        project_context_attached: result.project_context_attached,
        course_context_attached: result.course_context_attached,
        generation_action: result.generation_action || null,
      },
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
        project_context_attached: result.project_context_attached,
        project: result.project || null,
        attachment_names: result.attachment_names,
        generation_action: result.generation_action || null,
        media: result.media || [],
        credit_tx_id: billed.charge.transactionId,
        token_usage_id: usageId,
        token_usage: tokenResolved,
      },
    })
    logTaskSuccess('ScriptAssistant', 'chat', {
      upstream_task_id: result.upstream_task_id,
      model: result.model,
      generation_action: result.generation_action || null,
      token_usage: tokenResolved,
    })
    return success(c, {
      ...result,
      token_usage: tokenResolved,
    })
  } catch (err: any) {
    const msg = String(err?.message || err || '对话失败')
    logTaskError('ScriptAssistant', 'chat', { error: msg })
    return badRequest(c, msg)
  }
})

/** 管理端：按用户汇总剧本助手 Token 用量（先统计不限额） */
app.get('/admin/token-usage', (c) => {
  const user = getAuthUser(c)
  if (user.role !== 'admin') return forbidden(c, '需要管理员权限')
  const from = c.req.query('from') || null
  const to = c.req.query('to') || null
  const limit = Number(c.req.query('limit') || 100)
  return success(c, {
    ...listTokenUsageByUser({ feature: 'script_assistant', from, to, limit }),
    recent: listRecentTokenUsage({ feature: 'script_assistant', limit: 30 }),
    note: '当前仅统计，不限制。后续可按月额度拦截并提示「资源紧张」。',
  })
})

export default app
