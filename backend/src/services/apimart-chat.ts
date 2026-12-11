/**
 * 剧本助手上游：APIMart DeepSeek 多轮 Chat Completions
 */
import {
  APIMART_CHAT_HISTORY_TURNS,
  APIMART_CHAT_MAX_OUTPUT_TOKENS,
  APIMART_CHAT_MESSAGE_CLIP,
  APIMART_CHAT_MODEL,
  APIMART_CHAT_MODEL_FALLBACKS,
  APIMART_CHAT_TIMEOUT_MS,
  APIMART_VISION_MODELS,
} from '../constants/apimart-chat.js'
import {
  isApimartProvider,
  isRetryableApimartFetchError,
  isRetryableApimartHttpStatus,
  listApimartApiBases,
} from '../constants/apimart.js'
import { db, schema } from '../db/index.js'
import { joinProviderUrl } from './adapters/url.js'
import { getApimartImageConfig, type AIConfig } from './ai.js'

export type ApimartChatRole = 'system' | 'user' | 'assistant'

export type ApimartChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export type ApimartChatMessage = {
  role: ApimartChatRole
  content: string | ApimartChatContentPart[]
}

export type ApimartChatResult = {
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

function rowToConfig(row: typeof schema.aiServiceConfigs.$inferSelect): AIConfig {
  const models = row.model ? JSON.parse(row.model) : []
  let settings: Record<string, unknown> | undefined
  if (row.settings) {
    try { settings = JSON.parse(row.settings) } catch { settings = undefined }
  }
  return {
    id: row.id,
    provider: row.provider || 'apimart',
    baseUrl: row.baseUrl,
    apiKey: row.apiKey,
    model: models[0] || '',
    models,
    settings,
  }
}

export function getApimartChatConfig(): AIConfig {
  const textRows = db.select().from(schema.aiServiceConfigs)
    .all()
    .filter((r) => r.serviceType === 'text' && String(r.provider || '').toLowerCase() === 'apimart' && r.isActive)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0) || (b.id || 0) - (a.id || 0))
  const text = textRows[0] ? rowToConfig(textRows[0]) : null
  const image = getApimartImageConfig()
  const src = (text?.apiKey ? text : null) || image
  if (!src?.apiKey) throw new Error('剧本助手未配置 APIMart 密钥')
  return {
    ...src,
    provider: 'apimart',
    model: APIMART_CHAT_MODEL,
    models: [...APIMART_CHAT_MODEL_FALLBACKS],
  }
}

export function isApimartChatReady() {
  try {
    getApimartChatConfig()
    return true
  } catch {
    return false
  }
}

export function apimartChatDefaultModel() {
  return APIMART_CHAT_MODEL
}

function extractText(json: any): string {
  const wrapped = json?.data?.choices ? json.data : json
  const choice = wrapped?.choices?.[0]
  const content = choice?.message?.content ?? choice?.delta?.content ?? wrapped?.output_text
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
  return String(
    json?.error?.message
    || json?.error?.code
    || json?.message
    || json?.msg
    || `APIMart 对话失败 HTTP ${status}`,
  ).trim()
}

export async function generateApimartChatText(opts: {
  messages: ApimartChatMessage[]
  model?: string | null
  maxTokens?: number
}): Promise<ApimartChatResult> {
  const config = getApimartChatConfig()
  const hasVision = opts.messages.some((m) => Array.isArray(m.content)
    && m.content.some((p) => p.type === 'image_url'))
  const models = opts.model
    ? [String(opts.model)]
    : (hasVision ? [...APIMART_VISION_MODELS] : [...APIMART_CHAT_MODEL_FALLBACKS])
  const bases = isApimartProvider(config.provider)
    ? listApimartApiBases(config)
    : [String(config.baseUrl || '').replace(/\/+$/, '')]
  let lastErr = 'APIMart 对话失败'

  for (const model of models) {
    for (let i = 0; i < bases.length; i += 1) {
      const root = bases[i].replace(/\/+$/, '')
      const baseUrl = /\/v1$/i.test(root) ? root : joinProviderUrl(root, '/v1', '').replace(/\/+$/, '')
      const url = `${baseUrl}/chat/completions`
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), APIMART_CHAT_TIMEOUT_MS)
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: opts.messages.map((m) => ({
              role: m.role,
              content: Array.isArray(m.content)
                ? m.content
                : clip(m.content, APIMART_CHAT_MESSAGE_CLIP * 4),
            })),
            max_tokens: opts.maxTokens || APIMART_CHAT_MAX_OUTPUT_TOKENS,
            stream: false,
          }),
          signal: controller.signal,
        })
        const json = await res.json().catch(() => null)
        if (!res.ok) {
          lastErr = extractError(json, res.status)
          if (res.status === 404 || /model|not found|不存在|未开通|does not support|image|vision/i.test(lastErr)) {
            break
          }
          if (i < bases.length - 1 && isRetryableApimartHttpStatus(res.status)) continue
          throw new Error(lastErr)
        }
        const text = extractText(json)
        if (!text) throw new Error('APIMart 未返回文本')
        const usage = json?.usage || json?.data?.usage || null
        return {
          text,
          model: String(json?.model || json?.data?.model || model),
          account: 'apimart',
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
        if (err?.name === 'AbortError') throw new Error('剧本助手超时，请稍后重试')
        lastErr = String(err?.message || err || lastErr)
        if (/model|not found|不存在|未开通|does not support|image|vision/i.test(lastErr)) break
        if (i < bases.length - 1 && isRetryableApimartFetchError(err)) continue
        throw err
      } finally {
        clearTimeout(timer)
      }
    }
  }
  throw new Error(lastErr)
}

export function buildApimartChatMessages(opts: {
  system: string
  courseContext?: string | null
  projectContext?: string | null
  attachmentsText?: string | null
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  userMessage: string
  historyTurns?: number
  imageParts?: ApimartChatContentPart[]
}): ApimartChatMessage[] {
  const systemParts = [String(opts.system || '').trim()]
  if (opts.projectContext) systemParts.push(String(opts.projectContext).trim())
  if (opts.courseContext) systemParts.push(String(opts.courseContext).trim())
  if (opts.attachmentsText) systemParts.push(String(opts.attachmentsText).trim())
  const messages: ApimartChatMessage[] = [
    { role: 'system', content: clip(systemParts.filter(Boolean).join('\n\n'), 40_000) },
  ]
  const turns = Math.max(4, Number(opts.historyTurns) || APIMART_CHAT_HISTORY_TURNS)
  for (const m of (opts.history || []).slice(-turns)) {
    const content = clip(m.content, APIMART_CHAT_MESSAGE_CLIP)
    if (!content) continue
    messages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content,
    })
  }
  const text = clip(opts.userMessage, APIMART_CHAT_MESSAGE_CLIP * 2)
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
