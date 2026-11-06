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
import sqlite3, time, os
for i in range(40):
    c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
    r=c.execute("SELECT id,status,provider,model,task_id,error_msg,local_path FROM video_generations WHERE id=8492").fetchone()
    c.close()
    print(time.strftime('%H:%M:%S'), r)
    if r and r[1] in ('completed','failed'):
        break
    print('--- log ---')
    os.system('tail -n 8 /tmp/tailor-313a.log 2>/dev/null || true')
    time.sleep(15)
else:
    raise SystemExit('timeout')
print('DONE')
print('--- final log ---')
os.system('tail -n 30 /tmp/tailor-313a.log 2>/dev/null || true')
os.system('tail -n 20 /tmp/tailor-313a.nohup 2>/dev/null || true')
PY`,
])
