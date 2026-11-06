/**
 * 无限画布：左键拖空白处平移、Shift+拖拽框选。只同步 infinite-canvas 静态 dist，不重启服务、不碰任何数据库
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

const canvasVue = fs.readFileSync(path.join(webDir, 'src/views/canvas/index.vue'), 'utf8')
if (!canvasVue.includes(':pan-on-drag="true"') || !canvasVue.includes('selection-key-code="Shift"')
  || !canvasVue.includes('handleSelectionAreaMouseDown')) {
  console.error('canvas/index.vue 未就绪（pan-on-drag / Shift 框选 / mousedown 拦截）')
  process.exit(1)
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

const hasSelectHint = fs
  .readdirSync(path.join(distDir, 'assets'))
  .filter((f) => f.endsWith('.js'))
  .some((f) => fs.readFileSync(path.join(distDir, 'assets', f), 'utf8').includes('框选'))
if (!hasSelectHint) {
  console.error('构建产物未包含「框选」提示文案')
  process.exit(1)
}

const stamp = Date.now()
const icTgz = path.join(os.tmpdir(), `ic-pan-${stamp}.tgz`)
const tarPath = icTgz.replace(/\.tgz$/, '.tar')
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-cf', tarPath, '-C', distDir, '.'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar'))))
})
await pipeline(createReadStream(tarPath), zlib.createGzip({ level: 6 }), createWriteStream(icTgz))
fs.unlinkSync(tarPath)

const conn = new Client()
await new Promise((res, rej) => {
  conn.on('ready', res)
  conn.on('error', rej)
  conn.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 120000,
  })
})

await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(icTgz, `/tmp/ic-pan-${stamp}.tgz`, (e) => (e ? reject(e) : resolve()))
  })
})
fs.unlinkSync(icTgz)

await new Promise((resolve, reject) => {
  conn.exec(`
set -e
PUB=${REMOTE_DIR}/public/${MOUNT}
gzip -t /tmp/ic-pan-${stamp}.tgz
if [ -d "$PUB" ]; then cp -a "$PUB" "/tmp/${MOUNT}-backup-${stamp}"; echo "BACKUP /tmp/${MOUNT}-backup-${stamp}"; fi
rm -rf "$PUB" && mkdir -p "$PUB"
tar -xzf /tmp/ic-pan-${stamp}.tgz -C "$PUB"
rm -f /tmp/ic-pan-${stamp}.tgz
test -f "$PUB/index.html"
grep -Rql '框选' "$PUB/assets" && echo PAN_SELECT_HINT_OK
curl -sk --http1.1 -o /dev/null -w 'IC_HTTP_%{http_code}\\n' -H 'Host: ai.weikuaiche.cn' https://127.0.0.1/${MOUNT}/
`, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`exit ${c}`))))
  })
})
conn.end()
console.log('infinite-canvas pan-on-drag deployed')
