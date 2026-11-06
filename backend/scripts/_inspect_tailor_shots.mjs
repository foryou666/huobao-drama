/**
 * Inspect 神级裁缝 / 天衣神裁 online: per-episode storyboards, shot_plans, videos.
 */
import Database from 'better-sqlite3'

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })

const dramas = db.prepare(`
  SELECT id, title, total_episodes, team_id, status, deleted_at
  FROM dramas
  WHERE title LIKE '%裁缝%' OR title LIKE '%天衣神裁%'
  ORDER BY id
`).all()

console.log('=== dramas ===')
console.log(JSON.stringify(dramas, null, 2))

function countStatus(rows, key = 'status') {
  const m = {}
  for (const r of rows) {
    const k = r[key] || '(empty)'
    m[k] = (m[k] || 0) + 1
  }
  return m
}

for (const d of dramas) {
  if (d.deleted_at) continue
  console.log(`\n========== drama ${d.id} ${d.title} ==========`)

  const eps = db.prepare(`
    SELECT id, episode_number, title,
           length(COALESCE(script_content,'')) AS script_len,
           length(COALESCE(content,'')) AS content_len,
           status, video_url
    FROM episodes
    WHERE drama_id = ? AND deleted_at IS NULL
    ORDER BY episode_number
  `).all(d.id)
  console.log('episodes', eps.length)

  const sbByEp = db.prepare(`
    SELECT e.episode_number,
           COUNT(*) AS sb_total,
           SUM(CASE WHEN s.deleted_at IS NULL THEN 1 ELSE 0 END) AS sb_alive,
           SUM(CASE WHEN s.deleted_at IS NULL AND COALESCE(s.video_url,'') != '' THEN 1 ELSE 0 END) AS sb_has_video,
           SUM(CASE WHEN s.deleted_at IS NULL AND COALESCE(s.composed_image,'') != '' THEN 1 ELSE 0 END) AS sb_has_image,
           SUM(CASE WHEN s.deleted_at IS NULL AND COALESCE(s.video_prompt,'') != '' THEN 1 ELSE 0 END) AS sb_has_vprompt,
           SUM(CASE WHEN s.deleted_at IS NULL AND s.status = 'completed' THEN 1 ELSE 0 END) AS sb_completed
    FROM episodes e
    LEFT JOIN storyboards s ON s.episode_id = e.id
    WHERE e.drama_id = ? AND e.deleted_at IS NULL
    GROUP BY e.episode_number
    ORDER BY e.episode_number
  `).all(d.id)

  const planByEp = db.prepare(`
    SELECT e.episode_number,
           COUNT(p.id) AS plan_total,
           SUM(CASE WHEN p.deleted_at IS NULL THEN 1 ELSE 0 END) AS plan_alive
    FROM episodes e
    LEFT JOIN shot_plans p ON p.episode_id = e.id
    WHERE e.drama_id = ? AND e.deleted_at IS NULL
    GROUP BY e.episode_number
    ORDER BY e.episode_number
  `).all(d.id)

  const vidLinked = db.prepare(`
    SELECT e.episode_number,
           COUNT(*) AS v_total,
           SUM(CASE WHEN v.status IN ('completed','success') THEN 1 ELSE 0 END) AS v_ok,
           SUM(CASE WHEN v.status IN ('completed','success') AND COALESCE(v.video_url,'') != '' THEN 1 ELSE 0 END) AS v_ok_url,
           SUM(CASE WHEN v.status IN ('failed','error') THEN 1 ELSE 0 END) AS v_fail,
           SUM(CASE WHEN v.status NOT IN ('completed','success','failed','error') THEN 1 ELSE 0 END) AS v_other
    FROM video_generations v
    JOIN storyboards s ON s.id = v.storyboard_id AND s.deleted_at IS NULL
    JOIN episodes e ON e.id = s.episode_id AND e.deleted_at IS NULL
    WHERE v.drama_id = ? AND v.deleted_at IS NULL
    GROUP BY e.episode_number
    ORDER BY e.episode_number
  `).all(d.id)

  const vidAll = db.prepare(`
    SELECT COUNT(*) AS c,
           SUM(CASE WHEN storyboard_id IS NULL THEN 1 ELSE 0 END) AS no_sb,
           SUM(CASE WHEN status IN ('completed','success') THEN 1 ELSE 0 END) AS ok,
           SUM(CASE WHEN COALESCE(video_url,'') != '' THEN 1 ELSE 0 END) AS has_url
    FROM video_generations
    WHERE drama_id = ? AND deleted_at IS NULL
  `).get(d.id)
  console.log('videos_all', vidAll)

  const vidByStatus = db.prepare(`
    SELECT status, COUNT(*) AS c
    FROM video_generations
    WHERE drama_id = ? AND deleted_at IS NULL
    GROUP BY status
  `).all(d.id)
  console.log('videos_status', vidByStatus)

  const sbStatus = db.prepare(`
    SELECT s.status, COUNT(*) AS c
    FROM storyboards s
    JOIN episodes e ON e.id = s.episode_id
    WHERE e.drama_id = ? AND e.deleted_at IS NULL AND s.deleted_at IS NULL
    GROUP BY s.status
  `).all(d.id)
  console.log('storyboard_status', sbStatus)

  const planMap = new Map(planByEp.map((r) => [r.episode_number, r]))
  const vidMap = new Map(vidLinked.map((r) => [r.episode_number, r]))
  const epMap = new Map(eps.map((r) => [r.episode_number, r]))

  const rows = []
  for (const sb of sbByEp) {
    const ep = epMap.get(sb.episode_number) || {}
    const plan = planMap.get(sb.episode_number) || {}
    const vid = vidMap.get(sb.episode_number) || { v_total: 0, v_ok: 0, v_ok_url: 0, v_fail: 0, v_other: 0 }
    rows.push({
      ep: sb.episode_number,
      title: ep.title || '',
      script_len: ep.script_len || 0,
      plans: plan.plan_alive || 0,
      sb: sb.sb_alive || 0,
      sb_video: sb.sb_has_video || 0,
      sb_image: sb.sb_has_image || 0,
      sb_vprompt: sb.sb_has_vprompt || 0,
      sb_completed: sb.sb_completed || 0,
      v_total: vid.v_total || 0,
      v_ok: vid.v_ok || 0,
      v_ok_url: vid.v_ok_url || 0,
      v_fail: vid.v_fail || 0,
      v_other: vid.v_other || 0,
    })
  }

  console.log('\n--- per episode ---')
  console.log('ep\ttitle\tscript\tplans\tsb\tsb_vid\tsb_img\tv_ok\tv_total\tv_fail')
  for (const r of rows) {
    console.log([
      r.ep,
      r.title,
      r.script_len,
      r.plans,
      r.sb,
      r.sb_video,
      r.sb_image,
      r.v_ok,
      r.v_total,
      r.v_fail,
    ].join('\t'))
  }

  const done = rows.filter((r) => r.v_ok > 0 && r.v_ok >= r.sb && r.sb > 0)
  const partial = rows.filter((r) => r.v_ok > 0 && !(r.v_ok >= r.sb && r.sb > 0))
  const none = rows.filter((r) => r.v_ok === 0)
  const noSb = rows.filter((r) => r.sb === 0)

  console.log('\n=== summary ===')
  console.log(JSON.stringify({
    drama_id: d.id,
    title: d.title,
    episodes: rows.length,
    with_script: rows.filter((r) => r.script_len > 100).length,
    with_plans: rows.filter((r) => r.plans > 0).length,
    with_storyboards: rows.filter((r) => r.sb > 0).length,
    with_completed_videos: rows.filter((r) => r.v_ok > 0).length,
    fully_videoed: done.map((r) => r.ep),
    partial_videoed: partial.map((r) => ({ ep: r.ep, sb: r.sb, v_ok: r.v_ok })),
    no_videos: none.map((r) => r.ep),
    no_storyboards: noSb.map((r) => r.ep),
  }, null, 2))
}

db.close()
