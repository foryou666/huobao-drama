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
import sqlite3, json
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.row_factory=sqlite3.Row
r=c.execute("SELECT id, reference_payload, prompt FROM video_generations WHERE id=8068").fetchone()
print('=== 8068 payload ===')
print(r['reference_payload'])
print('\\n=== 8068 prompt tail 顾老 ===')
p=r['prompt'] or ''
idx=p.find('顾老')
print(p[max(0,idx-200):idx+400] if idx>=0 else p[:500])
print('\\n=== remaining pid ===')
import os
os.system("ps -ef | grep tailor_remaining | grep -v grep || true")
c.close()
PY`,
])
