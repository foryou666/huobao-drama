import fs from 'node:fs'

const session = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))
const access = session.access_token
const API = 'https://api.laper.ai/api/v1'
const CHAT = 'https://chat.laper.ai'
const projectId = '4a51ea1d-0863-4e4e-8708-a4abae9772f6'

async function api(path, body = {}) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}

const created = await api('chat-sessions/create', { project_id: projectId })
const sessionId = created.data.session.id

const kinds = [
  'cinema',
  'screenplay',
  'script',
  'asian_script',
  'short_drama',
  'drama',
  'writer',
  'default',
  '',
  null,
]

for (const kind of kinds) {
  const body = {
    messages: [{
      id: crypto.randomUUID(),
      role: 'user',
      parts: [{ type: 'text', text: '只回复：收到' }],
    }],
    session_id: sessionId,
    project_id: projectId,
  }
  if (kind !== null) body.agent_kind = kind
  const res = await fetch(`${CHAT}/v1/chat`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  console.log(String(kind), res.status, text.slice(0, 120).replace(/\n/g, ' '))
}
