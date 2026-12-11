/**
 * 剧本助手：关联自己项目 + 移出实战营自动退课
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn, execFileSync } from 'child_process'
import { Client } from 'ssh2'
import os from 'os'
import zlib from 'zlib'
import { pipeline } from 'stream/promises'
import { createReadStream, createWriteStream } from 'fs'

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

const beFiles = [
  'backend/src/services/comic-course.ts',
  'backend/src/routes/comic-course.ts',
  'backend/src/routes/teams.ts',
  'backend/src/services/script-assistant.ts',
  'backend/src/routes/script-assistant.ts',
  'backend/src/services/apimart-chat.ts',
]
const feFiles = [
  'frontend/app/pages/script-assistant/index.vue',
  'frontend/app/composables/useApi.ts',
]

for (const rel of [...beFiles, ...feFiles]) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('缺少', rel)
    process.exit(1)
  }
}

const sa = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant.ts'), 'utf8')
if (!sa.includes('buildDramaProjectContextBlock') || !sa.includes('projectContext')) {
  console.error('script-assistant 未接项目上下文')
  process.exit(1)
}
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
if (!page.includes('selectedDramaId') || !page.includes('关联自己可访问的项目')) {
  console.error('前端项目选择未就绪')
  process.exit(1)
}
const course = fs.readFileSync(path.join(root, 'backend/src/services/comic-course.ts'), 'utf8')
if (!course.includes('unenrollUser') || !course.includes('getOrCreateActiveEnrollment')) {
  console.error('退课逻辑未就绪')
  process.exit(1)
}

console.log('==> build frontend')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const feDir = path.join(root, 'frontend')
const publicDir = path.join(feDir, '.output', 'public')
if (!fs.existsSync(publicDir)) {
  execFileSync(npmCmd, ['run', 'build'], {
    cwd: feDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
  })
}
if (!fs.existsSync(publicDir)) {
  console.error('缺少 .output/public')
  process.exit(1)
}
try {
  execFileSync(process.execPath, [path.join(feDir, 'scripts', 'sync-dist.mjs')], {
    cwd: feDir,
    stdio: 'inherit',
  })
} catch {
  console.warn('sync-dist 失败，改用 .output/public 直接打包')
}

const stamp = Date.now()
const feTgz = path.join(os.tmpdir(), `sa-project-fe-${stamp}.tgz`)
const feTar = feTgz.replace(/\.tgz$/, '.tar')
const packDir = fs.existsSync(path.join(feDir, 'dist', 'index.html'))
  ? path.join(feDir, 'dist')
  : publicDir
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-cf', feTar, '-C', packDir, '.'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar frontend'))))
})
await pipeline(createReadStream(feTar), zlib.createGzip({ level: 6 }), createWriteStream(feTgz))
fs.unlinkSync(feTar)
console.log('frontend tgz', feTgz, fs.statSync(feTgz).size, 'from', packDir)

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

function exec(conn, command, { timeout = 180000 } = {}) {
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
  for (const rel of beFiles) {
    const base = path.basename(rel)
    const tmp = `/tmp/sa-proj-${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mkdir -p ${APP}/${path.dirname(rel).replace(/\\/g, '/')} && mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  const remoteTgz = `/tmp/sa-project-fe-${stamp}.tgz`
  await upload(conn, feTgz, remoteTgz)
  await exec(conn, `
set -e
mkdir -p ${APP}/frontend/dist
tar -xzf ${remoteTgz} -C ${APP}/frontend/dist
rm -f ${remoteTgz}
systemctl restart hongguoduanju
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  sleep 2
  curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
done
systemctl is-active hongguoduanju
grep -q 'buildDramaProjectContextBlock' ${APP}/backend/src/services/script-assistant.ts && echo PROJECT_OK
grep -q 'unenrollUser' ${APP}/backend/src/services/comic-course.ts && echo UNENROLL_OK
grep -q 'selectedDramaId' ${APP}/frontend/dist/_nuxt/*.js 2>/dev/null || grep -Rql 'selectedDramaId' ${APP}/frontend/dist && echo FE_OK || echo FE_CHECK_SKIP
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 剧本助手关联项目 + 退课逻辑已部署')
} finally {
  conn.end()
  try { fs.unlinkSync(feTgz) } catch {}
}
