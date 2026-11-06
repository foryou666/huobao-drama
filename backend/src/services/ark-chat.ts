/**
 * 火山方舟 Chat Completions（剧本助手多轮）
 * 固定账号：hanqiaoyuan（huoshankey_hanqiaoyuan）
 */
import {
  ARK_CHAT_ACCOUNT,
  ARK_CHAT_BASE_URL,
  ARK_CHAT_ENV_KEY_NAME,
  ARK_CHAT_MAX_OUTPUT_TOKENS,
  ARK_CHAT_MESSAGE_CLIP,
  ARK_CHAT_MODEL,
  ARK_CHAT_MODEL_FALLBACKS,
  ARK_CHAT_TIMEOUT_MS,
  ARK_VISION_MODELS,
} from '../constants/ark-chat.js'
import { listHuoshanKeysFromEnv, parseOfficialKeySettings } from './official-volcengine-keys.js'
import { listOfficialVolcengineConfigRows } from '../utils/official-volcengine-video.js'

export type ArkChatRole = 'system' | 'user' | 'assistant'

export type ArkChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export type ArkChatMessage = {
  role: ArkChatRole
  content: string | ArkChatContentPart[]
}

export type ArkChatResult = {
  text: string
  model: string
  account: string
  usage: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
    cached_input_tokens?: number
  } | null
}

function clip(text: string, max: number) {
  const s = String(text || '').trim()
  if (s.length <= max) return s
  return `${s.slice(0, max)}…`
}

export function resolveArkChatAuth(): { apiKey: string; baseUrl: string; account: string } {
  const envDirect = String(process.env[ARK_CHAT_ENV_KEY_NAME] || process.env.HUOSHANKEY_HANQIAOYUAN || '').trim()
  if (envDirect) {
    return { apiKey: envDirect, baseUrl: ARK_CHAT_BASE_URL, account: ARK_CHAT_ACCOUNT }
  }
  const fromList = listHuoshanKeysFromEnv().find((item) => {
    const label = String(item.label || '').toLowerCase()
    const envName = String(item.env_name || '').toLowerCase()
    return label.includes(ARK_CHAT_ACCOUNT) || envName.includes(ARK_CHAT_ACCOUNT)
  })
  if (fromList?.api_key) {
    return { apiKey: fromList.api_key, baseUrl: ARK_CHAT_BASE_URL, account: ARK_CHAT_ACCOUNT }
  }
  const row = listOfficialVolcengineConfigRows().find((r) => {
    const settings = parseOfficialKeySettings(r.settings)
    const blob = `${r.name || ''} ${settings.env_name || ''} ${settings.billing_label || ''}`.toLowerCase()
    return blob.includes(ARK_CHAT_ACCOUNT) && String(r.apiKey || '').trim()
  })
  const rowKey = String(row?.apiKey || '').trim()
  if (rowKey) {
    const base = String(row?.baseUrl || ARK_CHAT_BASE_URL).replace(/\/api\/v3\/?$/, '').replace(/\/+$/, '')
    return { apiKey: rowKey, baseUrl: base || ARK_CHAT_BASE_URL, account: ARK_CHAT_ACCOUNT }
  }
  throw new Error('剧本助手未配置方舟密钥（hanqiaoyuan）')
}

export function isArkChatReady() {
  try {
    resolveArkChatAuth()
    return true
  } catch {
    return false
  }
}

function extractText(json: any): string {
  const choice = json?.choices?.[0]
  const content = choice?.message?.content ?? choice?.delta?.content ?? json?.output_text
  if (typeof content === 'string' && content.trim()) return content.trim()
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => (typeof part === 'string' ? part : part?.text || part?.content || ''))
      .join('')
      .trim()
    if (joined) return joined
  }
  return ''
}

function extractError(json: any, status: number) {
  const msg = String(
    json?.error?.message
    || json?.error?.code
    || json?.message
    || json?.msg
    || `方舟对话失败 HTTP ${status}`,
  ).trim()
  return msg
}

