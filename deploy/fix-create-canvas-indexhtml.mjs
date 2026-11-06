/**
 * 修复：停在 Nuxt「打开创作画布」页时点击无效
 * 入口改为 /create-canvas/index.html#/canvas，误入 Nuxt 页会立刻整页跳转
 * frontend 2.5.47；不碰 DB
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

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

if (!PASS) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.47') {
  console.error('frontend version 不是 2.5.47')
  process.exit(1)
}
const mw = fs.readFileSync(path.join(root, 'frontend/app/middleware/auth.global.ts'), 'utf8')
if (!mw.includes("navigateTo('/create-canvas/'") || !mw.includes('external: true')) {
  console.error('auth middleware 未 external 跳出 create-canvas，中止')
  process.exit(1)
}
const toolbox = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!toolbox.includes("href: '/create-canvas/'")) {
  console.error('toolbox 入口不对，中止')
  process.exit(1)
}

process.env.NUXT_IGNORE_LOCK = '1'
process.env.ALLOW_UPLOAD_DB = '0'
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

console.log('==> 构建 frontend 2.5.47')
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
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', feTar, '-C', path.join(root, 'frontend'), 'dist'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('fe tar'))))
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
      stream.on('data', (d) => {
        out += d
        process.stdout.write(d)
      })
      stream.stderr.on('data', (d) => {
        out += d
        process.stderr.write(d)
      })
      stream.on('close', (c) => {
        clearTimeout(t)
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

console.log('==> 上传 frontend dist（不碰 data）')
await upload(feTar, '/tmp/frontend-dist.tgz')
fs.unlinkSync(feTar)

await exec(`
set -e
test -f ${APP}/data/huobao_drama.db
DB_BEFORE=$(stat -c %Y ${APP}/data/huobao_drama.db)
cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
grep -R -l "external: !0\\|external:!0\\|external: true" ${APP}/frontend/dist/_nuxt | head -3 || true
python3 - <<'PY'
from pathlib import Path
hits=[]
for p in Path('/opt/hongguoduanju/frontend/dist/_nuxt').glob('*.js'):
    t=p.read_text(errors='ignore')
    if 'create-canvas' in t and 'external' in t:
        hits.append(p.name)
print('fe_external_hits', hits[:8], 'count', len(hits))
PY
systemctl restart hongguoduanju
for i in $(seq 1 30); do
  code=$(curl -sS -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health || echo 000)
  if [ "$code" = "200" ]; then echo drama_up; break; fi
  sleep 2
done
systemctl is-active hongguoduanju
DB_AFTER=$(stat -c %Y ${APP}/data/huobao_drama.db)
test "$DB_BEFORE" = "$DB_AFTER"
curl -sk --http1.1 -o /tmp/cc.html -w "canvas:%{http_code}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/create-canvas/
python3 -c "t=open('/tmp/cc.html',errors='ignore').read(); print('title_ok', '火宝画布' in t)"
echo drama_db_mtime_unchanged
`)

conn.end()
console.log('\n完成：入口 /create-canvas/ （Nuxt external 整页跳出）')
