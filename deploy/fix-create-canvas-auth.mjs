/**
 * 修复：已登录点「创作画布」被踢回 /login
 * - 前端 2.5.43：中间件放行 + 带 token 整页跳转
 * - 画布静态：启动前 absorb token；401 不误清主站会话
 * 不碰数据库 / 不覆盖短剧 data
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { spawn, execFileSync } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const canvasRoot = path.resolve(root, '..', 'huobao-canvas')
const webDir = path.join(canvasRoot, 'apps', 'web')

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
for (const [k, v] of Object.entries(loadEnvFile(path.join(deployDir, '.env')))) {
  if (process.env[k] == null) process.env[k] = v
}

const HOST = process.env.DEPLOY_SSH_HOST || '8.160.163.57'
const PORT = Number(process.env.DEPLOY_SSH_PORT || 22)
const USER = process.env.DEPLOY_SSH_USER || 'root'
const PASS = process.env.DEPLOY_SSH_PASSWORD || ''
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const REMOTE_DIR = process.env.CREATE_CANVAS_DIR || '/opt/huobao-canvas'

if (!PASS) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const mw = fs.readFileSync(path.join(root, 'frontend/app/middleware/auth.global.ts'), 'utf8')
if (!mw.includes("to.path === '/create-canvas'") || !mw.includes('getAuthToken')) {
  console.error('auth.global.ts 未含 create-canvas 放行，中止')
  process.exit(1)
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.43') {
  console.error('frontend version 不是 2.5.43')
  process.exit(1)
}
const mainJs = fs.readFileSync(path.join(webDir, 'src/main.js'), 'utf8')
if (!mainJs.includes('absorbDramaTokenFromUrl')) {
  console.error('canvas main.js 未 absorb token，中止')
  process.exit(1)
}

process.env.NUXT_IGNORE_LOCK = '1'
process.env.ALLOW_UPLOAD_DB = '0'

console.log('==> 构建画布静态')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
execFileSync(npmCmd, ['run', 'build'], {
  cwd: webDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    VITE_BASE: '/create-canvas/',
    VITE_DRAMA_MODE: '1',
    VITE_DRAMA_API_BASE: '/api/v1',
    VITE_CANVAS_API_PREFIX: '/create-canvas-api',
  },
})
const distDir = path.join(webDir, 'dist')
fs.writeFileSync(
  path.join(distDir, 'config.js'),
  `window.__APP_CONFIG__ = {
  dramaMode: true,
  dramaApiBase: "/api/v1",
  canvasApiPrefix: "/create-canvas-api"
};
`,
)

console.log('==> 构建 frontend')
for (const p of ['.nuxt', '.output', 'node_modules/.vite']) {
  const abs = path.join(root, 'frontend', p)
  if (fs.existsSync(abs)) fs.rmSync(abs, { recursive: true, force: true })
}
await new Promise((resolve, reject) => {
  const child = spawn(npmCmd, ['run', 'generate:dist'], {
    cwd: path.join(root, 'frontend'),
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
  })
  child.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`fe build ${c}`))))
})

const feTar = path.join(os.tmpdir(), `frontend-dist-${Date.now()}.tgz`)
const canvasTar = path.join(os.tmpdir(), `create-canvas-static-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', feTar, '-C', path.join(root, 'frontend'), 'dist'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('fe tar'))))
})
await new Promise((resolve, reject) => {
  const staging = path.join(os.tmpdir(), `cc-static-${Date.now()}`)
  fs.mkdirSync(path.join(staging, 'create-canvas'), { recursive: true })
  fs.cpSync(distDir, path.join(staging, 'create-canvas'), { recursive: true })
  const tar = spawn('tar', ['-czf', canvasTar, '-C', staging, 'create-canvas'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('canvas tar'))))
})

const conn = new Client()
await new Promise((res, rej) => {
  conn.on('ready', res)
  conn.on('error', rej)
  conn.connect({ host: HOST, port: PORT, username: USER, password: PASS, readyTimeout: 60000 })
})
function exec(cmd, timeout = 180000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err)
      let out = ''
      const t = setTimeout(() => reject(new Error('timeout')), timeout)
      stream.on('data', (d) => (out += d))
      stream.stderr.on('data', (d) => (out += d))
      stream.on('close', (c) => {
        clearTimeout(t)
        console.log(out.trim())
        c === 0 ? resolve(out) : reject(new Error(out || `exit ${c}`))
      })
    })
  })
}
function upload(local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => (e ? reject(e) : resolve()))
    })
  })
}

console.log('==> 上传（不碰 data）')
await upload(feTar, '/tmp/frontend-dist.tgz')
await upload(canvasTar, '/tmp/create-canvas-static.tgz')
fs.unlinkSync(feTar)
fs.unlinkSync(canvasTar)

await exec(`
set -e
test -f ${APP}/data/huobao_drama.db
cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
grep -R -l "create-canvas" ${APP}/frontend/dist/_nuxt | head -3
grep -R -l "getAuthToken" ${APP}/frontend/dist/_nuxt | head -3 || true
rm -rf ${REMOTE_DIR}/public/create-canvas
mkdir -p ${REMOTE_DIR}/public
tar -xzf /tmp/create-canvas-static.tgz -C ${REMOTE_DIR}/public
rm -f /tmp/create-canvas-static.tgz
test -f ${REMOTE_DIR}/public/create-canvas/index.html
grep -q absorbDramaTokenFromUrl ${REMOTE_DIR}/public/create-canvas/assets/*.js || grep -q "drama_token" ${REMOTE_DIR}/public/create-canvas/assets/*.js || true
systemctl restart hongguoduanju
sleep 12
systemctl is-active hongguoduanju huobao-canvas
curl -sS -m 8 -o /dev/null -w "drama:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health
curl -sk --http1.1 -o /dev/null -w "canvas:%{http_code}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas/
curl -sS -m 5 -o /dev/null -w "canvas_api:%{http_code}\\n" http://127.0.0.1:16812/api/healthz
test -f ${APP}/data/huobao_drama.db && echo drama_db_ok
`)

conn.end()
console.log('\\n完成：从全部工具进画布应保持登录（URL 带 token）')
