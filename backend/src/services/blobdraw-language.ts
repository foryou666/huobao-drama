/**
 * 通道11 · BlobDraw 语言模型调用（异步 generations + poll）
 */
import { randomUUID } from 'crypto'
import {
  BLOBDRAW_DEFAULT_BASE_URL,
  BLOBDRAW_GENERATIONS_PATH,
  BLOBDRAW_MODELS_PATH,
  BLOBDRAW_TASKS_PATH,
} from '../constants/blobdraw.js'
import {
  BLOBDRAW_DEFAULT_LANGUAGE_MODEL,
  BLOBDRAW_LANGUAGE_POLL_INTERVAL_MS,
  BLOBDRAW_LANGUAGE_POLL_MAX_MS,
  BLOBDRAW_LANGUAGE_PROMPT_MAX,
  BLOBDRAW_LANGUAGE_TYPE,
  BLOBDRAW_LANGUAGE_UPSTREAM_IDS,
  type BlobdrawLanguageModel,
} from '../constants/blobdraw-language.js'
import { joinProviderUrl } from './adapters/url.js'

export interface BlobdrawLanguageConfig {
  apiKey: string
  baseUrl?: string | null
}

export interface BlobdrawLanguageResult {
  text: string
  task_id: string
  model: string
  model_id: number
  actual_credit_cost: number | null
  usage: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
    cached_input_tokens?: number
  } | null
}

const liveLanguageIds = new Map<string, number>()

export function noteBlobdrawLiveLanguageModelId(name: string, id: number) {
  const key = String(name || '').trim().toLowerCase()
  if (!key || !Number.isFinite(id)) return
  liveLanguageIds.set(key, id)
}

export function blobdrawLanguageModelId(model?: string | null): number {
  const name = String(model || BLOBDRAW_DEFAULT_LANGUAGE_MODEL).trim()
  const live = liveLanguageIds.get(name.toLowerCase())
  if (live != null) return live
  return BLOBDRAW_LANGUAGE_UPSTREAM_IDS[name as BlobdrawLanguageModel]
    ?? BLOBDRAW_LANGUAGE_UPSTREAM_IDS[BLOBDRAW_DEFAULT_LANGUAGE_MODEL]
}

function resolveBaseUrl(config: BlobdrawLanguageConfig) {
  return String(config.baseUrl || BLOBDRAW_DEFAULT_BASE_URL).trim().replace(/\/+$/, '')
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-API-Key': String(apiKey || ''),
  }
}

