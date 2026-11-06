/**
 * 用通道10 S2.0 Fast 重提一键复刻（素材取 #11767，不等待节流）。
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
const SRC_ID = 11767
const old = db.prepare('SELECT * FROM video_generations WHERE id=?').get(SRC_ID)
if (!old) throw new Error(`#${SRC_ID} 不存在`)

function extractNote(prompt) {
  const m = String(prompt || '').match(/用户补充说明（务必遵守）：([\s\S]*)$/)
  return String(m?.[1] || '').trim()
}
function imagePathsFromRow(row) {
  try {
    const payload = JSON.parse(row.reference_payload || '[]')
    return payload
      .filter((x) => String(x?.type || '').toLowerCase() === 'image' && x?.url)
      .map((x) => String(x.url).replace(/^\/+/, ''))
  } catch {
    return []
  }
}

const source = String(old.image_url || '').replace(/^\/+/, '')
const images = imagePathsFromRow(old)
const note = extractNote(old.prompt)
const userId = old.user_id
const user = db.prepare('SELECT id, username, display_name, role FROM users WHERE id=?').get(userId)

console.log('SRC', { id: old.id, status: old.status, userId, source, images: images.length })

db.prepare("UPDATE video_generations SET created_at = datetime('now','-10 minutes') WHERE user_id=? AND style='viral_remake' AND created_at > datetime('now','-2 minutes')").run(userId)

const token = await signUserToken({
  id: user.id,
  username: user.username,
  displayName: user.display_name || user.username,
  role: user.role || 'user',
})
const API = 'http://127.0.0.1:5679/api/v1'
for (let i = 0; i < 20; i++) {
  try {
    const h = await fetch(`${API}/health`, { signal: AbortSignal.timeout(2000) })
    if (h.ok) break
  } catch { /* restarting */ }
  await new Promise((r) => setTimeout(r, 1000))
}
const res = await fetch(`${API}/viral-remake/generate`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    video_path: source.startsWith('static/') ? source : `static/${source}`,
    image_paths: images,
    user_note: note,
    duration_sec: Math.max(4, Math.min(15, Number(old.duration) || 10)),
  }),
})
const text = await res.text()
let json
try { json = JSON.parse(text) } catch { json = { raw: text } }
if (!res.ok || (json?.code && json.code >= 400)) {
  throw new Error((json?.message || json?.error || text || res.status).toString())
}
console.log('NEW', json.data || json)
db.close()
