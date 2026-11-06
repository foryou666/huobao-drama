import fs from 'node:fs'

const session = JSON.parse(fs.readFileSync(`${process.env.TEMP}/laper-auth-token.json`, 'utf8'))
const access = session.access_token
const API = 'https://api.laper.ai/api/v1'
const CHAT = 'https://chat.laper.ai'
const projectId = '4a51ea1d-0863-4e4e-8708-a4abae9772f6'

async function api(path, body = {}) {
  const res = await fetch(`${API}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  return res.json()
}

const created = await api('chat-sessions/create', { project_id: projectId })
const sessionId = created.data.session.id

const variants = [
  {
    name: 'parts+text',
    body: {
      id: crypto.randomUUID(),
      messages: [{
        id: crypto.randomUUID(),
        role: 'user',
        parts: [{ type: 'text', text: '你好，列出分集' }],
      }],
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'screenplay',
    },
  },
  {
    name: 'content string',
    body: {
      messages: [{ role: 'user', content: '你好，列出分集' }],
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'screenplay',
    },
  },
  {
    name: 'ui message content parts',
    body: {
      messages: [{
        id: crypto.randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: '你好，列出分集' }],
      }],
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'screenplay',
    },
  },
  {
    name: 'agent cinema',
    body: {
      messages: [{
        id: crypto.randomUUID(),
        role: 'user',
        parts: [{ type: 'text', text: '你好' }],
      }],
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'cinema',
    },
  },
  {
    name: 'with episode_id',
    body: {
      messages: [{
        id: crypto.randomUUID(),
        role: 'user',
        parts: [{ type: 'text', text: '你好' }],
      }],
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'screenplay',
      episode_id: 'dummy',
    },
  },
  {
    name: 'trigger submit',
    body: {
      id: sessionId,
      trigger: 'submit-message',
      messages: [{
        id: crypto.randomUUID(),
        role: 'user',
        parts: [{ type: 'text', text: '你好' }],
      }],
      session_id: sessionId,
      project_id: projectId,
      agent_kind: 'screenplay',
    },
  },
]

for (const v of variants) {
  const res = await fetch(`${CHAT}/v1/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(v.body),
  })
  const text = await res.text()
  console.log('\n==', v.name, res.status, '==')
  console.log(text.slice(0, 500))
}
