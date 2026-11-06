/**
 * 编剧大师对话轨迹归档（训练数据用）：
 * - 大内容写 JSONL 文件，不进 SQLite
 * - SQLite 只记会话索引（路径、条数、字节）
 */
import fs from 'fs'
import path from 'path'
import { createHash, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'url'
import { sqlite } from '../db/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_ROOT = process.env.STORAGE_PATH || path.resolve(__dirname, '../../../data/static')
const ROOT_DIR = path.join(STORAGE_ROOT, 'script-master')

export type ChatArchiveToolRecord = {
  name: string
  tool_call_id?: string
  input?: unknown
  output?: unknown
  mutated?: boolean
  ok?: boolean
}

export type ChatArchiveRound = {
  round: number
  finish_reason?: string
  text?: string
  reasoning?: string
  tools?: ChatArchiveToolRecord[]
}

export type ChatArchiveTurn = {
  v: 1
  id: string
  ts: string
  project_id: string
  session_id: string
  agent_kind?: string
  episode_id?: string | null
  source: 'live_chat' | 'remote_history'
  user: { text: string }
  assistant: { text: string; reasoning?: string }
  rounds?: ChatArchiveRound[]
  tools_used?: string[]
  mutated?: boolean
  script_diff?: {
    episode_id?: string | null
    before_sha256?: string
    after_sha256?: string
    before_text?: string
    after_text?: string
    before_len?: number
    after_len?: number
  } | null
}

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS script_master_chat_sessions (
    project_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    turn_count INTEGER NOT NULL DEFAULT 0,
    file_bytes INTEGER NOT NULL DEFAULT 0,
    last_turn_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (project_id, session_id)
  );
`)
sqlite.exec(`CREATE INDEX IF NOT EXISTS idx_sm_chat_sessions_project ON script_master_chat_sessions(project_id, last_turn_at)`)

function nowIso() {
  return new Date().toISOString()
}

function chatDir(projectId: string, sessionId: string) {
  return path.join(ROOT_DIR, projectId, 'chats', sessionId)
}

function turnsPath(projectId: string, sessionId: string) {
  return path.join(chatDir(projectId, sessionId), 'turns.jsonl')
}

export function sha256Text(text: string) {
  return createHash('sha256').update(String(text || ''), 'utf8').digest('hex')
}

/** 剧本正文截断：训练够用，避免单行 JSONL 过大 */
export function clipScriptText(text: string, maxChars = 120_000) {
  const s = String(text || '')
  if (s.length <= maxChars) return s
  return `${s.slice(0, maxChars)}\n/*...truncated ${s.length - maxChars} chars...*/`
}

export function buildScriptDiff(opts: {
  episodeId?: string | null
  beforeText?: string | null
  afterText?: string | null
}) {
  const before = String(opts.beforeText || '')
  const after = String(opts.afterText || '')
  if (!before && !after) return null
  if (before === after) {
    return {
      episode_id: opts.episodeId || null,
      before_sha256: sha256Text(before),
      after_sha256: sha256Text(after),
      before_len: before.length,
      after_len: after.length,
      changed: false as const,
    }
  }
  return {
    episode_id: opts.episodeId || null,
    before_sha256: sha256Text(before),
    after_sha256: sha256Text(after),
    before_len: before.length,
    after_len: after.length,
    before_text: clipScriptText(before),
    after_text: clipScriptText(after),
    changed: true as const,
  }
}

function touchSessionIndex(projectId: string, sessionId: string, fileBytes: number, turnDelta = 1) {
  const ts = nowIso()
  const existing = sqlite.prepare(
    'SELECT turn_count FROM script_master_chat_sessions WHERE project_id = ? AND session_id = ?',
  ).get(projectId, sessionId) as { turn_count: number } | undefined

  if (!existing) {
    sqlite.prepare(`
      INSERT INTO script_master_chat_sessions (
        project_id, session_id, turn_count, file_bytes, last_turn_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(projectId, sessionId, Math.max(1, turnDelta), fileBytes, ts, ts, ts)
    return
  }
  sqlite.prepare(`
    UPDATE script_master_chat_sessions SET
      turn_count = turn_count + ?,
      file_bytes = ?,
      last_turn_at = ?,
      updated_at = ?
    WHERE project_id = ? AND session_id = ?
  `).run(turnDelta, fileBytes, ts, ts, projectId, sessionId)
}

export function appendChatArchiveTurn(turn: Omit<ChatArchiveTurn, 'v' | 'id' | 'ts'> & { id?: string; ts?: string }) {
  const projectId = String(turn.project_id || '').trim()
  const sessionId = String(turn.session_id || '').trim()
  if (!projectId || !sessionId) throw new Error('archive 需要 project_id / session_id')

  const record: ChatArchiveTurn = {
    v: 1,
    id: turn.id || randomUUID(),
    ts: turn.ts || nowIso(),
    project_id: projectId,
    session_id: sessionId,
    agent_kind: turn.agent_kind,
    episode_id: turn.episode_id ?? null,
    source: turn.source || 'live_chat',
    user: { text: String(turn.user?.text || '') },
    assistant: {
      text: String(turn.assistant?.text || ''),
      ...(turn.assistant?.reasoning ? { reasoning: String(turn.assistant.reasoning) } : {}),
    },
    rounds: turn.rounds || [],
    tools_used: turn.tools_used || [],
    mutated: !!turn.mutated,
    script_diff: turn.script_diff || null,
  }

  const dir = chatDir(projectId, sessionId)
  fs.mkdirSync(dir, { recursive: true })
  const file = turnsPath(projectId, sessionId)
  fs.appendFileSync(file, `${JSON.stringify(record)}\n`, 'utf8')
  const st = fs.statSync(file)
  touchSessionIndex(projectId, sessionId, st.size, 1)
  return record
}

