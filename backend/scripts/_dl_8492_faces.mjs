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

const files = [
  ['评委', '392799d1-a4a7-473d-aa28-bbfec5756ca8.png'],
  ['评委主席', '6d07b85c-5779-4095-919c-ee9045d9d146.png'],
  ['陈老', '1678bd89-1996-4417-9cf7-f5a72c6d156a.png'],
  ['陈老副省长', 'b51d650c-f65e-4025-b0b1-b4e2ced6683e.png'],
  ['协会会长', '227e9579-1ef0-46f5-9b25-409312e5b04c.png'],
  ['负责人', '1e507c26-974f-4450-87df-7157973cb2b2.png'],
  ['省里领导', 'a373e296-6538-45f7-94b8-9bf42ff89827.png'],
]
fs.mkdirSync(path.resolve(deployDir, '../backend/scripts/_8492_faces'), { recursive: true })
for (const [label, name] of files) {
  await run(['download', `/opt/hongguoduanju/data/static/assets/${name}`, `backend/scripts/_8492_faces/${label}.png`])
}

await run([
  'exec',
  `python3 - <<'PY'
import sqlite3
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.row_factory=sqlite3.Row
print('=== 顾老 all dramas ===')
for r in c.execute("SELECT id, drama_id, name, image_url, substr(description,1,120) d FROM characters WHERE name LIKE '%顾老%' AND deleted_at IS NULL"):
    print(dict(r))
print('\\n=== users wangbing ===')
for r in c.execute("SELECT id, username, display_name FROM users WHERE username LIKE '%wang%' OR display_name LIKE '%王%' OR display_name LIKE '%bing%'"):
    print(dict(r))
print('\\n=== 31-2A refs ===')
r=c.execute("SELECT id, reference_payload FROM video_generations WHERE drama_id=41 AND user_id=1 AND deleted_at IS NULL AND prompt LIKE '%31-2A%'").fetchone()
print(r['id'] if r else None, (r['reference_payload'] or '')[:900] if r else None)
print('\\n=== jiangheng drama41 prompts ===')
for r in c.execute("SELECT id, substr(prompt,1,220) ph FROM video_generations WHERE user_id=21 AND drama_id=41 AND deleted_at IS NULL"):
    print(r['id']); print(r['ph']); print('---')
c.close()
PY`,
])
