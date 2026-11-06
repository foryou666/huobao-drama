import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 39
console.log('drama', db.prepare('SELECT id,title,total_episodes FROM dramas WHERE id=?').get(DRAMA_ID))
console.log('episodes', db.prepare('SELECT COUNT(*) c FROM episodes WHERE drama_id=? AND deleted_at IS NULL').get(DRAMA_ID))
console.log('script_filled', db.prepare(`
  SELECT COUNT(*) c FROM episodes
  WHERE drama_id=? AND deleted_at IS NULL AND length(COALESCE(script_content,''))>100
`).get(DRAMA_ID))
console.log('videos', db.prepare(`
  SELECT COUNT(*) c,
         SUM(CASE WHEN storyboard_id IS NULL THEN 1 ELSE 0 END) no_sb
  FROM video_generations WHERE drama_id=? AND deleted_at IS NULL
`).get(DRAMA_ID))
console.log('by_ep', db.prepare(`
  SELECT e.episode_number, COUNT(*) c
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id AND s.deleted_at IS NULL
  JOIN episodes e ON e.id=s.episode_id AND e.deleted_at IS NULL
  WHERE v.drama_id=? AND v.deleted_at IS NULL
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all(DRAMA_ID))
