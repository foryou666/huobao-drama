import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const ep = db.prepare(`SELECT id, episode_number, title FROM episodes WHERE drama_id=41 AND episode_number=21 AND deleted_at IS NULL`).all()
console.log('episodes', ep)

const rows = db.prepare(`
  SELECT v.id, v.status, v.duration, v.model, v.provider, v.local_path,
         substr(COALESCE(v.error_msg,''),1,80) err,
         e.episode_number,
         substr(v.prompt, instr(v.prompt, '[分镜编号]：'), 24) code
  FROM video_generations v
  LEFT JOIN storyboards s ON s.id=v.storyboard_id
  LEFT JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND (
      e.episode_number=21
      OR v.prompt LIKE '%[分镜编号]：21-%'
    )
  ORDER BY v.id
`).all()
console.log('videos', rows.length)
for (const r of rows) console.log(JSON.stringify(r))

const sb = db.prepare(`
  SELECT s.id, s.shot_number, substr(COALESCE(s.video_prompt,''),1,80) vp, s.video_url
  FROM storyboards s
  JOIN episodes e ON e.id=s.episode_id
  WHERE e.drama_id=41 AND e.episode_number=21 AND s.deleted_at IS NULL
  ORDER BY s.id
`).all()
console.log('storyboards', sb.length)
for (const r of sb) console.log(JSON.stringify(r))

const u = db.prepare(`SELECT credits_balance FROM users WHERE username='admin'`).get()
console.log('admin_credits', u.credits_balance)
db.close()
