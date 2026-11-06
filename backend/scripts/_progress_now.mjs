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
  `ps -ef | grep -E 'tailor_remaining_run|tailor-ep7|_erase_8478' | grep -v grep || echo PROCESS_GONE
echo '=== remaining log tail ==='
tail -n 8 /tmp/tailor-remaining.log 2>/dev/null || true
echo '=== ep7 fill log tail ==='
tail -n 6 /tmp/tailor-ep7-fill-73b.log 2>/dev/null || true
python3 - <<'PY'
import sqlite3, re
from collections import defaultdict
c=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
c.row_factory=sqlite3.Row

print('\\n=== #8478 erase ===')
for j in c.execute("""
SELECT id, title, status, instance_type, progress, output_video_path,
       substr(coalesce(error_msg,''),1,120) err, updated_at
FROM video_upscale_jobs WHERE video_generation_id=8478 ORDER BY id
"""):
    print(dict(j))

print('\\n=== ep7 admin ===')
for r in c.execute("""
SELECT v.id, v.status, v.provider, substr(coalesce(v.error_msg,''),1,80) err,
       substr(v.prompt, instr(v.prompt,'[分镜编号]：')+7, 16) code
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=41 AND e.episode_number=7 AND v.user_id=1 AND v.deleted_at IS NULL
ORDER BY v.id
"""):
    print(dict(r))

codes = [
 '5-1A','5-2A','5-3A','6-1A','6-2A','6-3A','6-4A',
 '7-1A','7-2A','7-2B','7-3A','7-3B','7-4A',
 '8-1A','8-2A','8-3A',
 '14-1A','14-2A','14-3A','15-1A','15-2A','15-3A','16-1A','16-2A','16-3A',
 '21-1A','21-2A','21-3A','21-4A',
 '22-2A','22-3A','22-4A','23-1A','23-2A','23-3A','24-1A','24-2A','24-3A',
 '31-1A','31-2A','31-3A','32-1A','32-2A','32-3A','33-1A','33-2A','33-3A',
 '34-1A','34-2A','34-3A','35-1A','35-2A','35-3A','36-1A','36-2A','36-3A',
]
pat = re.compile(r'\\[分镜编号\\]：([0-9]+-[0-9]+[A-Z]?)')
best = {}
for r in c.execute("""
SELECT v.id, v.status, v.user_id, v.provider, v.prompt, e.episode_number
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=41 AND v.deleted_at IS NULL
"""):
    m = pat.search(r['prompt'] or '')
    if not m: continue
    code = m.group(1)
    if code not in codes: continue
    if r['user_id'] != 1: continue
    cur = best.get(code)
    rank = {'completed':3,'processing':2,'pending':2,'failed':1}.get(r['status'],0)
    if not cur or rank > cur['rank'] or (rank==cur['rank'] and r['id']>cur['id']):
        best[code] = {'id': r['id'], 'status': r['status'], 'provider': r['provider'], 'rank': rank, 'ep': r['episode_number']}

print('\\n=== remaining-run shot status (admin) ===')
by_ep = defaultdict(list)
for code in codes:
    st = best.get(code)
    by_ep[int(code.split('-')[0])].append((code, st))
miss=[]
done=fail=busy=0
for ep in sorted(by_ep):
    parts=[]
    for code, st in by_ep[ep]:
        if not st:
            parts.append(code+':MISSING')
            miss.append(code)
        elif st['status']=='completed':
            parts.append(code+':ok#'+str(st['id']))
            done += 1
        elif st['status'] in ('pending','processing'):
            parts.append(code+':'+st['status']+'#'+str(st['id']))
            busy += 1
        else:
            parts.append(code+':'+st['status']+'#'+str(st['id']))
            fail += 1
            miss.append(code)
    print('ep'+str(ep), ' | '.join(parts))
print('summary done', done, 'fail/miss', len(miss), miss, 'busy', busy)

print('\\n=== ep12/13 still huangzhen, not admin ===')
for r in c.execute("""
SELECT e.episode_number, COUNT(*) n, SUM(v.status='completed') ok
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=41 AND e.episode_number IN (12,13) AND v.deleted_at IS NULL
GROUP BY e.episode_number, v.user_id
ORDER BY e.episode_number
"""):
    print(dict(r))
for r in c.execute("""
SELECT e.episode_number, v.user_id, COUNT(*) n, SUM(v.status='completed') ok
FROM video_generations v
JOIN storyboards s ON s.id=v.storyboard_id
JOIN episodes e ON e.id=s.episode_id
WHERE v.drama_id=41 AND e.episode_number IN (12,13) AND v.deleted_at IS NULL
GROUP BY e.episode_number, v.user_id
"""):
    print('by user', dict(r))
c.close()
PY`,
])