export function listChatArchiveSessions(projectId?: string) {
  if (projectId) {
    return sqlite.prepare(`
      SELECT * FROM script_master_chat_sessions
      WHERE project_id = ?
      ORDER BY COALESCE(last_turn_at, updated_at) DESC
    `).all(projectId) as any[]
  }
  return sqlite.prepare(`
    SELECT * FROM script_master_chat_sessions
    ORDER BY COALESCE(last_turn_at, updated_at) DESC
  `).all() as any[]
}

export function readChatArchiveTurns(projectId: string, sessionId: string, limit = 500): ChatArchiveTurn[] {
  const file = turnsPath(projectId, sessionId)
  if (!fs.existsSync(file)) return []
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean)
  const slice = lines.slice(Math.max(0, lines.length - limit))
  const out: ChatArchiveTurn[] = []
  for (const line of slice) {
    try { out.push(JSON.parse(line)) } catch { /* skip bad line */ }
  }
  return out
}

/** 导出 JSONL 文本（可直接做 SFT / tool-calling 语料） */
export function exportChatArchiveJsonl(opts: { projectId?: string; sessionId?: string; limitPerSession?: number } = {}) {
  const sessions = listChatArchiveSessions(opts.projectId)
  const filtered = opts.sessionId
    ? sessions.filter((s) => s.session_id === opts.sessionId)
    : sessions
  const chunks: string[] = []
  let turns = 0
  for (const s of filtered) {
    const rows = readChatArchiveTurns(s.project_id, s.session_id, opts.limitPerSession || 5000)
    for (const row of rows) {
      chunks.push(JSON.stringify(row))
      turns += 1
    }
  }
  return {
    turns,
    sessions: filtered.length,
    jsonl: chunks.join('\n') + (chunks.length ? '\n' : ''),
  }
}

export function getChatArchiveStats() {
  const sessions = listChatArchiveSessions()
  let fileBytes = 0
  let turnCount = 0
  for (const s of sessions) {
    fileBytes += Number(s.file_bytes) || 0
    turnCount += Number(s.turn_count) || 0
  }
  return {
    session_count: sessions.length,
    turn_count: turnCount,
    files_bytes: fileBytes,
    files_bytes_human: formatBytes(fileBytes),
    root: 'static/script-master/<project>/chats',
    policy: 'jsonl files; sqlite index only',
  }
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

/**
 * 把远端历史消息粗归档（无思考链）；用于补齐旧会话。
 * 已存在同 session 的本地 turns 时默认跳过，避免重复灌入。
 */
export function importRemoteHistoryMessages(opts: {
  projectId: string
  sessionId: string
  messages: Array<{ role?: string; content?: unknown; created_at?: string; id?: string }>
  force?: boolean
}) {
  const file = turnsPath(opts.projectId, opts.sessionId)
  if (!opts.force && fs.existsSync(file) && fs.statSync(file).size > 0) {
    return { imported: 0, skipped: true }
  }

  const normalized: Array<{ role: string; text: string; reasoning?: string; tools?: ChatArchiveToolRecord[]; created_at?: string; id?: string }> = []
  for (const msg of opts.messages || []) {
    const role = String(msg.role || '')
    if (role !== 'user' && role !== 'assistant') continue
    let text = ''
    let reasoning = ''
    const tools: ChatArchiveToolRecord[] = []
    const content = msg.content
    if (typeof content === 'string') text = content
    else if (Array.isArray(content)) {
      for (const part of content) {
        if (!part || typeof part !== 'object') continue
        const p = part as any
        if (p.type === 'text' && typeof p.text === 'string') text += p.text
        if (p.type === 'reasoning' && typeof p.text === 'string') reasoning += p.text
        if (p.type === 'tool-invocation' && p.toolInvocation) {
          tools.push({
            name: String(p.toolInvocation.toolName || 'tool'),
            tool_call_id: p.toolInvocation.toolCallId ? String(p.toolInvocation.toolCallId) : undefined,
            input: p.toolInvocation.args,
            output: p.toolInvocation.result,
            ok: p.toolInvocation.state === 'result' || p.toolInvocation.result?.ok !== false,
          })
        }
      }
    }
    normalized.push({
      role,
      text: text.trim(),
      reasoning: reasoning.trim() || undefined,
      tools,
      created_at: msg.created_at ? String(msg.created_at) : undefined,
      id: msg.id ? String(msg.id) : undefined,
    })
  }

  let imported = 0
  for (let i = 0; i < normalized.length; i++) {
    const cur = normalized[i]
    if (cur.role !== 'user') continue
    const next = normalized[i + 1]
    const assistant = next && next.role === 'assistant' ? next : null
    appendChatArchiveTurn({
      id: cur.id || randomUUID(),
      ts: cur.created_at || nowIso(),
      project_id: opts.projectId,
      session_id: opts.sessionId,
      source: 'remote_history',
      user: { text: cur.text },
      assistant: {
        text: assistant?.text || '',
        ...(assistant?.reasoning ? { reasoning: assistant.reasoning } : {}),
      },
      rounds: assistant ? [{
        round: 1,
        text: assistant.text,
        reasoning: assistant.reasoning,
        tools: assistant.tools || [],
      }] : [],
      tools_used: (assistant?.tools || []).map((t) => t.name),
      mutated: (assistant?.tools || []).some((t) => /edit_/.test(t.name)),
    })
    imported += 1
    if (assistant) i += 1
  }
  return { imported, skipped: false }
}
