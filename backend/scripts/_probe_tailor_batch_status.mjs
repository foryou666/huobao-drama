import Database from 'better-sqlite3'

const CODES = [
  '5-1A','5-2A','5-3A','6-1A','6-2A','6-3A','6-4A','7-1A','7-2A','7-3A','7-4A',
  '8-1A','8-2A','8-3A','14-1A','14-2A','14-3A','15-1A','15-2A','15-3A','16-1A','16-2A','16-3A',
  '22-2A','22-3A','22-4A','23-1A','23-2A','23-3A','24-1A','24-2A','24-3A',
  '31-1A','31-2A','31-3A','32-1A','32-2A','32-3A','33-1A','33-2A','33-3A',
  '34-1A','34-2A','34-3A','35-1A','35-2A','35-3A','36-1A','36-2A','36-3A',
]
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT v.id, v.status, substr(COALESCE(v.error_msg,''),1,120) err,
         substr(v.prompt, instr(v.prompt, '[分镜编号]：')+7, 12) code
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND e.episode_number IN (5,6,7,8,14,15,16,22,23,24,31,32,33,34,35,36)
    AND v.prompt LIKE '%[分镜编号]：%'
  ORDER BY v.id
`).all()

function norm(c) {
  const m = String(c || '').match(/(\d+-\d+[A-Z]?)/)
  return m ? m[1] : ''
}

const by = {}
for (const r of rows) {
  const code = norm(r.code)
  if (!CODES.includes(code)) continue
  if (!by[code]) by[code] = []
  by[code].push(r)
}

const summary = { completed: [], processing: [], pending: [], needRetry: [], other: [] }
for (const code of CODES) {
  const list = by[code] || []
  const orig = list[0] || null
  const ids = list.map((x) => `#${x.id}:${x.status}`).join(' ')
  if (orig) console.log(`  ${code} orig=#${orig.id}:${orig.status} all=${ids}`)
  if (list.some((x) => x.status === 'completed')) summary.completed.push(code)
  else if (list.some((x) => x.status === 'processing' || x.status === 'pending')) summary.processing.push(code)
  else summary.needRetry.push({ code, orig, last: list[list.length - 1] || null })
}
console.log('completed', summary.completed.length, summary.completed.join(','))
console.log('processing', summary.processing.length, summary.processing.join(','))
console.log('needRetry', summary.needRetry.length)
for (const x of summary.needRetry) {
  console.log('  RETRY', x.code, x.orig ? `orig #${x.orig.id}:${x.orig.status}:${x.orig.err}` : 'NEVER')
}
const u = db.prepare(`SELECT credits_balance FROM users WHERE username='admin'`).get()
console.log('admin_credits', u.credits_balance)
db.close()
