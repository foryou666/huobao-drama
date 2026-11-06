import Database from 'better-sqlite3'
const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
const rows = db.prepare(`
  SELECT v.id, e.episode_number bound, substr(v.prompt,1,220) head
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND v.prompt LIKE '%[分镜编号]：21-%'
`).all()
console.log('shot_board 21 count', rows.length)
for (const r of rows) {
  const shot = String(r.head).match(/\[分镜编号\][^\n]{0,40}/)
  console.log(r.id, 'bound', r.bound, shot && shot[0])
}

const r22 = db.prepare(`
  SELECT v.id, e.episode_number bound, substr(v.prompt,1,250) head
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL
    AND v.prompt LIKE '%[分镜编号]：22-%'
`).all()
console.log('\nshot_board 22 count', r22.length)
for (const r of r22) {
  const shot = String(r.head).match(/\[分镜编号\][^\n]{0,40}/)
  console.log(r.id, 'bound', r.bound, shot && shot[0], String(r.head).replace(/\s+/g,' ').slice(0,180))
}

const r1to10 = db.prepare(`
  SELECT v.id, e.episode_number bound, substr(v.prompt,1,220) head
  FROM video_generations v
  JOIN storyboards s ON s.id=v.storyboard_id
  JOIN episodes e ON e.id=s.episode_id
  WHERE v.drama_id=41 AND v.deleted_at IS NULL AND e.episode_number=1
    AND v.prompt LIKE '%[分镜编号]：10-%'
`).all()
console.log('\n1 bound but shot 10', r1to10.length)
for (const r of r1to10) {
  const shot = String(r.head).match(/\[分镜编号\][^\n]{0,40}/)
  console.log(r.id, shot && shot[0], String(r.head).replace(/\s+/g,' ').slice(0,180))
}
db.close()
