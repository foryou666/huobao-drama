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

const xyqAbs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/services/xyq-web-video.ts')
await run(['upload', xyqAbs, '/opt/hongguoduanju/backend/src/services/xyq-web-video.ts'])
await run(['exec', 'systemctl restart hongguoduanju && sleep 2 && systemctl is-active hongguoduanju'])
const scriptAbs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '_tailor_remaining_run.mjs')
await run(['upload', scriptAbs, '/opt/hongguoduanju/backend/scripts/_tailor_remaining_run.mjs'])
await run([
  'exec',
  `grep -n "ensureApiTrimmedAudioPath" /opt/hongguoduanju/backend/src/services/xyq-web-video.ts | head
test -n "$(grep -n ensureApiTrimmedAudioPath /opt/hongguoduanju/backend/src/services/xyq-web-video.ts)" || { echo MISSING_TRIM; exit 1; }
echo '=== audio durs ==='
python3 - <<'PY'
import subprocess, os
files=[
 'static/assets/12ce6a5e-7551-4b88-8ece-b61877d086c6.mp3',
 'static/assets/5e75623a-e3a4-4e8a-bb80-f45a3c5b1a83.mp3',
 'static/assets/f46c8881-3ed8-4d42-8d37-d6458daf18fb.mp3',
]
root='/opt/hongguoduanju/data'
total=0
for rel in files:
    p=os.path.join(root, rel)
    out=subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0', p], text=True).strip()
    d=float(out)
    total += d
    print(rel.split('/')[-1], round(d,2), 's')
print('TOTAL', round(total,2), 's')
PY
systemctl is-active hongguoduanju
python3 - <<'PY'
import sqlite3, time
from datetime import datetime, timezone
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
row=c.execute("SELECT id, created_at FROM video_generations WHERE user_id=1 ORDER BY id DESC LIMIT 1").fetchone()
c.close()
dt=datetime.fromisoformat(row[1].replace('Z','+00:00'))
elapsed=(datetime.now(timezone.utc)-dt).total_seconds()
print('latest', row[0], 'elapsed', round(elapsed,1))
need=max(0, 61-elapsed)
if need>0:
    print('wait', round(need,1))
    time.sleep(need)
print('WINDOW')
PY
cd /opt/hongguoduanju/backend
rm -f /tmp/tailor-remaining.stop
: > /tmp/tailor-ep7-fill-73b.log
nohup env TAILOR_ONLY_CODES=7-3B TAILOR_LOG=/tmp/tailor-ep7-fill-73b.log npx --yes tsx scripts/_tailor_remaining_run.mjs >/tmp/tailor-ep7-fill-73b.nohup 2>&1 &
echo STARTED_PID=$!
sleep 8
echo '--- log ---'
tail -n 25 /tmp/tailor-ep7-fill-73b.log 2>/dev/null || true
echo '--- nohup ---'
tail -n 25 /tmp/tailor-ep7-fill-73b.nohup 2>/dev/null || true`,
])
