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
  `ps -ef | grep -E '_tailor_remaining_run|_tailor_remaining' | grep -v grep || echo PROCESS_GONE
echo '=== log ==='
tail -n 40 /tmp/tailor-ep7-fill-73b.log
echo '=== db 8546 ==='
python3 - <<'PY'
import sqlite3
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.row_factory=sqlite3.Row
r=c.execute("SELECT id,status,provider,task_id,substr(coalesce(error_msg,''),1,160) err,updated_at FROM video_generations WHERE id=8546").fetchone()
print(dict(r) if r else None)
c.close()
PY`,
])
