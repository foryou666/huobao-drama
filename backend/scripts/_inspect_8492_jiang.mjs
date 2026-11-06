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
print('=== tailor dramas ===')
for r in c.execute("SELECT id, title, team_id FROM dramas WHERE deleted_at IS NULL AND (title LIKE '%裁缝%' OR title LIKE '%神级%' OR title LIKE '%天衣%')"):
    print(dict(r))
print('\\n=== jiangheng videos 31-3A / 顾老 / 提名 ===')
for r in c.execute("""
SELECT v.id, v.drama_id, v.status, v.local_path, substr(v.prompt,1,180) ph
FROM video_generations v
WHERE v.user_id=21 AND v.deleted_at IS NULL
  AND (v.prompt LIKE '%31-3A%' OR v.prompt LIKE '%我提名%' OR v.prompt LIKE '%顾老%' OR v.prompt LIKE '%因不可抗力%' OR v.prompt LIKE '%第二套方案%')
ORDER BY v.id DESC LIMIT 30
"""):
    print(dict(r))
print('\\n=== jiangheng video count by drama ===')
for r in c.execute("""
SELECT v.drama_id, d.title, COUNT(*) n, SUM(v.status='completed') ok
FROM video_generations v
LEFT JOIN dramas d ON d.id=v.drama_id
WHERE v.user_id=21 AND v.deleted_at IS NULL
GROUP BY v.drama_id
"""):
    print(dict(r))
print('\\n=== any user 31-3A besides admin ===')
for r in c.execute("""
SELECT v.id, v.user_id, u.display_name, v.drama_id, d.title, v.status
FROM video_generations v
LEFT JOIN users u ON u.id=v.user_id
LEFT JOIN dramas d ON d.id=v.drama_id
WHERE v.deleted_at IS NULL AND v.prompt LIKE '%31-3A%'
ORDER BY v.id
"""):
    print(dict(r))
print('\\n=== 8492 refs payload ===')
r=c.execute("SELECT reference_payload, reference_image_urls FROM video_generations WHERE id=8492").fetchone()
print('payload', (r['reference_payload'] or '')[:800] if r else None)
print('images', r['reference_image_urls'] if r else None)
c.close()
PY`,
])
