import fs from 'node:fs'

const session = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))
const access = session.access_token
const PUB = 'sb_publishable_G-hgQv2i1HoWic3GSdDq6Q_yDfDu_1C'
const API = 'https://api.laper.ai/api/v1'
const CHAT = 'https://chat.laper.ai'
const projectId = '4a51ea1d-0863-4e4e-8708-a4abae9772f6'

async function api(path, body = {}) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access}`,
      'Content-Type': 'application/json',
      apikey: PUB,
    },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = text }
  return { status: res.status, json }
}

// create chat session
const created = await api('chat-sessions/create', { project_id: projectId })
console.log('create session', JSON.stringify(created).slice(0, 800))
const sessionId = created.json?.data?.session?.id || created.json?.data?.id || created.json?.session?.id
console.log('sessionId', sessionId)

if (!sessionId) process.exit(1)

// try chat once with a simple message - see stream format / tool calls
const body = {
  messages: [{
    id: crypto.randomUUID(),
    role: 'user',
    parts: [{ type: 'text', text: '先列出当前项目的分集，不要改剧本。' }],
  }],
  session_id: sessionId,
  project_id: projectId,
  agent_kind: 'screenplay',
}

const res = await fetch(`${CHAT}/v1/chat`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${access}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(body),
})
console.log('chat status', res.status, res.headers.get('content-type'))
const buf = Buffer.from(await res.arrayBuffer())
console.log('chat body len', buf.length)
console.log(buf.toString('utf8').slice(0, 4000))
