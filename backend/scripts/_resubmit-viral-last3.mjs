/**
 * 重提最近 3 条失败复刻：相同原片+相同参考图只交一次。
 * cd /opt/hongguoduanju/backend && npx tsx scripts/_resubmit-viral-last3.mjs
 */
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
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

function fileMd5(rel) {
  const fp = path.join(APP, 'data', String(rel || '').replace(/^\/+/, ''))
  if (!fs.existsSync(fp)) return `missing:${rel}`
  const h = crypto.createHash('md5')
  h.update(fs.readFileSync(fp))
  return h.digest('hex')
}

function extractNote(prompt) {
  const m = String(prompt || '').match(/用户补充说明（务必遵守）：([\s\S]*)$/)
  return String(m?.[1] || '').trim()
}

function imagePathsFromRow(row) {
  const fromPayload = []
  try {
    const payload = JSON.parse(row.reference_payload || '[]')
    for (const item of payload) {
      if (String(item?.type || '').toLowerCase() === 'image' && item?.url) {
        fromPayload.push(String(item.url).replace(/^\/+/, ''))
      }
    }
  } catch { /* ignore */ }
  if (fromPayload.length) return fromPayload
  try {
    const urls = JSON.parse(row.reference_image_urls || '[]')
    return (Array.isArray(urls) ? urls : []).map((p) => String(p).replace(/^\/+/, '')).filter(Boolean)
  } catch {
    return []
  }
}

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))

const rows = db.prepare(`
  SELECT * FROM video_generations
  WHERE style='viral_remake' AND deleted_at IS NULL
  ORDER BY id DESC LIMIT 3
`).all()
if (rows.length !== 3) console.log('NOTE row_count', rows.length)

const jobs = []
const seen = new Set()
for (const row of rows) {
  const source = String(row.image_url || '').replace(/^\/+/, '')
  const images = imagePathsFromRow(row)
  const fp = [fileMd5(source), ...images.map(fileMd5).sort()].join('|')
  if (seen.has(fp)) {
    console.log('SKIP duplicate of', row.id, fp.slice(0, 40))
    continue
  }
  seen.add(fp)
  jobs.push({
    id: row.id,
    userId: row.user_id,
    source,
    images,
    note: extractNote(row.prompt),
    duration: Math.max(4, Math.min(15, Number(row.duration) || 10)),
    fingerprint: fp,
  })
}

console.log('UNIQUE_JOBS', jobs.map((j) => ({ id: j.id, userId: j.userId, images: j.images.length, duration: j.duration })))
if (!jobs.length) {
  db.close()
  process.exit(0)
}

const userId = jobs[0].userId
const user = db.prepare('SELECT id, username, display_name, role FROM users WHERE id=?').get(userId)
if (!user) throw new Error(`user ${userId} missing`)
const token = await signUserToken({
  id: user.id,
  username: user.username,
  displayName: user.display_name || user.username,
  role: user.role || 'user',
})
const API = 'http://127.0.0.1:5679/api/v1'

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

async function waitThrottle() {
  const last = db.prepare('SELECT created_at FROM video_generations WHERE user_id=? ORDER BY id DESC LIMIT 1').get(userId)
  if (!last?.created_at) return
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`)
  const wait = Number.isFinite(t) ? t + 62000 - Date.now() : 0
  if (wait > 0) {
    console.log('wait_throttle_sec', Math.ceil(wait / 1000))
    await new Promise((r) => setTimeout(r, wait + 500))
  }
}

const results = []
for (const job of jobs) {
  await waitThrottle()
  console.log('SUBMIT old', job.id, 'note', job.note.slice(0, 80))
  const gen = await api('POST', '/viral-remake/generate', {
    video_path: job.source.startsWith('static/') ? job.source : `static/${job.source}`,
    image_paths: job.images,
    user_note: job.note,
    duration_sec: job.duration,
  })
  console.log('GEN', gen)
  results.push({ old_id: job.id, new_id: gen?.id, status: gen?.status, credit_cost: gen?.credit_cost })
}

console.log('DONE', JSON.stringify(results))
db.close()
