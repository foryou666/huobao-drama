/**
 * Probe: hei.mp4, funshion coin, xyq sessions, remaining tailor shots, assets.
 * Run on server: cd /opt/hongguoduanju/backend && npx tsx scripts/_probe_tailor_ch8_ch5.mjs
 */
import Database from 'better-sqlite3'
import 'dotenv/config'
import { signUserToken } from '../src/middleware/auth.ts'
import fs from 'fs'

const API = 'http://127.0.0.1:5679/api/v1'
const raw = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const user = raw.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin'").get()
const token = await signUserToken({
  id: user.id,
  username: user.username,
  displayName: user.display_name || user.username,
  role: user.role,
})
const headers = { Authorization: `Bearer ${token}`, 'X-Team-Id': '2' }

async function getJson(path) {
  const res = await fetch(API + path, { headers })
  const text = await res.text()
  try { return { status: res.status, json: JSON.parse(text) } }
  catch { return { status: res.status, text: text.slice(0, 400) } }
}

console.log('admin', user)
console.log('hei static', fs.existsSync('/opt/hongguoduanju/data/static/system/jimeng-s25-discount-ref.mp4'),
  fs.statSync('/opt/hongguoduanju/data/static/system/jimeng-s25-discount-ref.mp4').size)
console.log('hei assets', fs.existsSync('/opt/hongguoduanju/backend/assets/jimeng-s25-discount-ref.mp4'))

const auto = fs.readFileSync('/opt/hongguoduanju/backend/src/routes/videos.ts', 'utf8').includes('xyq_auto_session')
console.log('prod xyq_auto_session', auto)

const fun = await getJson('/funshion/sessions')
console.log('funshion sessions', JSON.stringify(fun.json?.data || fun, null, 2).slice(0, 4000))
const xyq = await getJson('/xyq/sessions')
const sessions = xyq.json?.data?.sessions || xyq.json?.data || xyq.json
console.log('xyq sessions', JSON.stringify(sessions, null, 2).slice(0, 6000))

const eps = raw.prepare(`
  SELECT id, episode_number, title FROM episodes
  WHERE drama_id=41 AND deleted_at IS NULL ORDER BY episode_number
`).all()
console.log('episodes', eps.map(e => `${e.episode_number}:${e.id}:${e.title}`).join(' | '))

const vids = raw.prepare(`
  SELECT e.episode_number,
    SUM(CASE WHEN v.status='completed' THEN 1 ELSE 0 END) ok,
    SUM(CASE WHEN v.status IN ('processing','pending') THEN 1 ELSE 0 END) run,
    COUNT(*) total
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL AND e.deleted_at IS NULL
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all()
console.log('videos by ep', vids)

const remaining = [5,6,7,8,14,15,16,22,23,24,31,32,33,34,35,36]
const codes = raw.prepare(`
  SELECT e.episode_number, v.id, v.status, substr(v.prompt, instr(v.prompt, '[分镜编号]'), 40) code
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND e.episode_number IN (${remaining.join(',')})
  ORDER BY e.episode_number, v.id
`).all()
console.log('remaining-ep existing videos', codes)

const chars = raw.prepare(`
  SELECT id, name, image_url, local_path FROM characters
  WHERE drama_id=41 AND deleted_at IS NULL ORDER BY id
`).all()
console.log('characters')
for (const c of chars) console.log(' ', c.id, c.name, c.image_url || c.local_path)

const assets = raw.prepare(`
  SELECT id, name, type, url, local_path FROM assets
  WHERE drama_id=41 AND deleted_at IS NULL ORDER BY type, id
`).all()
console.log('assets', assets.length)
for (const a of assets) console.log(' ', a.id, a.type, a.name, a.url || a.local_path)

raw.close()
