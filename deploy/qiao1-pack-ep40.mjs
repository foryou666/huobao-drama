import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'

const ROOT = '/opt/hongguoduanju/data'
const STAGE = '/tmp/qiao1-ep40-pack'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT v.id, v.status, v.local_path, e.episode_number, v.prompt
  FROM video_generations v
  LEFT JOIN storyboards s ON s.id = v.storyboard_id
  LEFT JOIN episodes e ON e.id = s.episode_id
  WHERE v.user_id=14 AND v.drama_id=32 AND v.id>=6943
    AND (v.deleted_at IS NULL OR v.deleted_at='')
  ORDER BY v.id
`).all()
db.close()

fs.rmSync(STAGE, { recursive: true, force: true })
fs.mkdirSync(STAGE, { recursive: true })

let ok = 0
let skip = 0
const missing = []
for (const r of rows) {
  const m = String(r.prompt || '').match(/｜(\d+-1[A-Z])｜/)
  const code = m?.[1]
  const ep = r.episode_number
  if (!code || !ep) {
    skip++
    missing.push(`#${r.id} no code/ep`)
    continue
  }
  if (r.status !== 'completed' || !r.local_path) {
    skip++
    missing.push(`#${r.id} ${code} ${r.status}`)
    continue
  }
  const src = path.join(ROOT, r.local_path)
  if (!fs.existsSync(src)) {
    skip++
    missing.push(`#${r.id} missing ${src}`)
    continue
  }
  const dir = path.join(STAGE, `${ep}集`)
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, `${code}-${r.id}.MP4`)
  fs.copyFileSync(src, dest)
  ok++
}
console.log(JSON.stringify({ ok, skip, missing, stage: STAGE }))