export async function generateArkChatText(opts: {
  messages: ArkChatMessage[]
  model?: string | null
  maxTokens?: number
}): Promise<ArkChatResult> {
  const auth = resolveArkChatAuth()
  const base = String(auth.baseUrl || ARK_CHAT_BASE_URL).replace(/\/+$/, '')
  const url = `${base}/api/v3/chat/completions`
  const hasVision = opts.messages.some((m) => Array.isArray(m.content)
    && m.content.some((p) => p.type === 'image_url'))
  const models = opts.model
    ? [String(opts.model)]
    : (hasVision ? [...ARK_VISION_MODELS] : [...ARK_CHAT_MODEL_FALLBACKS])
  if (!models.length) throw new Error('未配置可用对话模型')
  let lastErr = '方舟对话失败'
  for (const model of models) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), ARK_CHAT_TIMEOUT_MS)
    try {
      const payload: Record<string, unknown> = {
        model,
        messages: opts.messages.map((m) => ({
          role: m.role,
          content: Array.isArray(m.content)
            ? m.content
            : clip(m.content, ARK_CHAT_MESSAGE_CLIP * 4),
        })),
        max_tokens: opts.maxTokens || ARK_CHAT_MAX_OUTPUT_TOKENS,
        stream: false,
      }
      if (!hasVision) payload.thinking = { type: 'disabled' }
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        lastErr = extractError(json, res.status)
        if (res.status === 404 || /model|not found|不存在|未开通/i.test(lastErr)) continue
        throw new Error(lastErr)
      }
      const text = extractText(json)
      if (!text) throw new Error('方舟未返回文本')
      const usage = json?.usage || null
      return {
        text,
        model: String(json?.model || model),
        account: auth.account,
        usage: usage
          ? {
              input_tokens: usage.prompt_tokens ?? usage.input_tokens,
              output_tokens: usage.completion_tokens ?? usage.output_tokens,
              total_tokens: usage.total_tokens,
              cached_input_tokens: usage.prompt_tokens_details?.cached_tokens
                ?? usage.prompt_cache_hit_tokens
                ?? usage.cached_tokens,
            }
          : null,
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') throw new Error('方舟对话超时，请稍后重试')
      lastErr = String(err?.message || err || lastErr)
      if (/model|not found|不存在|未开通/i.test(lastErr)) continue
      throw err
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error(lastErr)
}

export function buildArkChatMessages(opts: {
  system: string
  courseContext?: string | null
  attachmentsText?: string | null
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  userMessage: string
  historyTurns?: number
  imageParts?: ArkChatContentPart[]
}): ArkChatMessage[] {
  const systemParts = [String(opts.system || '').trim()]
  if (opts.courseContext) systemParts.push(String(opts.courseContext).trim())
  if (opts.attachmentsText) systemParts.push(String(opts.attachmentsText).trim())
  const messages: ArkChatMessage[] = [
    { role: 'system', content: clip(systemParts.filter(Boolean).join('\n\n'), 40_000) },
  ]
  const turns = Math.max(4, Number(opts.historyTurns) || 40)
  const history = (opts.history || []).slice(-turns)
  for (const m of history) {
    const content = clip(m.content, ARK_CHAT_MESSAGE_CLIP)
    if (!content) continue
    messages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content,
    })
  }
  const text = clip(opts.userMessage, ARK_CHAT_MESSAGE_CLIP * 2)
    || (opts.imageParts?.length ? '请分析这些图片，说明画面内容，并给出可用于短剧/漫剧的建议。' : '请根据上下文给出可执行建议。')
  const imageParts = (opts.imageParts || []).filter((p) => p.type === 'image_url')
  messages.push({
    role: 'user',
    content: imageParts.length
      ? [...imageParts, { type: 'text', text }]
      : text,
  })
  return messages
}

export function arkChatDefaultModel() {
  return ARK_CHAT_MODEL
}
