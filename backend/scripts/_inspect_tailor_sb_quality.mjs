/**
 * Inspect placeholder vs real storyboards for 神级裁缝 drama 41.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 41

const samples = db.prepare(`
  SELECT e.episode_number, e.title,
         s.id AS sb_id, s.storyboard_number, s.title AS sb_title,
         length(COALESCE(s.action,'')) AS action_len,
         length(COALESCE(s.video_prompt,'')) AS vp_len,
         length(COALESCE(s.dialogue,'')) AS dlg_len,
         s.status, s.clip_source,
         COALESCE(s.video_url,'') AS video_url
  FROM episodes e
  JOIN storyboards s ON s.episode_id = e.id AND s.deleted_at IS NULL
  WHERE e.drama_id = ? AND e.deleted_at IS NULL
    AND e.episode_number IN (3,4,13,27,28,1,41)
  ORDER BY e.episode_number, s.storyboard_number
`).all(DRAMA_ID)

console.log('=== sample storyboards ===')
for (const r of samples) {
  console.log(JSON.stringify(r))
}

const clipSrc = db.prepare(`
  SELECT e.episode_number, s.clip_source, COUNT(*) c
  FROM episodes e
  JOIN storyboards s ON s.episode_id = e.id AND s.deleted_at IS NULL
  WHERE e.drama_id = ? AND e.deleted_at IS NULL
  GROUP BY e.episode_number, s.clip_source
  ORDER BY e.episode_number
`).all(DRAMA_ID)
console.log('\n=== clip_source by ep ===')
for (const r of clipSrc) console.log(r)

const emptyish = db.prepare(`
  SELECT e.episode_number,
         COUNT(*) AS sb,
         SUM(CASE WHEN length(COALESCE(s.video_prompt,'')) < 8 AND length(COALESCE(s.action,'')) < 8 THEN 1 ELSE 0 END) AS empty_sb,
         SUM(CASE WHEN length(COALESCE(s.video_prompt,'')) >= 8 OR length(COALESCE(s.action,'')) >= 8 THEN 1 ELSE 0 END) AS real_sb
  FROM episodes e
  JOIN storyboards s ON s.episode_id = e.id AND s.deleted_at IS NULL
  WHERE e.drama_id = ? AND e.deleted_at IS NULL
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all(DRAMA_ID)
console.log('\n=== empty vs real storyboards ===')
for (const r of emptyish) console.log(r)

const latestVid = db.prepare(`
  SELECT e.episode_number, COUNT(*) c,
         MIN(v.created_at) min_c, MAX(v.created_at) max_c,
         MAX(v.completed_at) max_done
  FROM video_generations v
  JOIN storyboards s ON s.id = v.storyboard_id AND s.deleted_at IS NULL
  JOIN episodes e ON e.id = s.episode_id AND e.deleted_at IS NULL
  WHERE v.drama_id = ? AND v.deleted_at IS NULL AND v.status='completed'
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all(DRAMA_ID)
console.log('\n=== completed video time range ===')
for (const r of latestVid) console.log(r)

db.close()
