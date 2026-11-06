import Database from 'better-sqlite3'

const dbPath = process.env.DB_PATH || '/opt/hongguoduanju/data/huobao_drama.db'
const db = new Database(dbPath, { readonly: true })

const rows = db.prepare(`
  SELECT id, model, status, error_msg, reference_payload, created_at
  FROM video_generations
  WHERE provider = 'xyq_web'
  ORDER BY id DESC
  LIMIT 500
`).all()

let withAudioInPayload = 0
let completedWithAudio = 0
let failedWithAudio = 0
const samples = []

for (const row of rows) {
  const raw = row.reference_payload
  if (!raw) continue
  let parsed
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    continue
  }
  const list = Array.isArray(parsed) ? parsed : (parsed?.content_refs || parsed?.refs || [])
  const audios = (Array.isArray(list) ? list : []).filter(r => String(r?.type || '').toLowerCase() === 'audio')
  if (!audios.length) continue
  withAudioInPayload += 1
  if (row.status === 'completed') completedWithAudio += 1
  if (row.status === 'failed') failedWithAudio += 1
  if (samples.length < 8) {
    samples.push({
      id: row.id,
      model: row.model,
      status: row.status,
      audioCount: audios.length,
      error: row.error_msg?.slice(0, 120) || null,
      created_at: row.created_at,
    })
  }
}

console.log('=== S通道5(xyq_web) 历史任务含参考音频 ===')
console.log('最近500条中 reference_payload 含 audio:', withAudioInPayload)
console.log('其中 completed:', completedWithAudio)
console.log('其中 failed:', failedWithAudio)
if (samples.length) {
  console.log('\n样本:')
  for (const s of samples) console.log(JSON.stringify(s))
} else {
  console.log('\n无含 audio 的 reference_payload（前端过滤导致预期为0）')
}

db.close()
