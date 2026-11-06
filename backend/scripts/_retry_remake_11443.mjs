/**
 * 线上：按 15s 截取后重跑原 11443（换人+换背景）
 * 用法：cd /opt/hongguoduanju/backend && npx tsx scripts/_retry_remake_11443.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { createRequire } from 'module'

const APP = process.env.APP_DIR || '/opt/hongguoduanju'
process.chdir(path.join(APP, 'backend'))
const require = createRequire(path.join(APP, 'backend/package.json'))
const Database = require('better-sqlite3')

function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(m[1] in process.env) || !String(process.env[m[1]] || '').trim()) process.env[m[1]] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare('SELECT id, username, display_name, role FROM users WHERE id=1').get()
  || db.prepare("SELECT id, username, display_name, role FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: admin.role || 'admin',
})
const API = 'http://127.0.0.1:5679/api/v1'

const last = db.prepare('SELECT id, created_at FROM video_generations WHERE user_id=? ORDER BY id DESC LIMIT 1').get(admin.id)
if (last?.created_at) {
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`)
  const wait = Number.isFinite(t) ? t + 62000 - Date.now() : 0
  if (wait > 0) {
    console.log('wait_throttle_sec', Math.ceil(wait / 1000))
    await new Promise((r) => setTimeout(r, wait + 1000))
  }
}

const old = db.prepare('SELECT * FROM video_generations WHERE id=11443').get()
if (!old) throw new Error('11443 不存在')
const refs = JSON.parse(old.reference_image_urls || '[]')
const videoFromPayload = (() => {
  try {
    const payload = JSON.parse(old.reference_payload || '[]')
    const v = payload.find((x) => x?.type === 'video' && x?.url)
    return String(v?.url || '').replace(/^\/+/, '')
  } catch {
    return ''
  }
})()
const source = String(old.image_url || videoFromPayload || '').replace(/^\/+/, '')
if (!source) throw new Error('找不到原片路径')
const noteMatch = String(old.prompt || '').match(/用户补充说明（务必遵守）：([\s\S]*)$/)
const userNote = (noteMatch?.[1] || '@图片1 替换视频中女生，@图片2 替换视频中的背景。 去除视频中文字。').trim()

async function api(method, url, body) {
  const res = await fetch(API + url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!res.ok || json?.success === false || (json?.code && json.code >= 400)) {
    throw new Error((json?.message || json?.error || text || res.status).toString())
  }
  return json.data || json
}

console.log('SOURCE', source)
console.log('IMGS', refs)
const prep = await api('POST', '/viral-remake/prepare', {
  video_path: source.startsWith('static/') ? source : `static/${source}`,
  title: '复刻重试·换人换背景',
})
console.log('PREP', {
  duration_sec: prep.duration_sec,
  mode_hint: prep.mode_hint,
  seg: prep.segments?.[0],
})
const seg = prep.segments?.[0]
if (!seg?.path) throw new Error('prepare 无片段')
if (!(Number(seg.duration_sec) <= 15.05)) {
  throw new Error(`截取失败，片段仍为 ${seg.duration_sec}s`)
}
const gen = await api('POST', '/viral-remake/generate', {
  video_path: seg.path,
  image_paths: refs.map((p) => String(p).replace(/^\/+/, '')),
  image_labels: ['替换女生', '替换背景'],
  user_note: userNote,
  duration_sec: Math.min(15, Math.round(Number(seg.duration_sec) || 15)),
})
console.log('GEN', gen)
db.close()
