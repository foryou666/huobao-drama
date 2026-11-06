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
import sqlite3, json, re
db=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
db.row_factory=sqlite3.Row

# 1) 四条目标成片
ids=(11441,11442,11444,11445)
print('=== gens ===')
for i in ids:
  r=db.execute('SELECT id,status,prompt,image_url,reference_payload,created_at FROM video_generations WHERE id=?',(i,)).fetchone()
  if not r:
    print(i,'MISSING'); continue
  d=dict(r)
  blob=json.dumps(d, ensure_ascii=False)
  urls=re.findall(r'https?://[^\\s\"\\']+', blob)
  print('---', i, 'status', d['status'])
  print('image_url', d.get('image_url'))
  print('urls_in_row', urls[:20])

# 2) 表里是否有 share/source url 类字段
print('=== cols ===')
print([c[1] for c in db.execute('PRAGMA table_info(video_generations)').fetchall()])

# 3) 搜全库可疑抖音链接
print('=== search douyin in recent remakes ===')
rows=db.execute('''
  SELECT id, prompt, image_url, reference_payload, style, created_at
  FROM video_generations
  WHERE style='viral_remake' OR model='wan3.0-video'
  ORDER BY id DESC LIMIT 30
''').fetchall()
for r in rows:
  d=dict(r)
  text=json.dumps(d, ensure_ascii=False)
  if 'douyin' in text.lower() or 'v.douyin' in text.lower() or '抖音' in text:
    print('HIT', d['id'], re.findall(r'https?://[^\\s\"\\']+', text)[:10])

# 4) 其它表名可能存 prepare 记录
print('=== tables ===')
tabs=[t[0] for t in db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
for t in tabs:
  if any(k in t.lower() for k in ('remake','viral','share','download','vidtidy','douyin')):
    print('table', t)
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
