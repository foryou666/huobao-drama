/**
 * 对外开放：公开用户仅生成视频(新) + 首页工具块。frontend 2.5.57
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.57') {
  console.error('frontend version 不是 2.5.57')
  process.exit(1)
}
const auth = fs.readFileSync(path.join(root, 'backend/src/routes/auth.ts'), 'utf8')
if (!auth.includes("accessTier: 'public'")) {
  console.error('register 未写入 access_tier=public')
  process.exit(1)
}
const indexVue = fs.readFileSync(path.join(root, 'frontend/app/pages/index.vue'), 'utf8')
if (!indexVue.includes('home-tool-grid') || !indexVue.includes('HOME_TOOL_TILES')) {
  console.error('首页缺少工具块')
  process.exit(1)
}

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: 'inherit', shell: true, env: { ...process.env, NUXT_IGNORE_LOCK: '1', ALLOW_UPLOAD_DB: '0' } })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const conn = await new Promise((resolve, reject) => {
  const c = new Client()
  c.on('ready', () => resolve(c))
  c.on('error', reject)
  c.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 60000,
  })
})

function exec(command, timeout = 600000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function upload(localRel, remoteAbs) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      const abs = path.join(root, localRel)
      sftp.fastPut(abs, remoteAbs, (e) => {
        sftp.end()
        e ? reject(e) : resolve()
      })
    })
  })
}

console.log('==> sync backend/src')
const beTar = path.join(os.tmpdir(), `backend-src-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', beTar, '-C', path.join(root, 'backend'), 'src'], { stdio: 'inherit' })
  tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar be ${code}`))))
})
await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(beTar, '/tmp/backend-src.tgz', (e) => {
      sftp.end()
      e ? reject(e) : resolve()
    })
  })
})
fs.unlinkSync(beTar)
await exec(`cd ${APP}/backend && rm -rf src && tar -xzf /tmp/backend-src.tgz && rm -f /tmp/backend-src.tgz && systemctl restart hongguoduanju`)

console.log('==> build frontend')
const dist = path.join(root, 'frontend/dist')
if (fs.existsSync(dist)) fs.rmSync(dist, { recursive: true, force: true })
await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))

const feTar = path.join(os.tmpdir(), `frontend-dist-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', feTar, '-C', path.join(root, 'frontend'), 'dist'], { stdio: 'inherit' })
  tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar fe ${code}`))))
})
await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(feTar, '/tmp/frontend-dist.tgz', (e) => {
      sftp.end()
      e ? reject(e) : resolve()
    })
  })
})
fs.unlinkSync(feTar)
await exec(`cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz && systemctl restart hongguoduanju`)

await exec(`
set +e
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break
  sleep 1
done
systemctl is-active hongguoduanju
curl -sS http://127.0.0.1:5679/api/v1/health; echo
grep -q access_tier /opt/hongguoduanju/backend/src/db/schema.ts && echo SCHEMA_OK
grep -q "accessTier: 'public'" /opt/hongguoduanju/backend/src/routes/auth.ts && echo AUTH_OK
grep -R --include='*.js' -l 'home-tool-tile' /opt/hongguoduanju/frontend/dist/_nuxt | head -2
grep -R --include='*.js' -l 'studio_only' /opt/hongguoduanju/frontend/dist/_nuxt | head -2
`)
conn.end()
console.log('public open deployed 2.5.57')
