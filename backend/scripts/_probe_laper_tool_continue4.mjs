import fs from 'node:fs'
import { LoroDoc } from 'loro-crdt'
import { setTimeout as sleep } from 'node:timers/promises'

const session = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))
const access = session.access_token
const API = 'https://api.laper.ai/api/v1'
const CHAT = 'https://chat.laper.ai'
const LORO = 'https://lorosync.laper.ai'
const projectId = '4a51ea1d-0863-4e4e-8708-a4abae9772f6'

async function fetchRetry(url, opts = {}, retries = 4) {
  let last
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(120000) })
      return res
    } catch (e) {
      last = e
      console.log('retry', i + 1, url.slice(0, 40), e.cause?.code || e.message)
      await sleep(1500 * (i + 1))
    }
  }
  throw last
}

async function api(path, body = {}) {
  const res = await fetchRetry(`${API}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}

async function chat(body) {
  const res = await fetchRetry(`${CHAT}/v1/chat`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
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

const snapRes = await fetchRetry(`${LORO}/api/v1/loro/snapshot`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ project_id: projectId }),
})
const snapJson = await snapRes.json()
const doc = new LoroDoc()
doc.import(Buffer.from(snapJson.snapshot, 'base64'))
const json = doc.toJSON()
const episodes = (json.episodes || []).map((ep, i) => ({
  episode_id: ep.id,
  episode_index: i + 1,
  episode_title: ep.title || `第${i + 1}集`,
  outline_excerpt: String(ep.storyOutline || '').slice(0, 80),
  is_current: i === 0,
}))

const created = await api('chat-sessions/create', { project_id: projectId })
const sessionId = created.data.session.id
console.log('session', sessionId)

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
console.log('r1', round1.status, toolCalls.map((t) => t.toolName), start?.messageId)

const round2 = await chat({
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
  session_id: sessionId,
  project_id: projectId,
  agent_kind: 'script',
  episode_id: episodes[0].episode_id,
})
console.log('r2', round2.status, round2.text.length)
fs.writeFileSync(`${process.env.TEMP}/laper-chat-round2.txt`, round2.text)
console.log(round2.text.slice(0, 3000))
