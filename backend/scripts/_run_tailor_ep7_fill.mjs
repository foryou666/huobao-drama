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
await run(['exec', 'kill 1454996 1455027 1455038 2>/dev/null || true; sleep 1; echo killed'])
await run([
  'exec',
  `python3 - <<'PY'
import sqlite3, time
from datetime import datetime, timezone

def latest():
    c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
    row=c.execute("SELECT id, created_at FROM video_generations WHERE user_id=1 ORDER BY id DESC LIMIT 1").fetchone()
    c.close()
    dt=datetime.fromisoformat(row[1].replace('Z','+00:00'))
    elapsed=(datetime.now(timezone.utc)-dt).total_seconds()
    return row[0], elapsed

deadline=time.time()+180
while time.time()<deadline:
    vid, elapsed = latest()
    print('latest', vid, 'elapsed', round(elapsed,1), flush=True)
    if elapsed >= 60.8:
        print('WINDOW', flush=True)
        break
    time.sleep(min(max(60.8-elapsed, 0.2), 2.5))
else:
    raise SystemExit('no submit window')
PY
cd /opt/hongguoduanju/backend
rm -f /tmp/tailor-remaining.stop
: > /tmp/tailor-ep7-fill-73b.log
nohup env TAILOR_ONLY_CODES=7-3B TAILOR_LOG=/tmp/tailor-ep7-fill-73b.log npx --yes tsx scripts/_tailor_remaining_run.mjs >/tmp/tailor-ep7-fill-73b.nohup 2>&1 &
echo STARTED_PID=$!
sleep 6
echo '--- log ---'
tail -n 20 /tmp/tailor-ep7-fill-73b.log 2>/dev/null || true
echo '--- nohup ---'
tail -n 20 /tmp/tailor-ep7-fill-73b.nohup 2>/dev/null || true`,
])
