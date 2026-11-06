/**
 * Look up video ids matching local 全套成片 filenames, plus episodes 11/12/19/20/40.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const ids = [71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,90,100,101,102,103,104,105,106,107,108,109,110,111]

const rows = db.prepare(`
  SELECT v.id, v.drama_id, d.title AS drama_title, v.status, v.user_id, u.username, u.display_name,
         v.storyboard_id, e.episode_number, e.title AS ep_title,
         COALESCE(v.video_url,'') video_url,
         substr(COALESCE(v.prompt,''),1,160) prompt_head,
         v.created_at, v.deleted_at
  FROM video_generations v
  LEFT JOIN dramas d ON d.id=v.drama_id
  LEFT JOIN users u ON u.id=v.user_id
  LEFT JOIN storyboards s ON s.id=v.storyboard_id
  LEFT JOIN episodes e ON e.id=s.episode_id
  WHERE v.id IN (${ids.map(() => '?').join(',')})
`).all(...ids)

console.log('=== local numeric filenames as video ids ===')
for (const r of rows) {
  console.log(JSON.stringify({
    id: r.id,
    drama: `${r.drama_id}:${r.drama_title}`,
    ep: r.episode_number,
    ep_title: r.ep_title,
    status: r.status,
    user: r.display_name || r.username,
    deleted: r.deleted_at,
    hasUrl: !!r.video_url,
    created: r.created_at,
    head: String(r.prompt_head || '').replace(/\s+/g, ' '),
  }))
}
const found = new Set(rows.map((r) => r.id))
console.log('missing ids', ids.filter((i) => !found.has(i)))

console.log('\n=== drama 41 episode 11/12/19/20/40 any storyboard/video/merge ===')
const eps = db.prepare(`
  SELECT id, episode_number, title FROM episodes
  WHERE drama_id=41 AND episode_number IN (11,12,19,20,40) AND deleted_at IS NULL
`).all()
for (const e of eps) {
  const sb = db.prepare(`SELECT COUNT(*) c FROM storyboards WHERE episode_id=? AND deleted_at IS NULL`).get(e.id)
  const v = db.prepare(`
    SELECT COUNT(*) c FROM video_generations v
    JOIN storyboards s ON s.id=v.storyboard_id
    WHERE s.episode_id=? AND v.deleted_at IS NULL
  `).get(e.id)
  const m = db.prepare(`SELECT COUNT(*) c FROM video_merges WHERE episode_id=? AND deleted_at IS NULL`).get(e.id)
  console.log({ ep: e.episode_number, title: e.title, sb: sb.c, vids: v.c, merges: m.c })
}

console.log('\n=== any video prompt containing 第11/12/19/20/40集 for drama 41 ===')
const hits = db.prepare(`
  SELECT id, status, storyboard_id, substr(prompt,1,200) head
  FROM video_generations
  WHERE drama_id=41 AND deleted_at IS NULL
    AND (
      prompt LIKE '%第11集%' OR prompt LIKE '%第12集%' OR prompt LIKE '%第19集%'
      OR prompt LIKE '%第20集%' OR prompt LIKE '%第40集%'
      OR prompt LIKE '%破局%' OR prompt LIKE '%换布%' OR prompt LIKE '%碾衣%'
      OR prompt LIKE '%请帖%' OR prompt LIKE '%清算%'
    )
`).all()
console.log('hits', hits.length)
for (const h of hits) console.log(JSON.stringify(h))

db.close()
