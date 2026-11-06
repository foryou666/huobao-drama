import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })

console.log('dramas_cols', db.prepare('PRAGMA table_info(dramas)').all().map((c) => c.name).join(','))
console.log('episodes_cols', db.prepare('PRAGMA table_info(episodes)').all().map((c) => c.name).join(','))

const dramas = db.prepare(`
  SELECT *
  FROM dramas
  WHERE deleted_at IS NULL
    AND (title LIKE '%女继承%' OR title LIKE '%Heiress%' OR title LIKE '%背叛%')
  ORDER BY id
`).all()
console.log('dramas', JSON.stringify(dramas, null, 2))

for (const d of dramas) {
  const eps = db.prepare(`
    SELECT *
    FROM episodes
    WHERE drama_id = ? AND deleted_at IS NULL
    ORDER BY episode_number
  `).all(d.id)
  console.log('drama', d.id, 'episodes', eps.length)
  console.log('eps_sample', JSON.stringify(eps.slice(0, 8), null, 2))

  const vg = db.prepare(`
    SELECT COUNT(*) AS c,
           SUM(CASE WHEN storyboard_id IS NULL THEN 1 ELSE 0 END) AS no_sb,
           SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS ok,
           SUM(CASE WHEN video_url IS NOT NULL AND video_url != '' THEN 1 ELSE 0 END) AS has_url
    FROM video_generations
    WHERE drama_id = ? AND deleted_at IS NULL
  `).get(d.id)
  console.log('videos', vg)

  const byProv = db.prepare(`
    SELECT provider, COUNT(*) AS c,
           SUM(CASE WHEN storyboard_id IS NULL THEN 1 ELSE 0 END) AS no_sb
    FROM video_generations
    WHERE drama_id = ? AND deleted_at IS NULL
    GROUP BY provider
  `).all(d.id)
  console.log('by_provider', byProv)

  const linked = db.prepare(`
    SELECT e.episode_number, COUNT(*) AS c
    FROM video_generations v
    JOIN storyboards s ON s.id = v.storyboard_id AND s.deleted_at IS NULL
    JOIN episodes e ON e.id = s.episode_id AND e.deleted_at IS NULL
    WHERE v.drama_id = ? AND v.deleted_at IS NULL
    GROUP BY e.episode_number
    ORDER BY e.episode_number
  `).all(d.id)
  console.log('linked_by_ep', linked)

  const sample = db.prepare(`
    SELECT id, provider, status, storyboard_id,
           substr(COALESCE(prompt,''),1,120) AS prompt_head,
           created_at
    FROM video_generations
    WHERE drama_id = ? AND deleted_at IS NULL
    ORDER BY id DESC
    LIMIT 8
  `).all(d.id)
  console.log('sample_videos', JSON.stringify(sample, null, 2))
}
