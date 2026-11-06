import { randomUUID } from 'node:crypto'
import { getAppMeta, setAppMeta } from '../db/index.js'
import { LAPER_CHAT_SESSION_META_PREFIX } from '../constants/laper-web.js'
import {
  createLaperChatSession,
  getLaperProjectDetail,
  streamLaperChat,
} from './laper-web-client.js'
import { executeLaperClientTool } from './laper-chat-tools.js'
import {
  getLaperDocRuntime,
  listEpisodeMaps,
  findEpisode,
  getPlateChildren,
  nodeIdOf,
  nodeTextOf,
  scriptPayloadFromRuntime,
} from './laper-doc-runtime.js'
import {
  appendChatArchiveTurn,
  buildScriptDiff,
} from './laper-chat-archive.js'

export type LaperChatStreamHandlers = {
  onDelta?: (text: string) => void
  onTool?: (name: string, phase: 'start' | 'done') => void
  onScript?: (payload: unknown) => void
  onStatus?: (message: string) => void
}

type StreamEvent = Record<string, any>

function chatSessionKey(projectId: string) {
  return `${LAPER_CHAT_SESSION_META_PREFIX}${projectId}`
}

export function loadBoundChatSessionId(projectId: string): string | null {
  const raw = getAppMeta(chatSessionKey(projectId))
  if (!raw?.trim()) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed.session_id ? String(parsed.session_id) : null
  } catch {
    return raw.trim() || null
  }
}

export function bindChatSessionId(projectId: string, sessionId: string) {
  setAppMeta(chatSessionKey(projectId), JSON.stringify({
    project_id: projectId,
    session_id: sessionId,
    updated_at: new Date().toISOString(),
  }))
}

async function ensureChatSession(projectId: string, sessionId?: string | null) {
  if (sessionId?.trim()) {
    bindChatSessionId(projectId, sessionId.trim())
    return sessionId.trim()
  }
  const bound = loadBoundChatSessionId(projectId)
  if (bound) return bound
  const created = await createLaperChatSession(projectId)
  const id = created?.session?.id
  if (!id) throw new Error('创建对话会话失败')
  bindChatSessionId(projectId, id)
  return id
}

function collectToolCalls(events: StreamEvent[]) {
  return events
    .filter((e) => e.type === 'tool-input-available' && e.toolCallId && e.toolName)
    .map((e) => ({
      toolCallId: String(e.toolCallId),
      toolName: String(e.toolName),
      input: e.input ?? {},
    }))
}

function finishReason(events: StreamEvent[]) {
  const finish = [...events].reverse().find((e) => e.type === 'finish')
  return finish?.finishReason ? String(finish.finishReason) : ''
}

function startMessageId(events: StreamEvent[]) {
  const start = events.find((e) => e.type === 'start' && e.messageId)
  return start?.messageId ? String(start.messageId) : randomUUID()
}

function extractReasoningFromEvents(events: StreamEvent[]) {
  let reasoning = ''
  for (const event of events) {
    if (event.type === 'reasoning-delta' && typeof event.delta === 'string') {
      reasoning += event.delta
      continue
    }
    if (event.type === 'reasoning' && typeof event.text === 'string') {
      reasoning += event.text
      continue
    }
    // 部分实现把 reasoning 放在 parts / data
    if (event.type === 'reasoning-part' && typeof event.delta === 'string') {
      reasoning += event.delta
    }
  }
  return reasoning.trim()
}

/** 边收上游 SSE，边把 text-delta 推给前端；整轮结束后再返回全部事件。 */
async function consumeChatStream(
  res: Response,
  onDelta?: (text: string) => void,
): Promise<{ events: StreamEvent[]; text: string; reasoning: string }> {
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let message = `chat 请求失败 (${res.status})`
    try {
      const json = JSON.parse(text)
      message = json?.message || json?.dev_message || json?.code || message
    } catch {
      if (text) message = text.slice(0, 200)
    }
    throw new Error(message)
  }
  if (!res.body) throw new Error('chat 响应体为空')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const events: StreamEvent[] = []
  let text = ''
  let reasoning = ''

  const handleLine = (line: string) => {
    if (!line.startsWith('data: ')) return
    const raw = line.slice(6).trim()
    if (!raw || raw === '[DONE]') return
    let event: StreamEvent
    try {
      event = JSON.parse(raw)
    } catch {
      return
    }
    events.push(event)
    if (event.type === 'text-delta' && typeof event.delta === 'string' && event.delta) {
      text += event.delta
      onDelta?.(event.delta)
    }
    if (event.type === 'reasoning-delta' && typeof event.delta === 'string' && event.delta) {
      reasoning += event.delta
    }
    if (event.type === 'reasoning' && typeof event.text === 'string' && event.text) {
      reasoning += event.text
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let nl = buffer.indexOf('\n')
    while (nl >= 0) {
      const line = buffer.slice(0, nl).replace(/\r$/, '')
      buffer = buffer.slice(nl + 1)
      handleLine(line)
      nl = buffer.indexOf('\n')
    }
  }
  if (buffer.trim()) handleLine(buffer.replace(/\r$/, ''))
  if (!reasoning) reasoning = extractReasoningFromEvents(events)
  return { events, text, reasoning }
}

