import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import { createRequire } from 'module'

const APP = process.env.APP_DIR || '/opt/hongguoduanju'
process.chdir(path.join(APP, 'backend'))
const require = createRequire(path.join(APP, 'backend/package.json'))
const Database = require('better-sqlite3')

const db = new Database(path.join(APP, 'data/huobao_drama.db'), { readonly: true })
const row = db.prepare('SELECT id,status,model,duration,task_id,config_id,image_url,reference_image_urls,reference_payload,error_msg FROM video_generations WHERE id=11767').get()
const cfg = db.prepare('SELECT id,base_url,api_key,settings FROM ai_service_configs WHERE id=?').get(row.config_id)
const src = path.join(APP, 'data', String(row.image_url || '').replace(/^\/+/, ''))
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', src], { encoding: 'utf8' })
let payload = []
try { payload = JSON.parse(row.reference_payload || '[]') } catch { payload = [] }
console.log('ROW', JSON.stringify({
  id: row.id,
  status: row.status,
  model: row.model,
  duration: row.duration,
  task_id: row.task_id,
  image_url: row.image_url,
  refs_images: row.reference_image_urls,
  err: row.error_msg,
  payload_types: payload.map((x) => `${x.type}:${String(x.url || '').slice(-50)}`),
  src_exists: fs.existsSync(src),
  ffprobe: String(probe.stdout || '').trim() || String(probe.stderr || '').trim(),
}, null, 2))
const base = String(cfg.base_url || 'https://operation.spark-hub.cn/task-api').replace(/\/+$/, '')
const url = `${base}/task/query_task/${encodeURIComponent(row.task_id)}`
const res = await fetch(url, { headers: { Accept: 'application/json', 'X-API-Key': cfg.api_key } })
const text = await res.text()
console.log('UPSTREAM_STATUS', res.status)
console.log(text.slice(0, 8000))
