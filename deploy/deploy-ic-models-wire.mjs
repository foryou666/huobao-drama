/**
 * 无限画布：文本→剧本助手 BlobDraw language；图片展示名 image2；同步后端 + infinite-canvas
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import zlib from 'zlib'
import { pipeline } from 'stream/promises'
import { createReadStream, createWriteStream } from 'fs'
import { fileURLToPath } from 'url'
import { spawn, execFileSync } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const canvasRoot = path.resolve(root, '..', 'huobao-canvas')
const webDir = path.join(canvasRoot, 'apps', 'web')
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const REMOTE_DIR = process.env.CREATE_CANVAS_DIR || '/opt/huobao-canvas'
const MOUNT = 'infinite-canvas'

for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const catalog = fs.readFileSync(path.join(webDir, 'src/adapters/drama/catalog.js'), 'utf8')
const runner = fs.readFileSync(path.join(webDir, 'src/adapters/drama/runner.js'), 'utf8')
const canvasRoute = fs.readFileSync(path.join(root, 'backend/src/routes/canvas.ts'), 'utf8')
const imagesRoute = fs.readFileSync(path.join(root, 'backend/src/routes/images.ts'), 'utf8')
if (!catalog.includes('script-assistant/meta') || !catalog.includes("return 'image2'")) {
  console.error('catalog.js 未就绪（剧本助手 meta / image2）')
  process.exit(1)
}
if (!runner.includes('upstreamModel') || !runner.includes('deepseek-v4.1-flash')) {
  console.error('runner.js 未就绪')
  process.exit(1)
}
if (!canvasRoute.includes('generateBlobdrawLanguageText') || !canvasRoute.includes('script_assistant_language')) {
  console.error('canvas.ts infinite-text 未接剧本助手上游')
  process.exit(1)
}
if (!imagesRoute.includes("return 'image2'")) {
  console.error('images.ts studioModelLabel 未改为 image2')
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

console.log('==> build infinite-canvas')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
execFileSync(npmCmd, ['run', 'build'], {
  cwd: webDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    VITE_BASE: `/${MOUNT}/`,
    VITE_DRAMA_MODE: '1',
    VITE_DRAMA_API_BASE: '/api/v1',
    VITE_CANVAS_API_PREFIX: '/create-canvas-api',
  },
})

const distDir = path.join(webDir, 'dist')
fs.writeFileSync(path.join(distDir, 'config.js'), `window.__APP_CONFIG__ = {
  dramaMode: true,
  dramaApiBase: "/api/v1",
  canvasApiPrefix: "/create-canvas-api"
};
`)

const stamp = Date.now()
const icTgz = path.join(os.tmpdir(), `ic-models-${stamp}.tgz`)
const tarPath = icTgz.replace(/\.tgz$/, '.tar')
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-cf', tarPath, '-C', distDir, '.'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar'))))
})
await pipeline(createReadStream(tarPath), zlib.createGzip({ level: 6 }), createWriteStream(icTgz))
fs.unlinkSync(tarPath)

const conn = await connect()
try {
  for (const rel of [
    'backend/src/routes/canvas.ts',
    'backend/src/routes/images.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  await upload(conn, icTgz, `/tmp/ic-models-${stamp}.tgz`)
  fs.unlinkSync(icTgz)

  await exec(conn, `
set -e
systemctl restart hongguoduanju
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  sleep 2
  curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
done
systemctl is-active hongguoduanju

REMOTE=${REMOTE_DIR}
rm -rf $REMOTE/public/${MOUNT} && mkdir -p $REMOTE/public/${MOUNT}
tar -xzf /tmp/ic-models-${stamp}.tgz -C $REMOTE/public/${MOUNT}
rm -f /tmp/ic-models-${stamp}.tgz
grep -Rql 'script-assistant/meta' $REMOTE/public/${MOUNT}/assets && echo IC_TEXT_META_OK
grep -Rql "image2" $REMOTE/public/${MOUNT}/assets && echo IC_IMAGE2_OK
grep -q generateBlobdrawLanguageText ${APP}/backend/src/routes/canvas.ts && echo BE_TEXT_OK
grep -q "return 'image2'" ${APP}/backend/src/routes/images.ts && echo BE_IMAGE2_OK
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 无限画布文本/图片模型接线已部署')
} finally {
  conn.end()
}
