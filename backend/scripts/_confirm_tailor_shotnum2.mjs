import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const ids = [8364, 8373, 8380, 8445, 8040]
for (const id of ids) {
  const r = db.prepare(`SELECT id, status, substr(prompt,1,350) head FROM video_generations WHERE id=?`).get(id)
  const t = String(r.head || '').replace(/\s+/g, ' ')
  const shot = t.match(/\[分镜编号\]\s*[:：]?\s*[^\s｜|]+/)
  console.log(JSON.stringify({ id: r.id, status: r.status, shot: shot && shot[0], head: t.slice(0, 280) }))
}

console.log('\n=== explicit [分镜编号]：N- counts ===')
const rows = db.prepare(`SELECT status, prompt FROM video_generations WHERE drama_id=41 AND deleted_at IS NULL`).all()
const by = new Map()
for (const r of rows) {
  const m = String(r.prompt || '').match(/\[分镜编号\]\s*[:：]?\s*(\d+)\s*[-－]/)
  if (!m) continue
  const n = Number(m[1])
  if (n < 1 || n > 41) continue
  const rec = by.get(n) || { ok: 0, total: 0 }
  rec.total += 1
  if (r.status === 'completed' || r.status === 'success') rec.ok += 1
  by.set(n, rec)
}
const missing = [4,5,6,7,8,14,15,16,21,22,23,24,31,32,33,34,35,36]
for (let i = 1; i <= 41; i++) {
  const rec = by.get(i) || { ok: 0, total: 0 }
  const u = missing.includes(i) ? 'NOT_SUBMITTED' : 'RECEIVED'
  if (rec.total || missing.includes(i)) console.log(`${i}\t${rec.ok}/${rec.total}\t${u}`)
}
db.close()
