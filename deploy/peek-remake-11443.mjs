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
import sqlite3, json, os, glob
db=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
db.row_factory=sqlite3.Row
cols=[c[1] for c in db.execute('PRAGMA table_info(video_generations)').fetchall()]
print('COLS', cols)
r=db.execute('SELECT * FROM video_generations WHERE id=11443').fetchone()
if not r:
  print('NOT_FOUND')
else:
  d=dict(r)
  for k,v in list(d.items()):
    if v is not None and len(str(v))>1500:
      d[k]=str(v)[:1500]+'…'
  print(json.dumps(d, ensure_ascii=False, indent=2, default=str))

# journal around failure time
print('---JOURNAL---')
os.system("journalctl -u hongguoduanju --since '2026-10-29 00:00:00' --until '2026-10-29 01:00:00' --no-pager 2>/dev/null | rg -n '11443|wan3|viral.remake|error|fail|blobdraw' -i | tail -n 80")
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
