import Database from 'better-sqlite3'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const db = new Database(dbPath, { readonly: true })

const rows = db.prepare(`
  SELECT v.id, v.user_id, u.username, u.display_name, v.model, v.status, v.error_msg,
         v.prompt, v.task_id, v.style, v.duration, v.resolution, v.aspect_ratio,
         v.reference_payload, v.reference_mode, v.created_at, v.updated_at
  FROM video_generations v
  LEFT JOIN users u ON u.id = v.user_id
  WHERE v.provider = 'xyq_web'
  ORDER BY v.id DESC
  LIMIT 15
`).all()

console.log('=== 通道5(xyq_web) 最近 15 条任务 ===')
for (const r of rows) {
  let refSummary = ''
  try {
    const raw = r.reference_payload
    if (raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
      const list = Array.isArray(parsed) ? parsed : (parsed?.content_refs || [])
      const imgs = list.filter(x => x?.type === 'image').length
      const vids = list.filter(x => x?.type === 'video').length
      const auds = list.filter(x => x?.type === 'audio').length
      refSummary = ` refs=${imgs}图/${auds}音/${vids}视频`
    }
  } catch { /* ignore */ }
  const name = r.display_name || r.username || r.user_id
  console.log(`#${r.id} ${r.status} model=${r.model} user=${name}${refSummary}`)
  console.log(`  created=${r.created_at} updated=${r.updated_at}`)
  if (r.error_msg) console.log(`  error=${String(r.error_msg).slice(0, 500)}`)
  if (r.task_id) console.log(`  task_id=${String(r.task_id).slice(0, 120)}`)
  if (r.status === 'failed' || r.status === 'processing' || r.status === 'pending') {
    console.log(`  prompt=${String(r.prompt || '').slice(0, 200).replace(/\n/g, ' ')}`)
  }
  console.log('')
}

const latestFailed = rows.find(r => r.status === 'failed') || null
if (latestFailed) {
  console.log('=== 最新失败任务详情 #' + latestFailed.id + ' ===')
  console.log(JSON.stringify({
    id: latestFailed.id,
    user: latestFailed.display_name || latestFailed.username,
    model: latestFailed.model,
    status: latestFailed.status,
    error_msg: latestFailed.error_msg,
    task_id: latestFailed.task_id,
    style: latestFailed.style,
    duration: latestFailed.duration,
    resolution: latestFailed.resolution,
    aspect_ratio: latestFailed.aspect_ratio,
    reference_mode: latestFailed.reference_mode,
    created_at: latestFailed.created_at,
    updated_at: latestFailed.updated_at,
    prompt_len: String(latestFailed.prompt || '').length,
    reference_payload: latestFailed.reference_payload,
  }, null, 2))
}

db.close()
