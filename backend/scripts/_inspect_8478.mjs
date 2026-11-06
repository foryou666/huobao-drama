import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const deployDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../deploy')
function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}
const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
}

await run([
  'exec',
  `python3 - <<'PY'
import sqlite3, json
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.row_factory=sqlite3.Row
v=c.execute("""
SELECT id, user_id, drama_id, provider, model, status, task_id, style,
       duration, resolution, created_at, completed_at,
       video_url, minio_url, local_path, substr(coalesce(error_msg,''),1,200) err
FROM video_generations WHERE id=8478
""").fetchone()
print('=== video 8478 ===')
print(dict(v) if v else None)
if v:
    print('video_url', v['video_url'])
    print('local_path', v['local_path'])
    print('minio_url', v['minio_url'])
    print('task_id', v['task_id'])
    print('style', v['style'])
    print('provider', v['provider'], 'model', v['model'])

jobs=c.execute("""
SELECT id, title, status, instance_type, video_generation_id, source_video_path,
       output_video_path, remote_task_id, progress, error_msg, created_at, updated_at
FROM video_upscale_jobs
WHERE video_generation_id=8478
ORDER BY id DESC
""").fetchall()
print('\\n=== upscale/erase jobs ===', len(jobs))
for j in jobs:
    print(dict(j))

print('\\n=== nearby 8470-8485 providers ===')
for r in c.execute("""
SELECT id, provider, model, status, substr(coalesce(style,''),1,80) style,
       substr(coalesce(video_url,''),1,120) url
FROM video_generations WHERE id BETWEEN 8470 AND 8485 ORDER BY id
"""):
    print(dict(r))
c.close()
PY`,
])
