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

await new Promise((resolve, reject) => {
  conn.exec(`
    python3 - <<'PY'
import sqlite3, json
db=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
db.row_factory=sqlite3.Row
r=db.execute('SELECT id,status,duration,error_msg,task_id,local_path,video_url,updated_at,completed_at FROM video_generations WHERE id=11445').fetchone()
print(json.dumps(dict(r), ensure_ascii=False, default=str))
PY
    echo '---JOURNAL---'
    journalctl -u hongguoduanju --since '2026-10-29 08:26:00' --no-pager | grep -E '11445|3884[0-9]|error|fail|DONE|FAILED' | tail -n 40
  `, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
})
conn.end()
