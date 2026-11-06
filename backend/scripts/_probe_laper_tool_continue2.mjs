import fs from 'node:fs'
import { LoroDoc } from 'loro-crdt'

const session = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))
const access = session.access_token
const API = 'https://api.laper.ai/api/v1'
const CHAT = 'https://chat.laper.ai'
const LORO = 'https://lorosync.laper.ai'
const projectId = '4a51ea1d-0863-4e4e-8708-a4abae9772f6'

async function api(path, body = {}) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}

async function chat(body) {
  const res = await fetch(`${CHAT}/v1/chat`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  })
  const text = await res.text()
  return { status: res.status, text }
}

function parseStream(text) {
  const events = []
  for (const line of text.split('\n')) {
    if (!line.startsWith('data: ')) continue
    const raw = line.slice(6).trim()
    if (raw === '[DONE]') continue
    try { events.push(JSON.parse(raw)) } catch {}
  }
  return events
}

const snapRes = await fetch(`${LORO}/api/v1/loro/snapshot`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ project_id: projectId }),
  signal: AbortSignal.timeout(60000),
})
const snapJson = await snapRes.json()
const doc = new LoroDoc()
doc.import(Buffer.from(snapJson.snapshot, 'base64'))
const json = doc.toJSON()
const episodes = (json.episodes || []).map((ep, i) => ({
  episode_id: ep.id,
  episode_index: i + 1,
  episode_title: ep.title || `第${i + 1}集`,
  outline_excerpt: String(ep.storyOutline || '').slice(0, 120),
  is_current: i === 0,
}))

const created = await api('chat-sessions/create', { project_id: projectId })
const sessionId = created.data.session.id

const round1 = await chat({
  messages: [{
    id: crypto.randomUUID(),
    role: 'user',
    parts: [{ type: 'text', text: '用一句话告诉我第1集标题，先 list_episodes。' }],
  }],
  session_id: sessionId,
  project_id: projectId,
  agent_kind: 'script',
  episode_id: episodes[0].episode_id,
})
const ev1 = parseStream(round1.text)
const toolCalls = ev1.filter((e) => e.type === 'tool-input-available')
const start = ev1.find((e) => e.type === 'start')
console.log('r1 tools', toolCalls.map((t) => t.toolName), 'msg', start?.messageId)

const variants = [
  {
    name: 'assistant tool parts',
    messages: [{
      id: start.messageId,
      role: 'assistant',
      parts: toolCalls.map((tc) => ({
        type: `tool-${tc.toolName}`,
        toolCallId: tc.toolCallId,
        state: 'output-available',
        input: tc.input ?? {},
        output: { ok: true, episodes: episodes.slice(0, 5), total: episodes.length },
      })),
    }],
  },
  {
    name: 'with trigger',
    messages: [{
      id: start.messageId,
      role: 'assistant',
      parts: toolCalls.map((tc) => ({
        type: `tool-${tc.toolName}`,
        toolCallId: tc.toolCallId,
        state: 'output-available',
        input: tc.input ?? {},
        output: { ok: true, episodes: episodes.slice(0, 5), total: episodes.length },
      })),
    }],
    trigger: 'submit-message',
    messageId: start.messageId,
  },
]

for (const v of variants) {
  try {
    const body = {
      messages: v.messages,
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'script',
      episode_id: episodes[0].episode_id,
      ...(v.trigger ? { trigger: v.trigger, messageId: v.messageId } : {}),
    }
    const r = await chat(body)
    console.log('\n==', v.name, r.status, r.text.length)
    console.log(r.text.slice(0, 1500))
    if (r.status === 200 && r.text.includes('text-delta')) break
  } catch (e) {
    console.log(v.name, 'ERR', e.message)
  }
}