function episodeScriptText(runtime: Awaited<ReturnType<typeof getLaperDocRuntime>>, episodeId?: string | null) {
  try {
    const payload = scriptPayloadFromRuntime(runtime)
    const id = episodeId || runtime.activeEpisodeId || payload.active_episode_id
    const ep = payload.episodes.find((e) => e.id === id) || payload.episodes[0]
    return {
      episode_id: ep?.id || id || null,
      text: ep?.script_text || '',
    }
  } catch {
    return { episode_id: episodeId || runtime.activeEpisodeId || null, text: '' }
  }
}

function agentKindFromProject(detail: any) {
  const type = String(detail?.type || 'script').toLowerCase()
  if (type.includes('cinema')) return 'cinema'
  return 'script'
}

function episodeBodyFields(runtime: Awaited<ReturnType<typeof getLaperDocRuntime>>, episodeId?: string | null) {
  const episodes = listEpisodeMaps(runtime)
  if (!episodes.length) return {}
  const preferred = episodeId && episodes.some((e) => e.id === episodeId)
    ? episodeId
    : (runtime.activeEpisodeId && episodes.some((e) => e.id === runtime.activeEpisodeId)
      ? runtime.activeEpisodeId
      : episodes[0].id)
  const idx = episodes.findIndex((e) => e.id === preferred)
  const ep = episodes[idx]
  const body: Record<string, unknown> = { episode_id: ep.id }
  if (episodes.length > 1) {
    body.episode_index = idx + 1
    body.episode_total = episodes.length
    if (ep.title && ep.title !== 'Episode 1') body.episode_title = ep.title
  }
  return body
}

function firstNodeText(runtime: Awaited<ReturnType<typeof getLaperDocRuntime>>, episodeId: string, nodeIds?: string[]) {
  const ep = findEpisode(runtime, episodeId)
  if (!ep) return ''
  const children = getPlateChildren(ep.map)
  if (!children || typeof children.length !== 'number') return ''
  const want = Array.isArray(nodeIds) && nodeIds.length ? new Set(nodeIds.map(String)) : null
  for (let i = 0; i < children.length; i++) {
    const node = children.get(i)
    const id = nodeIdOf(node)
    if (want && !want.has(id)) continue
    const text = nodeTextOf(node).trim()
    if (text) return text.slice(0, 80)
    if (want) break
  }
  return ''
}

/** 推给前端的剧本同步包：带焦点集/锚点，方便左侧正文跟着跳转 */
function buildScriptSyncPayload(
  runtime: Awaited<ReturnType<typeof getLaperDocRuntime>>,
  toolName: string,
  output: any,
) {
  const base = scriptPayloadFromRuntime(runtime)
  const focusEpisodeId = String(
    output?.episode_id
    || runtime.activeEpisodeId
    || base.active_episode_id
    || '',
  ) || null

  if (focusEpisodeId) runtime.activeEpisodeId = focusEpisodeId

  const changedIds = Array.isArray(output?.changed_ids)
    ? output.changed_ids.map((x: any) => String(x))
    : []

  let anchorText = ''
  if (focusEpisodeId && changedIds.length) {
    anchorText = firstNodeText(runtime, focusEpisodeId, changedIds)
  }
  if (!anchorText && typeof output?.title === 'string') {
    anchorText = String(output.title).trim()
  }
  if (!anchorText && Array.isArray(output?.replacement) && output.replacement[0]) {
    anchorText = String(output.replacement[0]?.text || output.replacement[0]?.children || '').trim().slice(0, 80)
  }
  if (!anchorText && Array.isArray(output?.nodes) && output.nodes[0]) {
    anchorText = String(output.nodes[0]?.text || output.nodes[0]?.children || '').trim().slice(0, 80)
  }

  let focusView: 'script' | 'outline' | 'episodes' = 'script'
  if (toolName === 'edit_entity' && String(output?.entity_type || '') === 'outline') {
    focusView = 'outline'
    if (focusEpisodeId) {
      const ep = base.episodes.find((e) => e.id === focusEpisodeId)
      const outline = ep?.outline || ''
      if (outline) anchorText = outline.slice(0, 40)
    }
  } else if (toolName === 'edit_episode' || toolName === 'switch_episode') {
    focusView = 'episodes'
  }

  return {
    ...base,
    active_episode_id: focusEpisodeId || base.active_episode_id,
    focus_episode_id: focusEpisodeId,
    focus_view: focusView,
    anchor_text: anchorText,
    changed_ids: changedIds,
    tool_name: toolName,
    source: 'working',
  }
}

