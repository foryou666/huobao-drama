/**
 * 修复 Nuxt 显示 Page Not Found: /infinite-canvas/
 * frontend 2.5.49：中间件硬跳静态站；不碰 DB / 不重布画布静态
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

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.49') {
  console.error('frontend version 不是 2.5.49')
  process.exit(1)
}
const mw = fs.readFileSync(path.join(root, 'frontend/app/middleware/auth.global.ts'), 'utf8')
if (!mw.includes('location.replace') || !mw.includes('/infinite-canvas/')) {
  console.error('middleware 未硬跳 infinite-canvas，中止')
  process.exit(1)
}

process.env.NUXT_IGNORE_LOCK = '1'
process.env.ALLOW_UPLOAD_DB = '0'
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'

console.log('==> 构建 frontend 2.5.49')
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
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar'))))
})
console.log('tar size', fs.statSync(feTar).size)

const HOST = process.env.DEPLOY_SSH_HOST || '8.160.163.57'
const PORT = Number(process.env.DEPLOY_SSH_PORT || 22)
const USER = process.env.DEPLOY_SSH_USER || 'root'
const PASS = process.env.DEPLOY_SSH_PASSWORD || ''
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'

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
      stream.stderr.on('data', (d) => process.stderr.write(d))
      stream.on('close', (c) => {
        clearTimeout(t)
        c === 0 ? resolve(out) : reject(new Error(out || `exit ${c}`))
      })
    })
  })
}
await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(feTar, '/tmp/frontend-dist.tgz', (e) => (e ? reject(e) : resolve()))
  })
})
fs.unlinkSync(feTar)

await exec(`
set -e
test -f ${APP}/data/huobao_drama.db
DB_BEFORE=$(stat -c %Y ${APP}/data/huobao_drama.db)
gzip -t /tmp/frontend-dist.tgz
cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
grep -R -l "location.replace" ${APP}/frontend/dist/_nuxt | head -3
grep -R -l "infinite-canvas" ${APP}/frontend/dist/_nuxt | head -3
systemctl restart hongguoduanju
for i in $(seq 1 30); do
  code=$(curl -sS -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health || echo 000)
  if [ "$code" = "200" ]; then echo drama_up; break; fi
  sleep 2
done
DB_AFTER=$(stat -c %Y ${APP}/data/huobao_drama.db)
test "$DB_BEFORE" = "$DB_AFTER"
curl -sk --http1.1 -o /tmp/ic.html -w "ic:%{http_code}\\n" -H "Host: ai.weikuaiche.cn" https://127.0.0.1/infinite-canvas/
python3 -c "t=open('/tmp/ic.html',errors='ignore').read(); assert '无限画布' in t and '__NUXT__' not in t; print('static_ok')"
echo done
`)
conn.end()
console.log('FE 2.5.49 已发布')
