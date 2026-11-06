/**
 * Count drama 41 videos by explicit 分镜编号 N-x, not loose "第N集" text.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const USER_MISSING = [4, 5, 6, 7, 8, 14, 15, 16, 21, 22, 23, 24, 31, 32, 33, 34, 35, 36]

const rows = db.prepare(`
  SELECT v.id, v.status, v.storyboard_id, e.episode_number AS bound_ep,
         COALESCE(v.video_url,'') video_url, v.prompt
  FROM video_generations v
  LEFT JOIN storyboards s ON s.id=v.storyboard_id AND s.deleted_at IS NULL
  LEFT JOIN episodes e ON e.id=s.episode_id AND e.deleted_at IS NULL
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
`).all()

function shotEp(prompt) {
  const t = String(prompt || '')
  const m = t.match(/\[分镜编号\]\s*[:：]?\s*(\d+)\s*[-－]/)
    || t.match(/(?:^|[^\d])(\d{1,2})\s*[-－]\s*\d+[A-Za-z]/)
  if (!m) return null
  const n = Number(m[1])
  return n >= 1 && n <= 41 ? n : null
}

const by = new Map()
for (const r of rows) {
  const n = shotEp(r.prompt)
  if (!n) continue
  const rec = by.get(n) || { total: 0, ok: 0, fail: 0, bound: new Map(), samples: [] }
  rec.total += 1
  if (r.status === 'completed' || r.status === 'success') rec.ok += 1
  else if (r.status === 'failed' || r.status === 'error') rec.fail += 1
  const b = r.bound_ep || 'unbound'
  rec.bound.set(b, (rec.bound.get(b) || 0) + 1)
  if (rec.samples.length < 3) rec.samples.push({ id: r.id, status: r.status, bound: r.bound_ep, hasUrl: !!r.video_url })
  by.set(n, rec)
}

console.log('ep\tshot_ok\tshot_total\tbound_to\tuser')
for (let i = 1; i <= 41; i++) {
  const rec = by.get(i)
  const bound = rec ? [...rec.bound.entries()].map(([k, v]) => `${k}:${v}`).join(',') : ''
  const user = USER_MISSING.includes(i) ? 'NOT_SUBMITTED' : 'RECEIVED'
  console.log([
    i,
    rec?.ok || 0,
    rec?.total || 0,
    bound || '-',
    user,
  ].join('\t'))
}

console.log('\n=== user-missing episodes with ANY shot-number hits ===')
for (const n of USER_MISSING) {
  const rec = by.get(n)
  if (!rec) continue
  console.log(JSON.stringify({ n, ...{ ok: rec.ok, total: rec.total, fail: rec.fail, bound: Object.fromEntries(rec.bound), samples: rec.samples } }))
}

console.log('\n=== received episodes with ZERO shot-number hits ===')
for (let i = 1; i <= 41; i++) {
  if (USER_MISSING.includes(i)) continue
  if (!by.get(i) || by.get(i).ok === 0) console.log('no shots for received ep', i)
}

db.close()
