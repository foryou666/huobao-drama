/** 剧本助手关联项目：补道具/分镜/音色/成片 + 参考图 */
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

const beFiles = ['backend/src/services/script-assistant.ts']
const fePage = 'frontend/app/pages/script-assistant/index.vue'
const sa = fs.readFileSync(path.join(root, beFiles[0]), 'utf8')
if (!sa.includes('PROJECT_VISION_IMAGE_MAX') || !sa.includes('道具（共')) {
  console.error('script-assistant 资产扩展未就绪')
  process.exit(1)
}

console.log('==> build frontend')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const feDir = path.join(root, 'frontend')
execFileSync(npmCmd, ['run', 'build'], {
  cwd: feDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
})
try {
  execFileSync(process.execPath, [path.join(feDir, 'scripts', 'sync-dist.mjs')], { cwd: feDir, stdio: 'inherit' })
} catch {
  console.warn('sync-dist 失败，改用 .output/public')
}
const publicDir = path.join(feDir, '.output', 'public')
const packDir = fs.existsSync(path.join(feDir, 'dist', 'index.html')) ? path.join(feDir, 'dist') : publicDir
const stamp = Date.now()
const feTgz = path.join(os.tmpdir(), `sa-assets-fe-${stamp}.tgz`)
const feTar = feTgz.replace(/\.tgz$/, '.tar')
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-cf', feTar, '-C', packDir, '.'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar frontend'))))
})
await pipeline(createReadStream(feTar), zlib.createGzip({ level: 6 }), createWriteStream(feTgz))
fs.unlinkSync(feTar)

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
function exec(conn, command, { timeout = 300000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = '', stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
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
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

const conn = await connect()
try {
  await upload(conn, path.join(root, beFiles[0]), '/tmp/sa-script-assistant.ts')
  await exec(conn, `mv /tmp/sa-script-assistant.ts ${APP}/backend/src/services/script-assistant.ts && echo UP_BE`)
  const remoteTgz = `/tmp/sa-assets-fe-${stamp}.tgz`
  await upload(conn, feTgz, remoteTgz)
  await exec(conn, `
set -e
mkdir -p ${APP}/frontend/dist
tar -xzf ${remoteTgz} -C ${APP}/frontend/dist
rm -f ${remoteTgz}
systemctl restart hongguoduanju
for i in $(seq 1 20); do sleep 2; curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break; done
grep -q 'PROJECT_VISION_IMAGE_MAX' ${APP}/backend/src/services/script-assistant.ts && echo ASSETS_OK
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 关联项目资产扩展已部署')
} finally {
  conn.end()
  try { fs.unlinkSync(feTgz) } catch {}
}
