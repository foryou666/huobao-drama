/**
 * Inspect 神级裁缝 drama 41 episodes 12/13 vs admin-owned remaining batch.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const DRAMA_ID = 41

const users = db.prepare(`
  SELECT id, username, display_name, role
  FROM users WHERE username IN ('admin','wangbing','yangguo')
`).all()
console.log('users', users)

const drama = db.prepare(`SELECT id, title, team_id, total_episodes FROM dramas WHERE id=?`).get(DRAMA_ID)
console.log('drama', drama)

const eps = db.prepare(`
  SELECT id, episode_number, title, length(COALESCE(script_content,'')) script_len,
         length(COALESCE(content,'')) content_len, status
  FROM episodes
  WHERE drama_id=? AND deleted_at IS NULL AND episode_number IN (11,12,13,14)
  ORDER BY episode_number
`).all(DRAMA_ID)
console.log('\n=== episode rows 11-14 ===')
for (const e of eps) console.log(e)

function shotCode(prompt) {
  const t = String(prompt || '')
  const m = t.match(/\[分镜编号\]\s*[:：]?\s*(\d{1,2}\s*[-－]\s*\d+[A-Za-z]?)/)
  return m ? m[1].replace(/\s+/g, '') : ''
}

function dumpEp(n) {
  const e = db.prepare(`
    SELECT id, episode_number, title FROM episodes
    WHERE drama_id=? AND episode_number=? AND deleted_at IS NULL
  `).get(DRAMA_ID, n)
  console.log(`\n========== EP ${n} ${e?.title || '(missing episode row)'} id=${e?.id || '-'} ==========`)
  if (!e) return

  const sb = db.prepare(`
    SELECT id, status, substr(COALESCE(video_url,''),1,40) video_url,
           length(COALESCE(video_prompt,'')) vprompt_len, deleted_at
    FROM storyboards WHERE episode_id=?
    ORDER BY id
  `).all(e.id)
  console.log('storyboards', sb.length, 'alive', sb.filter((s) => !s.deleted_at).length, 'with_url', sb.filter((s) => s.video_url).length)

  const vids = db.prepare(`
    SELECT v.id, v.user_id, u.username, v.status, v.provider, v.model, v.duration,
           v.created_at, v.completed_at, v.deleted_at,
           COALESCE(v.video_url,'') != '' AS has_url,
           substr(COALESCE(v.prompt,''),1,120) head
    FROM video_generations v
    LEFT JOIN users u ON u.id=v.user_id
    LEFT JOIN storyboards s ON s.id=v.storyboard_id
    WHERE v.drama_id=? AND (s.episode_id=? OR v.prompt LIKE '%' || ? || '%')
    ORDER BY v.id
  `).all(DRAMA_ID, e.id, `[分镜编号]：${n}-`)

  console.log('videos matching bound-or-code', vids.length)
  for (const v of vids) {
    console.log(JSON.stringify({
      id: v.id,
      user: v.username,
      status: v.status,
      provider: v.provider,
      model: v.model,
      dur: v.duration,
      created: v.created_at,
      deleted: v.deleted_at,
      hasUrl: !!v.has_url,
      code: shotCode(v.head) || v.head.replace(/\s+/g, ' ').slice(0, 80),
    }))
  }
}

dumpEp(12)
dumpEp(13)

console.log('\n=== admin-owned drama 41 videos by episode (alive) ===')
const adminEps = db.prepare(`
  SELECT e.episode_number, e.title,
         COUNT(*) total,
         SUM(CASE WHEN v.status IN ('completed','success') THEN 1 ELSE 0 END) ok,
         MIN(v.created_at) first_at,
         MAX(v.created_at) last_at
  FROM video_generations v
  JOIN users u ON u.id=v.user_id
  LEFT JOIN storyboards s ON s.id=v.storyboard_id
  LEFT JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=? AND v.deleted_at IS NULL AND u.username='admin'
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all(DRAMA_ID)
for (const r of adminEps) console.log(r)

console.log('\n=== all users drama 41 ep12/13 owner split ===')
const split = db.prepare(`
  SELECT e.episode_number, u.username, v.status, COUNT(*) c,
         SUM(CASE WHEN v.deleted_at IS NULL THEN 1 ELSE 0 END) alive
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  LEFT JOIN users u ON u.id=v.user_id
  WHERE v.drama_id=? AND e.episode_number IN (12,13)
  GROUP BY e.episode_number, u.username, v.status
  ORDER BY e.episode_number, u.username, v.status
`).all(DRAMA_ID)
for (const r of split) console.log(r)

console.log('\n=== remaining-run shot codes present? 12- / 13- ===')
const codes = db.prepare(`
  SELECT v.id, u.username, e.episode_number, v.status, v.deleted_at, v.created_at,
         substr(v.prompt, instr(v.prompt, '[分镜编号]：')+7, 10) code
  FROM video_generations v
  LEFT JOIN users u ON u.id=v.user_id
  LEFT JOIN storyboards s ON s.id=v.storyboard_id
  LEFT JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=? AND (
    v.prompt LIKE '%[分镜编号]：12-%'
    OR v.prompt LIKE '%[分镜编号]：13-%'
    OR v.prompt LIKE '%第12集%'
    OR v.prompt LIKE '%第13集%'
  )
  ORDER BY v.id
`).all(DRAMA_ID)
console.log('code hits', codes.length)
for (const r of codes) console.log(r)

console.log('\n=== admin remaining batch id 8451-8600 episode coverage ===')
const batch = db.prepare(`
  SELECT e.episode_number, COUNT(*) c,
         SUM(CASE WHEN v.status='completed' THEN 1 ELSE 0 END) ok
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  JOIN users u ON u.id=v.user_id
  WHERE v.drama_id=? AND v.id BETWEEN 8451 AND 8600 AND u.username='admin'
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all(DRAMA_ID)
for (const r of batch) console.log(r)

db.close()
