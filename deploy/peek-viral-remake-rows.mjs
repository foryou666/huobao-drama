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

const py = `
import sqlite3
db=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
db.row_factory=sqlite3.Row
print('RECENT')
for r in db.execute('''
  SELECT id,user_id,status,style,model,substr(COALESCE(prompt,''),1,60) AS prompt,created_at
  FROM video_generations ORDER BY id DESC LIMIT 20
'''):
  print(dict(r))
print('VIRAL_COUNT', db.execute("SELECT count(*) n FROM video_generations WHERE style='viral_remake' AND deleted_at IS NULL").fetchone()['n'])
print('ADMINS')
for r in db.execute("SELECT id,username,role FROM users WHERE role='admin' LIMIT 10"):
  print(dict(r))
print('ADMIN_RECENT')
for r in db.execute('''
  SELECT v.id,v.user_id,v.status,v.style,v.model,v.created_at
  FROM video_generations v
  JOIN users u ON u.id=v.user_id
  WHERE u.role='admin'
  ORDER BY v.id DESC LIMIT 10
'''):
  print(dict(r))
`

await new Promise((resolve, reject) => {
  conn.exec(`python3 - <<'PY'\n${py}\nPY`, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
})
conn.end()
