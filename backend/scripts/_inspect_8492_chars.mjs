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
print('=== users like 姜 ===')
for r in c.execute("SELECT id, username, display_name FROM users WHERE username LIKE '%jiang%' OR display_name LIKE '%姜%' OR display_name LIKE '%恒%'"):
    print(dict(r))
print('\\n=== drama41 characters ===')
for r in c.execute("SELECT id, name, role, image_url, substr(description,1,80) d FROM characters WHERE drama_id=41 AND deleted_at IS NULL ORDER BY id"):
    print(dict(r))
print('\\n=== wangbing / team2 31-3A / 组委会 / 我提名 ===')
for r in c.execute("""
SELECT v.id, v.user_id, u.username, u.display_name, v.drama_id, v.status, substr(v.prompt,1,160) ph
FROM video_generations v
LEFT JOIN users u ON u.id=v.user_id
WHERE v.deleted_at IS NULL
  AND (v.prompt LIKE '%31-3A%' OR v.prompt LIKE '%组委会办公%' OR v.prompt LIKE '%我提名%' OR v.prompt LIKE '%第二套方案%' OR v.prompt LIKE '%因不可抗力%')
ORDER BY v.id
"""):
    print(dict(r))
print('\\n=== 8492 full ===')
r=c.execute("""
SELECT v.id, v.status, v.provider, v.model, v.user_id, s.shot_number, s.title, length(v.prompt) plen
FROM video_generations v
LEFT JOIN storyboards s ON s.id=v.storyboard_id
WHERE v.id=8492
""").fetchone()
print(dict(r) if r else None)
print('\\n=== 31-2A admin clip ===')
for r in c.execute("""
SELECT v.id, v.status, v.local_path, substr(v.prompt,1,120) ph
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=41 AND v.user_id=1 AND v.deleted_at IS NULL AND e.episode_number=31 AND v.prompt LIKE '%31-2A%'
"""):
    print(dict(r))
c.close()
PY`,
])
