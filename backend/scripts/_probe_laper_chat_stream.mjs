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

const detail = await api('projects/detail', { project_id: projectId })
console.log('project type', detail?.data?.type, detail?.data?.title)

const created = await api('chat-sessions/create', { project_id: projectId })
const sessionId = created.data.session.id

// get episodes from snapshot via our existing path? quick list via mirror not available.
// Ask to list episodes - expect tool-call for list_episodes
const body = {
  messages: [{
    id: crypto.randomUUID(),
    role: 'user',
    parts: [{ type: 'text', text: '请调用工具列出所有分集，不要改剧本。' }],
  }],
  session_id: sessionId,
  project_id: projectId,
  agent_kind: 'script',
}

const res = await fetch(`${CHAT}/v1/chat`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
console.log('status', res.status, res.headers.get('content-type'))
const text = await res.text()
fs.writeFileSync(`${process.env.TEMP}/laper-chat-stream.txt`, text)
console.log('len', text.length)
console.log(text.slice(0, 6000))
