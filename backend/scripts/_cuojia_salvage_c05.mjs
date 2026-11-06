const fs = await import('fs')
const path = await import('path')

const API = 'http://localhost:5679/api/v1'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function api(token, method, p, body) {
  const headers = {}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(API + p, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || (json.code && json.code >= 400)) throw new Error((json.message || res.status) + ' ' + p)
  return json.data ?? json
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
let row = null
for (let i = 0; i < 90; i++) {
  row = await api(token, 'GET', '/images/1004')
  console.log('poll', row.status, row.local_path || row.image_url || '')
  if (row.status === 'completed' || row.status === 'failed') break
  await sleep(4000)
}
if (row.status !== 'completed') {
  console.log('C05 not ready', row.status, row.error_msg || row.errorMsg)
  process.exit(0)
}

const att = await api(token, 'POST', '/images/1004/attach', {
  entity_type: 'character',
  drama_id: 15,
  create_entity: { name: '许非墨', description: '青年官员常服', appearance: '青年官员常服' },
  group_id: 'C05',
  group_label: '青年官员常服',
  set_as_default: true,
})
console.log('attached', att.entity_id, att.group_label)

const rel = String(row.local_path || '').replace(/^\/+/, '')
const src = path.join('c:/Users/zzyun/Projects/huobao-drama/data', rel)
const dest = 'C:/lingjing/错嫁有喜/3d资产/人物/许非墨·青年官员常服.jpg'
fs.mkdirSync('C:/lingjing/错嫁有喜/3d资产/人物', { recursive: true })
if (fs.existsSync(src)) {
  fs.copyFileSync(src, dest)
  console.log('copied', dest)
}

const statePath = 'c:/Users/zzyun/Projects/huobao-drama/data/tmp/cuojia-3d-gen-state.json'
const st = JSON.parse(fs.readFileSync(statePath, 'utf8'))
st.items.C05 = {
  status: 'ok',
  image_id: 1004,
  path: row.local_path || row.image_url,
  copied: dest,
  entity_name: '许非墨',
  group_label: '青年官员常服',
}
fs.writeFileSync(statePath, JSON.stringify(st, null, 2))
console.log('state saved')
