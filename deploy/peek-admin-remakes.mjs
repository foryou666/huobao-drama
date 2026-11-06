import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

const py = `
import sqlite3, json
db=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
db.row_factory=sqlite3.Row
rows=db.execute('''
  SELECT id, user_id, status, style, model, prompt, image_url, reference_image_urls, reference_payload,
         local_path, video_url, duration, created_at
  FROM video_generations
  WHERE deleted_at IS NULL
    AND (
      style='viral_remake'
      OR (model='wan3.0-video' AND prompt LIKE '严格跟随@视频1%')
    )
  ORDER BY id DESC
  LIMIT 20
''').fetchall()
print('COUNT', len(rows))
for r in rows:
  d=dict(r)
  # truncate huge fields for readability but keep enough
  for k in ('prompt','reference_payload','reference_image_urls'):
    if d.get(k) and len(str(d[k]))>800:
      d[k]=str(d[k])[:800]+'…'
  print('---')
  print(json.dumps(d, ensure_ascii=False, indent=2))
`

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve)
  conn.on('error', reject)
  conn.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 60000,
  })
})

await new Promise((resolve, reject) => {
  conn.exec(`python3 - <<'PY'\n${py}\nPY`, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
})
conn.end()
