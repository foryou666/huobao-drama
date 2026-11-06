/**
 * Re-check 神级裁缝 drama 41 vs latest script episode list.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 41

const drama = db.prepare(`SELECT id, title, total_episodes, deleted_at FROM dramas WHERE id=?`).get(DRAMA_ID)
console.log('drama', drama)

const eps = db.prepare(`
  SELECT id, episode_number, title,
         length(COALESCE(script_content,'')) AS script_len,
         substr(COALESCE(script_content,''),1,40) AS script_head
  FROM episodes
  WHERE drama_id=? AND deleted_at IS NULL
  ORDER BY episode_number
`).all(DRAMA_ID)

const sb = db.prepare(`
  SELECT e.episode_number,
         COUNT(s.id) AS sb,
         SUM(CASE WHEN COALESCE(s.video_url,'') != '' THEN 1 ELSE 0 END) AS sb_vid
  FROM episodes e
  JOIN storyboards s ON s.episode_id = e.id AND s.deleted_at IS NULL
  WHERE e.drama_id=? AND e.deleted_at IS NULL
  GROUP BY e.episode_number
`).all(DRAMA_ID)

const vids = db.prepare(`
  SELECT e.episode_number,
         COUNT(*) AS v_total,
         SUM(CASE WHEN v.status IN ('completed','success') THEN 1 ELSE 0 END) AS v_ok,
         SUM(CASE WHEN v.status IN ('failed','error') THEN 1 ELSE 0 END) AS v_fail,
         SUM(CASE WHEN v.status NOT IN ('completed','success','failed','error') THEN 1 ELSE 0 END) AS v_other
  FROM video_generations v
  JOIN storyboards s ON s.id = v.storyboard_id AND s.deleted_at IS NULL
  JOIN episodes e ON e.id = s.episode_id AND e.deleted_at IS NULL
  WHERE v.drama_id=? AND v.deleted_at IS NULL
  GROUP BY e.episode_number
`).all(DRAMA_ID)

const sbMap = Object.fromEntries(sb.map((r) => [r.episode_number, r]))
const vidMap = Object.fromEntries(vids.map((r) => [r.episode_number, r]))

console.log('ep\tonline_title\tscript_len\tsb\tsb_vid\tv_ok\tv_total\tv_fail')
for (const e of eps) {
  const s = sbMap[e.episode_number] || { sb: 0, sb_vid: 0 }
  const v = vidMap[e.episode_number] || { v_ok: 0, v_total: 0, v_fail: 0 }
  console.log([
    e.episode_number,
    e.title,
    e.script_len,
    s.sb || 0,
    s.sb_vid || 0,
    v.v_ok || 0,
    v.v_total || 0,
    v.v_fail || 0,
  ].join('\t'))
}

db.close()