export async function refreshBlobdrawLanguageModelIds(apiKey: string, baseUrl?: string | null) {
  const key = String(apiKey || '').trim()
  if (!key) return
  const url = joinProviderUrl(String(baseUrl || BLOBDRAW_DEFAULT_BASE_URL), '', BLOBDRAW_MODELS_PATH)
  const res = await fetch(url, { headers: { Accept: 'application/json', 'X-API-Key': key } })
  if (!res.ok) return
  const json = await res.json().catch(() => null)
  const items = json?.data?.items || json?.data || []
  if (!Array.isArray(items)) return
  for (const item of items) {
    if (String(item?.type || '').toLowerCase() !== 'language') continue
    const name = String(item?.name || item?.model || '').trim()
    const id = Number(item?.id)
    if (name && Number.isFinite(id)) noteBlobdrawLiveLanguageModelId(name, id)
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractLanguageText(data: any): string {
  const output = data?.output ?? data?.result ?? data
  const candidates = [
    output?.text,
    output?.content,
    output?.message,
    output?.answer,
    typeof output === 'string' ? output : null,
    data?.text,
  ]
  for (const item of candidates) {
    const text = String(item || '').trim()
    if (text) return text
  }
  return ''
}

/** 提交并轮询至完成，返回文本 */
export async function generateBlobdrawLanguageText(opts: {
  config: BlobdrawLanguageConfig
  prompt: string
  model?: string | null
  idempotencyKey?: string
}): Promise<BlobdrawLanguageResult> {
  const apiKey = String(opts.config.apiKey || '').trim()
  if (!apiKey) throw new Error('未配置通道11 API Key')

  const prompt = String(opts.prompt || '').trim().slice(0, BLOBDRAW_LANGUAGE_PROMPT_MAX)
  if (!prompt) throw new Error('提示词不能为空')

  const model = String(opts.model || BLOBDRAW_DEFAULT_LANGUAGE_MODEL).trim() || BLOBDRAW_DEFAULT_LANGUAGE_MODEL
  await refreshBlobdrawLanguageModelIds(apiKey, opts.config.baseUrl).catch(() => {})
  const modelId = blobdrawLanguageModelId(model)
  const base = resolveBaseUrl(opts.config)
  const createUrl = joinProviderUrl(base, '', BLOBDRAW_GENERATIONS_PATH)

  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers: authHeaders(apiKey),
    body: JSON.stringify({
      type: BLOBDRAW_LANGUAGE_TYPE,
      model_id: modelId,
      prompt,
      idempotency_key: opts.idempotencyKey || `script-assistant-${randomUUID()}`,
    }),
  })
  const createJson = await createRes.json().catch(() => null)
  if (!createRes.ok || (createJson?.code != null && Number(createJson.code) !== 0 && createRes.status !== 202)) {
    const raw = String(createJson?.message || createJson?.error || `提交语言模型失败 HTTP ${createRes.status}`)
    // 上游原文：「提示词须为 1 到 10000 个字符」——对剧本助手用户改成可操作说明
    if (/10000|提示词须为|prompt.*(length|too long|exceed)/i.test(raw)) {
      throw new Error('本次上下文过长（课表+历史对话）。可取消「附带今日课表」，或新开对话后再试。')
    }
    throw new Error(raw)
  }
  const taskId = createJson?.data?.id ?? createJson?.data?.task_id
  if (taskId == null || String(taskId).trim() === '') {
    throw new Error('语言模型未返回任务编号')
  }

  const pollUrl = joinProviderUrl(base, '', `${BLOBDRAW_TASKS_PATH}/${encodeURIComponent(String(taskId))}`)
  const started = Date.now()
  while (Date.now() - started < BLOBDRAW_LANGUAGE_POLL_MAX_MS) {
    await sleep(BLOBDRAW_LANGUAGE_POLL_INTERVAL_MS)
    const pollRes = await fetch(pollUrl, { headers: authHeaders(apiKey) })
    const pollJson = await pollRes.json().catch(() => null)
    if (!pollRes.ok || (pollJson?.code != null && Number(pollJson.code) !== 0)) {
      const msg = String(pollJson?.message || pollJson?.error || '')
      if (/not found|不存在|404/i.test(msg)) continue
      throw new Error(msg || `查询语言模型失败 HTTP ${pollRes.status}`)
    }
    const data = pollJson?.data ?? pollJson
    const status = String(data?.status || data?.state || '').toLowerCase()
    if (status === 'failed' || status === 'error' || status === 'cancelled' || status === 'canceled') {
      throw new Error(String(data?.error_message || data?.error || pollJson?.message || '语言模型生成失败'))
    }
    if (status === 'completed' || status === 'succeeded' || status === 'success') {
      const text = extractLanguageText(data)
      if (!text) throw new Error('语言模型未返回文本')
      const usage = data?.output?.usage || data?.usage || null
      const actual = data?.actual_credit_cost ?? data?.output?.billing?.actual_credits ?? null
      return {
        text,
        task_id: String(taskId),
        model,
        model_id: modelId,
        actual_credit_cost: actual != null && Number.isFinite(Number(actual)) ? Number(actual) : null,
        usage: usage
          ? {
              input_tokens: usage.input_tokens,
              output_tokens: usage.output_tokens,
              total_tokens: usage.total_tokens,
              cached_input_tokens: usage.cached_input_tokens,
            }
          : null,
      }
    }
  }
  throw new Error('语言模型响应超时，请稍后重试')
}
