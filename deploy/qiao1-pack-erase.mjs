import fs from 'fs'
import path from 'path'
import Database from 'better-sqlite3'

const ROOT = '/opt/hongguoduanju/data'
const STAGE = '/tmp/qiao1-ep40-erase-pack'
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

const erases = db.prepare(`
  SELECT id, video_generation_id, status, output_video_path
  FROM video_upscale_jobs
  WHERE instance_type IN ('funshion_subtitle_erase', 'runninghub_subtitle_erase')
    AND status='completed'
    AND output_video_path IS NOT NULL AND output_video_path != ''
    AND (deleted_at IS NULL OR deleted_at='')
  ORDER BY id
`).all()
db.close()

const latest = new Map()
for (const e of erases) {
  if (e.video_generation_id) latest.set(e.video_generation_id, e)
}

fs.rmSync(STAGE, { recursive: true, force: true })
fs.mkdirSync(STAGE, { recursive: true })

let erased = 0
let original = 0
const missing = []
const copied = []
const originals = []
for (const r of rows) {
  const m = String(r.prompt || '').match(/｜(\d+-1[A-Z])｜/)
  const code = m?.[1]
  const ep = r.episode_number
  if (!code || !ep) {
    missing.push(`#${r.id} no code/ep`)
    continue
  }
  if (r.status !== 'completed') {
    missing.push(`#${r.id} ${code} ${r.status}`)
    continue
  }
  const erase = latest.get(r.id)
  let src = erase?.output_video_path ? path.join(ROOT, erase.output_video_path) : ''
  let kind = 'erased'
  if (!src || !fs.existsSync(src)) {
    src = r.local_path ? path.join(ROOT, r.local_path) : ''
    kind = 'original'
  }
  if (!src || !fs.existsSync(src)) {
    missing.push(`#${r.id} ${code} missing file`)
    continue
  }
  const dir = path.join(STAGE, `${ep}集`)
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, `${code}-${r.id}.MP4`)
  fs.copyFileSync(src, dest)
  copied.push(`${ep}集/${code}-${r.id}.MP4\t${kind}`)
  if (kind === 'erased') erased++
  else {
    original++
    originals.push(`${ep}集/${code}-${r.id}`)
  }
}
console.log(JSON.stringify({
  ok: erased + original,
  erased,
  original,
  missingCount: missing.length,
  missing,
  originals,
  stage: STAGE,
}))
