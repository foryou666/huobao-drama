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
import sqlite3
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.row_factory=sqlite3.Row
v=c.execute("SELECT id, storyboard_id, provider, model, status, task_id, credit_transaction_id, substr(prompt,1,120) ph, substr(prompt,-60) pt FROM video_generations WHERE id=8478").fetchone()
print('=== 8478 ===')
print(dict(v))
print('credit_tx_id', v['credit_transaction_id'])
if v['credit_transaction_id']:
    tx=c.execute('SELECT id, action, amount, summary, created_at, metadata FROM credit_transactions WHERE id=?', (v['credit_transaction_id'],)).fetchone()
    print('linked tx', dict(tx) if tx else None)
print('\\n=== credit txs resource 8478 ===')
for r in c.execute("SELECT id, action, amount, type, summary, created_at FROM credit_transactions WHERE resource_id=8478 ORDER BY id"):
    print(dict(r))
print('\\n=== videos with same jianying needle ===')
for r in c.execute("SELECT id, provider, status, task_id, deleted_at, storyboard_id, created_at FROM video_generations WHERE video_url LIKE '%4a13ed1250eb498f9825c6e1f475e0f6%'"):
    print(dict(r))
print('\\n=== prompt head matches ===')
head=v['ph'][:40]
for r in c.execute("SELECT id, provider, status, task_id, deleted_at, storyboard_id FROM video_generations WHERE prompt LIKE ? ORDER BY id LIMIT 20", (head+'%',)):
    print(dict(r))
print('\\n=== storyboard 3018 ===')
sb=c.execute('SELECT id, scene_number, title, drama_id, episode_id FROM storyboards WHERE id=3018').fetchone()
print(dict(sb) if sb else None)
print('\\n=== recent videos same storyboard or nearby ids with deleted ===')
for r in c.execute("SELECT id, provider, status, task_id, deleted_at, storyboard_id FROM video_generations WHERE storyboard_id=3018 OR id BETWEEN 8474 AND 8485"):
    print(dict(r))
c.close()
print('\\n=== journal grep 8478 ===')
import os,glob
for p in ['/opt/hongguoduanju/backend/logs','/opt/hongguoduanju/logs','/var/log']:
    if os.path.isdir(p):
        print('dir', p, os.listdir(p)[:20])
PY`,
])
