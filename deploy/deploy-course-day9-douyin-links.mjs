/**
 * 第9天练习包写入抖音原链 + 课程页一键复制
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const curriculum = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
const packs = fs.readFileSync(path.join(root, 'backend/src/data/viral-remake-course-packs.ts'), 'utf8')
const coursePage = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
if (!curriculum.includes('hVCHELtj918') || !curriculum.includes('_w9lTP5I8KE')) {
  console.error('课表未写入4条抖音链')
  process.exit(1)
}
if (!packs.includes('douyin_url') || !coursePage.includes('copySourceLink')) {
  console.error('练习包或课程页未接入抖音链复制')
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
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}

function exec(conn, command, { timeout = 900000 } = {}) {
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

function runCli(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

{
  const conn = await connect()
  try {
    console.log('==> 上传后端')
    for (const rel of [
      'backend/src/data/viral-remake-course-packs.ts',
      'backend/src/data/comic-course-curriculum.ts',
      'backend/src/services/comic-course.ts',
      'backend/src/routes/viral-remake.ts',
    ]) {
      const base = path.basename(rel)
      const tmp = `/tmp/d9link_${base}`
      await upload(conn, path.join(root, rel), tmp)
      await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
    }
  } finally {
    conn.end()
  }
}

await runCli(['sync-frontend'], 'sync-frontend')

{
  const conn = await connect()
  try {
    await exec(conn, `
      set +e
      systemctl restart hongguoduanju
      for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
        sleep 2
        curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
      done
      set -e
      systemctl is-active hongguoduanju
      grep -q 'hVCHELtj918' ${APP}/backend/src/data/comic-course-curriculum.ts && echo LINK1_OK
      grep -q 'jfgJySvkgNI' ${APP}/backend/src/data/comic-course-curriculum.ts && echo LINK2_OK
      grep -q 'csBry95xypE' ${APP}/backend/src/data/comic-course-curriculum.ts && echo LINK3_OK
      grep -q '_w9lTP5I8KE' ${APP}/backend/src/data/comic-course-curriculum.ts && echo LINK4_OK
      grep -q source_link ${APP}/backend/src/services/comic-course.ts && echo API_OK
      grep -R --include='*.js' -l '抖音原片链接' ${APP}/frontend/dist/_nuxt | head -1
      curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
      echo DOUYIN_LINKS_OK
    `)
  } finally {
    conn.end()
  }
}
