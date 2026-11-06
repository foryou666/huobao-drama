import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })

function shots(ep) {
  const rows = db.prepare(`
    SELECT v.id, v.status, COALESCE(v.video_url,'') url, v.prompt
    FROM video_generations v
    JOIN storyboards s ON s.id=v.storyboard_id AND s.deleted_at IS NULL
    JOIN episodes e ON e.id=s.episode_id AND e.deleted_at IS NULL
    WHERE v.drama_id=41 AND v.deleted_at IS NULL AND e.episode_number=?
    ORDER BY v.id
  `).all(ep)
  const byCode = new Map()
  for (const r of rows) {
    const m = String(r.prompt || '').match(/分镜编号\]\s*[:：]?\s*(\d{1,2}\s*[-－]\s*\d+[A-Za-z]?)/)
      || String(r.prompt || '').match(/#{1,6}\s*第\s*\d+\s*集[^\n]{0,40}/)
    const code = m ? m[1].replace(/\s+/g, '') : '(no-code)'
    const rec = byCode.get(code) || { total: 0, ok: 0, fail: 0, ids: [] }
    rec.total += 1
    if (r.status === 'completed' && r.url) rec.ok += 1
    else if (r.status === 'failed') rec.fail += 1
    rec.ids.push(`${r.id}:${r.status}`)
    byCode.set(code, rec)
  }
  return { rows: rows.length, byCode }
}

for (const ep of [21, 22, 13, 20, 3]) {
  const { rows, byCode } = shots(ep)
  console.log(`\n=== ep ${ep} videos=${rows} unique=${byCode.size} ===`)
  for (const [code, rec] of byCode) {
    console.log(`  ${code}\tok=${rec.ok} total=${rec.total} fail=${rec.fail}`)
  }
}
db.close()
