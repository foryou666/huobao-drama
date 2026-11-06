/**
 * 剧本助手 UI：气泡对比度（深/浅色）+ 本地缓存按登录用户隔离（仅前端）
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

const required = [
  'frontend/app/pages/script-assistant/index.vue',
  'frontend/app/utils/script-assistant-cache.js',
]
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('缺少', rel)
    process.exit(1)
  }
}

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
if (!page.includes('color: var(--text-0') || !page.includes('class="sa-content"')) {
  console.error('页面对比度样式未就绪')
  process.exit(1)
}
if (!page.includes('resetToBlank') || !page.includes('每次打开都是新对话')) {
  console.error('打开页空白新对话未就绪')
  process.exit(1)
}
const cache = fs.readFileSync(path.join(root, 'frontend/app/utils/script-assistant-cache.js'), 'utf8')
if (!cache.includes('validUserId')) {
  console.error('缓存隔离未就绪')
  process.exit(1)
}
const layout = fs.readFileSync(path.join(root, 'frontend/app/layouts/default.vue'), 'utf8')
if (!layout.includes('.sa-shell') || !layout.includes('历史会话')) {
  console.error('default layout 未覆盖剧本助手左右分栏')
  process.exit(1)
}

console.log('==> build frontend (nuxt build → sync .output/public → dist)')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const feDir = path.join(root, 'frontend')
execFileSync(npmCmd, ['run', 'build'], {
  cwd: feDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
})
execFileSync(process.execPath, [path.join(feDir, 'scripts', 'sync-dist.mjs')], {
  cwd: feDir,
  stdio: 'inherit',
})

const stamp = Date.now()
const feTgz = path.join(os.tmpdir(), `sa-ui-fe-${stamp}.tgz`)
const feTar = feTgz.replace(/\.tgz$/, '.tar')
const distDir = path.join(feDir, 'dist')
if (!fs.existsSync(path.join(feDir, '.output', 'public'))) {
  console.error('缺少 .output/public')
  process.exit(1)
}
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-cf', feTar, '-C', distDir, '.'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar frontend'))))
})
await pipeline(createReadStream(feTar), zlib.createGzip({ level: 6 }), createWriteStream(feTgz))
fs.unlinkSync(feTar)
console.log('frontend tgz', feTgz, fs.statSync(feTgz).size)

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
  await upload(conn, feTgz, `/tmp/sa-ui-fe-${stamp}.tgz`)
  fs.unlinkSync(feTgz)

  await exec(conn, `
set -e
APP=${APP}
rm -rf $APP/frontend/dist && mkdir -p $APP/frontend/dist
tar -xzf /tmp/sa-ui-fe-${stamp}.tgz -C $APP/frontend/dist
rm -f /tmp/sa-ui-fe-${stamp}.tgz
if [ -d $APP/frontend/.output/public ]; then
  rm -rf $APP/frontend/.output/public
  mkdir -p $APP/frontend/.output/public
  cp -a $APP/frontend/dist/. $APP/frontend/.output/public/
  echo SYNCED_OUTPUT_PUBLIC
fi
systemctl restart hongguoduanju
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  sleep 2
  curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
done
systemctl is-active hongguoduanju
grep -Rql 'sa-content' $APP/frontend/dist && echo FE_SA_CONTENT_OK || true
grep -Rql --text 'text-0' $APP/frontend/dist/_nuxt 2>/dev/null | head -1 || true
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
`)
  console.log('\n==> 剧本助手 UI 对比度/缓存隔离已部署')
} finally {
  conn.end()
}
