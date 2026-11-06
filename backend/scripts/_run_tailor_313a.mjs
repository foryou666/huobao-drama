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

const scriptAbs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tailor_remaining_run.mjs')
await run(['upload', scriptAbs, '/opt/hongguoduanju/backend/scripts/_tailor_remaining_run.mjs'])
await run([
  'exec',
  `python3 - <<'PY'
import sqlite3
from datetime import datetime, timezone
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.execute("UPDATE characters SET image_url=?, updated_at=datetime('now') WHERE id=771 AND drama_id=41",
          ('static/uploads/cc9adfd6-5efe-464c-98fd-80a5c7dbd78c.png',))
c.commit()
row=c.execute("SELECT id,name,image_url FROM characters WHERE id=771").fetchone()
print('character771', row)
latest=c.execute("SELECT id, created_at FROM video_generations WHERE user_id=1 ORDER BY id DESC LIMIT 1").fetchone()
print('latest_admin', latest)
dt=datetime.fromisoformat(latest[1].replace('Z','+00:00'))
elapsed=(datetime.now(timezone.utc)-dt).total_seconds()
print('elapsed', round(elapsed,1))
c.close()
PY
grep -n "A.gu" /opt/hongguoduanju/backend/scripts/_tailor_remaining_run.mjs | head
ps -ef | grep tailor_remaining | grep -v grep || true
cd /opt/hongguoduanju/backend
python3 - <<'PY'
import sqlite3, time
from datetime import datetime, timezone
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
row=c.execute("SELECT id, created_at FROM video_generations WHERE user_id=1 ORDER BY id DESC LIMIT 1").fetchone()
c.close()
dt=datetime.fromisoformat(row[1].replace('Z','+00:00'))
elapsed=(datetime.now(timezone.utc)-dt).total_seconds()
need=max(0, 61-elapsed)
print('wait', round(need,1))
if need>0:
    time.sleep(need)
print('WINDOW')
PY
rm -f /tmp/tailor-remaining.stop
: > /tmp/tailor-313a.log
nohup env TAILOR_ONLY_CODES=31-3A TAILOR_FORCE=31-3A TAILOR_LOG=/tmp/tailor-313a.log npx --yes tsx scripts/_tailor_remaining_run.mjs >/tmp/tailor-313a.nohup 2>&1 &
echo STARTED_PID=$!
sleep 10
echo '--- log ---'
tail -n 40 /tmp/tailor-313a.log 2>/dev/null || true
echo '--- nohup ---'
tail -n 40 /tmp/tailor-313a.nohup 2>/dev/null || true`,
])
