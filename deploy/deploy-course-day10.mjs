/** 实战营：周一（2026-11-02）起开放第10天 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'

for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const curriculum = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
const service = fs.readFileSync(path.join(root, 'backend/src/services/comic-course.ts'), 'utf8')
if (!curriculum.includes("COMIC_COURSE_OPEN_THROUGH_DAY: number | null = 10")) {
  console.error('OPEN_THROUGH_DAY 未设为 10')
  process.exit(1)
}
if (!curriculum.includes("COMIC_COURSE_OPEN_THROUGH_EFFECTIVE_FROM: string | null = '2026-11-02'")) {
  console.error('EFFECTIVE_FROM 未设为 2026-11-02')
  process.exit(1)
}
if (!service.includes('COMIC_COURSE_OPEN_THROUGH_EFFECTIVE_FROM')) {
  console.error('comic-course.ts 未接入生效日')
  process.exit(1)
}

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 120000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout ${timeout}`))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function upload(conn, local, remote) {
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

const conn = await connect()
try {
  for (const rel of [
    'backend/src/data/comic-course-curriculum.ts',
    'backend/src/services/comic-course.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }
  await exec(conn, `
set -e
systemctl restart hongguoduanju
ok=0
for i in $(seq 1 20); do
  sleep 2
  if curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health; then ok=1; break; fi
done
test "$ok" = "1"
systemctl is-active hongguoduanju
grep -q "OPEN_THROUGH_DAY: number | null = 10" ${APP}/backend/src/data/comic-course-curriculum.ts && echo CAP10_OK
grep -q "2026-11-02" ${APP}/backend/src/data/comic-course-curriculum.ts && echo FROM_MON_OK
grep -q COMIC_COURSE_OPEN_THROUGH_EFFECTIVE_FROM ${APP}/backend/src/services/comic-course.ts && echo SVC_OK
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 实战营第10天已配置：2026-11-02（周一）起开放')
} finally {
  conn.end()
}
