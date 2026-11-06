/**
 * 修复画布整页无限刷新：静态站改用 hash 路由 + 前端入口指向 #/canvas
 * - frontend 2.5.45
 * - 不上传短剧 data；仅替换 frontend/dist 与 /opt/huobao-canvas/public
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

const routerJs = fs.readFileSync(path.join(webDir, 'src/router/index.js'), 'utf8')
if (!routerJs.includes('createWebHashHistory') || !routerJs.includes('dramaMode')) {
  console.error('canvas router 未启用 drama hash 模式，中止')
  process.exit(1)
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.45') {
  console.error('frontend version 不是 2.5.45')
  process.exit(1)
}
const toolbox = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!toolbox.includes('/create-canvas/#/canvas')) {
  console.error('toolbox 未指向 hash 入口，中止')
  process.exit(1)
}

process.env.NUXT_IGNORE_LOCK = '1'
process.env.ALLOW_UPLOAD_DB = '0'

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

console.log('==> 构建画布静态（hash）')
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
const assets = fs.readdirSync(path.join(distDir, 'assets')).filter((f) => f.endsWith('.js'))
const joined = assets
  .slice(0, 30)
  .map((f) => fs.readFileSync(path.join(distDir, 'assets', f), 'utf8'))
  .join('\n')
if (!joined.includes('createWebHashHistory') && !/#\//.test(joined) && !joined.includes('HashHistory')) {
  // Vite 会 minify；至少应出现 hash 相关片段
  const hasHashHint =
    joined.includes('createWebHashHistory') ||
    joined.includes('Hash history') ||
    joined.includes('#/') ||
    /history\.hash|hashHistory/i.test(joined)
  if (!hasHashHint) {
    console.warn('WARN: 构建产物未明显检出 hash history 字样，继续部署并靠线上浏览器验证')
  }
}

console.log('==> 构建 frontend 2.5.45')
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
DB_BEFORE=$(stat -c %Y ${APP}/data/huobao_drama.db)
cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
grep -R -l "create-canvas/#/canvas" ${APP}/frontend/dist/_nuxt | head -3
rm -rf ${REMOTE_DIR}/public/create-canvas
mkdir -p ${REMOTE_DIR}/public
tar -xzf /tmp/create-canvas-static.tgz -C ${REMOTE_DIR}/public
rm -f /tmp/create-canvas-static.tgz
test -f ${REMOTE_DIR}/public/create-canvas/index.html
# 仅重启短剧前端进程以加载新 dist；不碰 DB
systemctl restart hongguoduanju
for i in $(seq 1 30); do
  code=$(curl -sS -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health || echo 000)
  if [ "$code" = "200" ]; then echo drama_up; break; fi
  sleep 2
done
systemctl is-active hongguoduanju huobao-canvas
DB_AFTER=$(stat -c %Y ${APP}/data/huobao_drama.db)
test "$DB_BEFORE" = "$DB_AFTER"
curl -sS -m 8 -o /dev/null -w "drama:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health
curl -sk --http1.1 -o /dev/null -w "canvas:%{http_code}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas/
curl -sS -m 5 -o /dev/null -w "canvas_api:%{http_code}\\n" http://127.0.0.1:16812/api/healthz
echo drama_db_mtime_unchanged
`)

conn.end()
console.log('\n完成：入口 https://ai.weikuaiche.cn/create-canvas/#/canvas')
