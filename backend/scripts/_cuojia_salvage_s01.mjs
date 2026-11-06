import fs from 'fs'
import path from 'path'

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
  if (!res.ok || (json.code && json.code >= 400)) throw new Error(json.message || res.status)
  return json.data ?? json
}

const login = await api(null, 'POST', '/auth/login', { username: 'admin', password: 'admin123' })
const token = login.token
let row
for (let i = 0; i < 90; i++) {
  row = await api(token, 'GET', '/images/1077')
  console.log('poll', row.status, row.local_path || '')
  if (row.status === 'completed' || row.status === 'failed') break
  await sleep(4000)
}
if (row.status !== 'completed') {
  console.log('S01 not ready', row.status, row.error_msg || row.errorMsg)
  process.exit(0)
}
await api(token, 'POST', '/images/1077/attach', {
  entity_type: 'scene',
  drama_id: 15,
  create_entity: { name: '许家后院', location: '许家后院', time: '白日', description: '主视角' },
  group_id: 'S01',
  group_label: '主视角',
  set_as_default: true,
})
const rel = String(row.local_path || '').replace(/^\/+/, '')
const src = path.join('c:/Users/zzyun/Projects/huobao-drama/data', rel)
const dest = 'C:/lingjing/错嫁有喜/3d资产/场景/许家后院·白日.jpg'
fs.mkdirSync(path.dirname(dest), { recursive: true })
if (fs.existsSync(src)) fs.copyFileSync(src, dest)
const statePath = 'c:/Users/zzyun/Projects/huobao-drama/data/tmp/cuojia-3d-gen-state.json'
const st = JSON.parse(fs.readFileSync(statePath, 'utf8'))
st.items.S01 = {
  status: 'ok',
  image_id: 1077,
  path: row.local_path,
  copied: dest,
  entity_name: '许家后院',
  group_label: '主视角',
}
fs.writeFileSync(statePath, JSON.stringify(st, null, 2))
console.log('S01 salvaged', dest)
