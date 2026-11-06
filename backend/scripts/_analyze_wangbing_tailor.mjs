/**
 * Analyze wangbing tailor prompt style + assets + remaining episode coverage.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 41

const users = db.prepare(`SELECT id, username, display_name, role, credits_balance FROM users WHERE username IN ('wangbing','admin')`).all()
console.log('users', users)

const byProv = db.prepare(`
  SELECT v.user_id, u.username, u.display_name, v.provider, v.model, v.resolution, v.duration, v.aspect_ratio,
         COUNT(*) c,
         SUM(CASE WHEN v.status='completed' THEN 1 ELSE 0 END) ok
  FROM video_generations v
  LEFT JOIN users u ON u.id=v.user_id
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND v.status='completed'
  GROUP BY v.user_id, v.provider, v.model, v.resolution, v.duration, v.aspect_ratio
  ORDER BY ok DESC
`).all(DRAMA_ID)
console.log('\n=== completed by user/model ===')
for (const r of byProv) console.log(JSON.stringify(r))

const wang = users.find((u) => u.username === 'wangbing')
const WANG_ID = wang?.id

const samples = db.prepare(`
  SELECT v.id, e.episode_number, v.provider, v.model, v.resolution, v.duration, v.aspect_ratio,
         length(v.prompt) plen, v.reference_payload, v.prompt
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND v.status='completed'
    AND v.user_id=?
  ORDER BY v.id DESC
  LIMIT 8
`).all(DRAMA_ID, WANG_ID)

console.log('\n=== wangbing sample prompts ===')
for (const r of samples) {
  let refs = []
  try { refs = JSON.parse(r.reference_payload || '[]') } catch {}
  const labels = Array.isArray(refs) ? refs.map((x) => `${x.type}:${x.label}`).slice(0, 12) : []
  console.log('\n----- video', r.id, 'ep', r.episode_number, r.provider, r.model, r.resolution, r.duration + 's', 'prompt_len=' + r.plen)
  console.log('refs', labels.join(' | '))
  console.log(String(r.prompt || '').slice(0, 1800))
  console.log('---END---')
}

function shotCode(prompt) {
  const m = String(prompt || '').match(/分镜编号\]\s*[:：]?\s*(\d{1,2}\s*[-－]\s*\d+[A-Za-z]?)/)
  return m ? m[1].replace(/\s+/g, '') : null
}

console.log('\n=== existing unique shots for 21/22 ===')
for (const ep of [21, 22]) {
  const rows = db.prepare(`
    SELECT v.id, v.status, v.prompt
    FROM video_generations v
    JOIN storyboards s ON s.id=v.storyboard_id
    JOIN episodes e ON e.id=s.episode_id
    WHERE v.drama_id=? AND v.deleted_at IS NULL AND e.episode_number=?
  `).all(DRAMA_ID, ep)
  const codes = new Map()
  for (const r of rows) {
    const c = shotCode(r.prompt) || '?'
    const rec = codes.get(c) || { ok: 0, total: 0 }
    rec.total += 1
    if (r.status === 'completed') rec.ok += 1
    codes.set(c, rec)
  }
  console.log('ep', ep, [...codes.entries()].map(([k, v]) => `${k} ok=${v.ok}/${v.total}`).join(', '))
}

console.log('\n=== characters/scenes/props ===')
for (const r of db.prepare(`SELECT id, name, role, substr(image_url,1,80) img FROM characters WHERE drama_id=? AND deleted_at IS NULL ORDER BY id`).all(DRAMA_ID)) {
  console.log('CHAR', r.id, r.name, r.role, r.img)
}
for (const r of db.prepare(`SELECT id, location, time, substr(image_url,1,80) img FROM scenes WHERE drama_id=? AND deleted_at IS NULL ORDER BY id`).all(DRAMA_ID)) {
  console.log('SCENE', r.id, r.location, r.time, r.img)
}
for (const r of db.prepare(`SELECT id, name, type, substr(image_url,1,80) img FROM props WHERE drama_id=? AND deleted_at IS NULL ORDER BY id`).all(DRAMA_ID)) {
  console.log('PROP', r.id, r.name, r.type, r.img)
}

const assets = db.prepare(`SELECT type, COUNT(*) c FROM assets WHERE drama_id=? AND deleted_at IS NULL GROUP BY type`).all(DRAMA_ID)
console.log('assets', assets)

console.log('\n=== unique completed shot codes per episode ===')
const allv = db.prepare(`
  SELECT e.episode_number, v.status, v.prompt, v.duration, v.provider, v.model
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id AND s.deleted_at IS NULL
  JOIN episodes e ON e.id=s.episode_id AND e.deleted_at IS NULL
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND v.status='completed'
`).all(DRAMA_ID)
const byEp = new Map()
for (const r of allv) {
  const rec = byEp.get(r.episode_number) || { codes: new Set(), n: 0, durs: new Set(), models: new Set() }
  rec.n += 1
  rec.durs.add(r.duration)
  rec.models.add(`${r.provider}|${r.model}`)
  const m = String(r.prompt || '').match(/分镜编号\]\s*[:：]?\s*(\d{1,2}\s*[-－]\s*\d+[A-Za-z]?)/)
  if (m) rec.codes.add(m[1].replace(/\s+/g, ''))
  byEp.set(r.episode_number, rec)
}
for (const ep of [...byEp.keys()].sort((a,b)=>a-b)) {
  const r = byEp.get(ep)
  console.log(`ep${ep} videos=${r.n} unique=${r.codes.size} codes=${[...r.codes].sort().join(',')} durs=${[...r.durs]} models=${[...r.models]}`)
}

console.log('\n=== storyboard counts per target episode ===')
const TARGET = [4,5,6,7,8,14,15,16,21,22,23,24,31,32,33,34,35,36]
for (const ep of TARGET) {
  const n = db.prepare(`
    SELECT COUNT(*) c FROM storyboards s
    JOIN episodes e ON e.id=s.episode_id
    WHERE e.drama_id=? AND e.episode_number=? AND s.deleted_at IS NULL
  `).get(DRAMA_ID, ep)
  const clips = db.prepare(`
    SELECT COUNT(*) c FROM storyboards s
    JOIN episodes e ON e.id=s.episode_id
    WHERE e.drama_id=? AND e.episode_number=? AND s.deleted_at IS NULL AND s.clip_source='video_studio'
  `).get(DRAMA_ID, ep)
  console.log(`ep${ep} storyboards=${n.c} clip_source_video_studio=${clips.c}`)
}

console.log('\n=== dump 21 last + 22-1A + a completed ep prompt ===')
function dumpOne(id) {
  const r = db.prepare(`SELECT id, duration, provider, model, resolution, aspect_ratio, prompt, reference_payload FROM video_generations WHERE id=?`).get(id)
  if (!r) { console.log('missing', id); return }
  let refs = []
  try { refs = JSON.parse(r.reference_payload || '[]') } catch {}
  console.log('\n##### FULL', r.id, r.provider, r.model, r.resolution, r.duration, r.aspect_ratio)
  console.log('REFS', JSON.stringify(refs.map((x) => ({ type: x.type, role: x.role, label: x.label, url: String(x.url||'').slice(0,90) }))))
  console.log(r.prompt)
  console.log('##### END\n')
}

const last21 = db.prepare(`
  SELECT v.id FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND e.episode_number=21
    AND v.prompt LIKE '%21-4A%'
  ORDER BY v.id DESC LIMIT 1
`).get(DRAMA_ID)
const last22 = db.prepare(`
  SELECT v.id FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND e.episode_number=22
  ORDER BY v.id DESC LIMIT 1
`).get(DRAMA_ID)
const sampleDone = db.prepare(`
  SELECT v.id FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND v.status='completed' AND v.user_id=?
    AND e.episode_number IN (1,2,3,9,13,20)
  ORDER BY length(v.prompt) DESC LIMIT 1
`).get(DRAMA_ID, WANG_ID)
console.log('dump ids', last21, last22, sampleDone)
if (last21) dumpOne(last21.id)
if (last22) dumpOne(last22.id)
if (sampleDone) dumpOne(sampleDone.id)

db.close()