export async function runLaperScriptChat(opts: {
  projectId: string
  message: string
  sessionId?: string | null
  episodeId?: string | null
  signal?: AbortSignal
  handlers?: LaperChatStreamHandlers
}) {
  const detail = await getLaperProjectDetail(opts.projectId)
  const agentKind = agentKindFromProject(detail)
  const sessionId = await ensureChatSession(opts.projectId, opts.sessionId)
  const runtime = await getLaperDocRuntime(opts.projectId)
  if (opts.episodeId) runtime.activeEpisodeId = opts.episodeId

  const handlers = opts.handlers || {}
  let assistantText = ''
  let assistantReasoning = ''
  let mutated = false
  const toolsUsed: string[] = []
  const archiveRounds: Array<{
    round: number
    finish_reason?: string
    text?: string
    reasoning?: string
    tools?: Array<{ name: string; tool_call_id?: string; input?: unknown; output?: unknown; mutated?: boolean; ok?: boolean }>
  }> = []
  const maxRounds = 10

  const beforeScript = episodeScriptText(runtime, runtime.activeEpisodeId)

  let messages: any[] = [{
    id: randomUUID(),
    role: 'user',
    parts: [{ type: 'text', text: String(opts.message || '').trim() }],
  }]

  for (let round = 0; round < maxRounds; round++) {
    if (opts.signal?.aborted) throw new Error('已取消')
    handlers.onStatus?.(`对话轮次 ${round + 1}`)

    const body = {
      messages,
      session_id: sessionId,
      project_id: opts.projectId,
      agent_kind: agentKind,
      ...episodeBodyFields(runtime, runtime.activeEpisodeId),
    }

    const res = await streamLaperChat(body, opts.signal)
    const { events, text, reasoning } = await consumeChatStream(res, (delta) => {
      handlers.onDelta?.(delta)
    })
    if (text) assistantText += text
    if (reasoning) assistantReasoning += (assistantReasoning ? '\n' : '') + reasoning

    const toolCalls = collectToolCalls(events)
    const messageId = startMessageId(events)
    const reason = finishReason(events)
    const roundTools: Array<{ name: string; tool_call_id?: string; input?: unknown; output?: unknown; mutated?: boolean; ok?: boolean }> = []

    // 上游有时带 tool-input-available 却给 finishReason=stop；只要有工具调用就继续执行
    if (!toolCalls.length) {
      archiveRounds.push({
        round: round + 1,
        finish_reason: reason || undefined,
        text: text || undefined,
        reasoning: reasoning || undefined,
        tools: [],
      })
      break
    }

    const parts: any[] = []
    for (const tc of toolCalls) {
      handlers.onTool?.(tc.toolName, 'start')
      if (!toolsUsed.includes(tc.toolName)) toolsUsed.push(tc.toolName)
      let result: { output: any; mutated: boolean }
      try {
        result = await executeLaperClientTool(runtime, tc.toolName, tc.input)
      } catch (err) {
        result = {
          output: {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          },
          mutated: false,
        }
      }
      const shouldSyncUi = result.mutated || tc.toolName === 'switch_episode'
      if (result.mutated) mutated = true
      if (shouldSyncUi) {
        try {
          handlers.onScript?.(buildScriptSyncPayload(runtime, tc.toolName, result.output))
        } catch (err) {
          console.error('[script-master] onScript failed', err)
        }
      }
      handlers.onTool?.(tc.toolName, 'done')
      roundTools.push({
        name: tc.toolName,
        tool_call_id: tc.toolCallId,
        input: tc.input ?? {},
        output: result.output,
        mutated: !!result.mutated,
        ok: result.output?.ok !== false,
      })
      parts.push({
        type: `tool-${tc.toolName}`,
        toolCallId: tc.toolCallId,
        state: 'output-available',
        input: tc.input ?? {},
        output: result.output,
      })
    }

    archiveRounds.push({
      round: round + 1,
      finish_reason: reason || 'tool-calls',
      text: text || undefined,
      reasoning: reasoning || undefined,
      tools: roundTools,
    })

    // continue with tool results as last message only (Laper transport contract)
    messages = [{
      id: messageId,
      role: 'assistant',
      parts,
    }]
  }

  const afterScript = episodeScriptText(runtime, runtime.activeEpisodeId || beforeScript.episode_id)
  const scriptDiff = buildScriptDiff({
    episodeId: afterScript.episode_id || beforeScript.episode_id,
    beforeText: beforeScript.text,
    afterText: afterScript.text,
  })

  try {
    appendChatArchiveTurn({
      project_id: opts.projectId,
      session_id: sessionId,
      agent_kind: agentKind,
      episode_id: afterScript.episode_id || beforeScript.episode_id,
      source: 'live_chat',
      user: { text: String(opts.message || '').trim() },
      assistant: {
        text: assistantText.trim(),
        ...(assistantReasoning.trim() ? { reasoning: assistantReasoning.trim() } : {}),
      },
      rounds: archiveRounds,
      tools_used: toolsUsed,
      mutated,
      script_diff: scriptDiff as any,
    })
  } catch (err) {
    console.error('[script-master] archive turn failed', err)
  }

  const script = mutated
    ? buildScriptSyncPayload(runtime, 'edit_script', { episode_id: runtime.activeEpisodeId })
    : scriptPayloadFromRuntime(runtime)
  return {
    session_id: sessionId,
    agent_kind: agentKind,
    text: assistantText.trim(),
    tools: toolsUsed,
    mutated,
    script,
    project: detail,
    archived: true,
  }
}
