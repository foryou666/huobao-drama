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
  `ps -ef | grep -E 'tailor_remaining_run|tailor-ep7' | grep -v grep || echo PROCESS_GONE
echo '=== 73b log tail ==='
tail -n 20 /tmp/tailor-ep7-fill-73b.log 2>/dev/null || true
echo '=== db ==='
python3 - <<'PY'
import sqlite3
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
rows=c.execute("""
SELECT v.id, v.status, v.provider, v.model, v.created_at, v.completed_at,
       substr(coalesce(v.error_msg,''),1,160),
       substr(v.prompt, instr(v.prompt,'[分镜编号]：')+7, 12)
FROM video_generations v
WHERE v.drama_id=41 AND v.deleted_at IS NULL
  AND (v.prompt LIKE '%[分镜编号]：7-2B%' OR v.prompt LIKE '%[分镜编号]：7-3B%')
ORDER BY v.id
""").fetchall()
print('fill rows', len(rows))
for r in rows: print(r)
print('ep7 all', c.execute("""
SELECT v.id, v.status, substr(v.prompt, instr(v.prompt,'[分镜编号]：')+7, 8)
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=41 AND e.episode_number=7 AND v.deleted_at IS NULL
ORDER BY v.id
""").fetchall())
print('latest admin', c.execute("SELECT id, created_at FROM video_generations WHERE user_id=1 ORDER BY id DESC LIMIT 3").fetchall())
c.close()
PY`,
])
