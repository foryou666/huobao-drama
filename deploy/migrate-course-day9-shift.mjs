/**
 * 线上：原第9–32天作业顺延 +1 → 第10–33；并回填复刻 style
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

const py = `
import sqlite3
from datetime import datetime, timezone
DB='/opt/hongguoduanju/data/huobao_drama.db'
CID='comic_drama_30d'
now=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3]+'Z'
db=sqlite3.connect(DB)
db.row_factory=sqlite3.Row

# 幂等：若已有 day=33 或 day=9 且 task_key like d9_remake，则可能已迁
has33=db.execute('SELECT COUNT(*) n FROM course_task_submissions WHERE course_id=? AND day=33',(CID,)).fetchone()['n']
has_remake_key=db.execute("SELECT COUNT(*) n FROM course_task_submissions WHERE course_id=? AND task_key LIKE 'd9_remake_%'",(CID,)).fetchone()['n']
max_day=db.execute('SELECT COALESCE(MAX(day),0) n FROM course_task_submissions WHERE course_id=?',(CID,)).fetchone()['n']
print(f'before max_day={max_day} has33={has33} remake_keys={has_remake_key}')

if max_day >= 33 or has33 > 0:
  print('SKIP_SHIFT already looks shifted')
else:
  # 从大到小 +1，避免冲突
  for d in range(32, 8, -1):
    cur=db.execute('UPDATE course_task_submissions SET day=?, updated_at=? WHERE course_id=? AND day=?',(d+1, now, CID, d))
    if cur.rowcount:
      print(f'  day {d} -> {d+1} rows={cur.rowcount}')
  db.commit()
  print('SHIFT_OK')

# 回填复刻作品 style
cur=db.execute("""
  UPDATE video_generations
  SET style='viral_remake'
  WHERE deleted_at IS NULL
    AND (style IS NULL OR style='')
    AND model='wan3.0-video'
    AND prompt LIKE '严格跟随@视频1%'
""")
print(f'backfill_viral_style rows={cur.rowcount}')
db.commit()

print('AFTER_BY_DAY')
for row in db.execute('SELECT day, COUNT(*) c FROM course_task_submissions WHERE course_id=? GROUP BY day ORDER BY day',(CID,)):
  print(f"  day={row['day']} count={row['c']}")
print('VIRAL_COUNT', db.execute("SELECT count(*) n FROM video_generations WHERE style='viral_remake' AND deleted_at IS NULL").fetchone()['n'])
db.close()
print('MIGRATE_OK')
`

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve)
  conn.on('error', reject)
  conn.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 60000,
  })
})

function exec(command, timeout = 120000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve(stdout)
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
    })
  })
}

function upload(local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
try {
  console.log('==> 上传课表与复刻后端')
  for (const rel of [
    'backend/src/data/comic-course-curriculum.ts',
    'backend/src/routes/viral-remake.ts',
    'backend/src/services/video-generation.ts',
    'backend/src/services/viral-remake.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(path.join(path.resolve(deployDir, '..'), rel), tmp)
    await exec(`mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  console.log('==> 迁移作业 day + 回填 style')
  await exec(`python3 - <<'PY'\n${py}\nPY`)

  await exec(`
    systemctl restart hongguoduanju
    for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
      sleep 2
      curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
    done
    systemctl is-active hongguoduanju
    grep -q "复刻爆款视频" ${APP}/backend/src/data/comic-course-curriculum.ts && echo COURSE_D9_OK
    grep -q "33天漫剧实战营" ${APP}/backend/src/data/comic-course-curriculum.ts && echo COURSE_33_OK
    curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
    echo BACKEND_OK
  `)
} finally {
  conn.end()
}
