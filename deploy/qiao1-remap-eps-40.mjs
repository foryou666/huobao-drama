import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db')
db.pragma('busy_timeout = 30000')

const LETTERS = ['A', 'B', 'C', 'D']
const ts = new Date().toISOString().replace('T', ' ').slice(0, 19)
const ep1 = db.prepare(`
  SELECT image_config_id, video_config_id, audio_config_id
  FROM episodes WHERE drama_id=32 AND episode_number=1 AND (deleted_at IS NULL OR deleted_at='')
`).get()

function ensureEpisode(n) {
  const row = db.prepare(`
    SELECT id FROM episodes
    WHERE drama_id=32 AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')
  `).get(n)
  if (row) return row.id
  const info = db.prepare(`
    INSERT INTO episodes (drama_id,episode_number,title,status,image_config_id,video_config_id,audio_config_id,created_at,updated_at)
    VALUES (32,?,?,'draft',?,?,?,?,?)
  `).run(n, `第${n}集`, ep1?.image_config_id ?? null, ep1?.video_config_id ?? null, ep1?.audio_config_id ?? null, ts, ts)
  return Number(info.lastInsertRowid)
}

function assign(index) {
  if (index === 0) return { epNum: 40, letter: 'A', sbNum: 1 }
  const i = index - 1
  const epNum = 41 + Math.floor(i / 4)
  const slot = i % 4
  return { epNum, letter: LETTERS[slot], sbNum: slot + 1 }
}

const rows = db.prepare(`
  SELECT v.id, v.storyboard_id, v.prompt
  FROM video_generations v
  WHERE v.user_id=14 AND v.drama_id=32 AND v.id>=6943
    AND (v.deleted_at IS NULL OR v.deleted_at='')
  ORDER BY v.id
`).all()

if (!rows.length) throw new Error('no videos')
if (rows[0].id !== 6943) throw new Error(`first id is ${rows[0].id} expected 6943`)

const lastAssign = assign(rows.length - 1)
const maxEp = lastAssign.epNum

const txn = db.transaction(() => {
  for (let n = 40; n <= maxEp; n++) ensureEpisode(n)

  const updSb = db.prepare(`
    UPDATE storyboards SET episode_id=?, storyboard_number=?, title=?, updated_at=?
    WHERE id=?
  `)
  const updPrompt = db.prepare(`
    UPDATE video_generations SET prompt=?, updated_at=? WHERE id=?
  `)

  const summary = []
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const { epNum, letter, sbNum } = assign(i)
    const code = `${epNum}-1${letter}`
    const epId = ensureEpisode(epNum)
    const m = String(r.prompt || '').match(/【第\d+集｜[^｜]+｜([^】]*)】/)
    const title = (m?.[1] || '').trim() || code
    const newPrompt = String(r.prompt || '').replace(
      /【第\d+集｜\d{1,2}-\d{1,2}[A-Z]｜/,
      `【第${epNum}集｜${code}｜`,
    )
    if (r.storyboard_id) {
      updSb.run(epId, sbNum, title, ts, r.storyboard_id)
    }
    if (newPrompt !== r.prompt) {
      updPrompt.run(newPrompt, ts, r.id)
    }
    summary.push(`#${r.id} -> ep${epNum} ${code} sb=${r.storyboard_id}/${sbNum}`)
  }

  db.prepare(`UPDATE dramas SET total_episodes=?, updated_at=? WHERE id=32`).run(
    Math.max(maxEp, 30),
    ts,
  )
  return summary
})

const summary = txn()
console.log(`remapped ${summary.length} videos maxEp=${maxEp}`)
console.log(summary.slice(0, 8).join('\n'))
console.log('...')
console.log(summary.slice(-8).join('\n'))

const check = db.prepare(`
  SELECT e.episode_number, count(*) c
  FROM video_generations v
  JOIN storyboards s ON s.id = v.storyboard_id
  JOIN episodes e ON e.id = s.episode_id
  WHERE v.user_id=14 AND v.drama_id=32 AND v.id>=6943
    AND (v.deleted_at IS NULL OR v.deleted_at='')
  GROUP BY e.episode_number
  ORDER BY e.episode_number
`).all()
for (const r of check) console.log(`ep${r.episode_number}\t${r.c} clips`)
db.close()
