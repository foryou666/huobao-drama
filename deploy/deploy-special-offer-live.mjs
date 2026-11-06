/**
 * 上线特价注册链接、480p、价格表和低档充值。
 * 只替换程序。不上传、不覆盖线上数据库。
 */
import fs from 'fs'
import os from 'os'
import path from 'path'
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

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'

function mustInclude(rel, text) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!src.includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止发布`)
    process.exit(1)
  }
}

mustInclude('backend/src/routes/auth.ts', 'PUBLIC_REGISTRATION_ENABLED = false')
mustInclude('backend/src/routes/auth.ts', 'signupSource: access.viaInvite')
mustInclude('backend/src/db/index.ts', "ensureColumn('users', 'signup_source', 'TEXT')")
mustInclude('backend/src/constants/recharge.ts', "id: 'sp10'")
mustInclude('backend/src/constants/recharge.ts', "id: 'p980'")
mustInclude('backend/src/constants/special-offer-invite.ts', '9f3c7a2e6b14d805')
mustInclude('frontend/app/pages/videos/special.vue', 'hide-resolution')
mustInclude('frontend/app/pages/join/[code].vue', 'invite_code')
mustInclude('frontend/app/pages/pricing.vue', 'highlights')

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: 'inherit',
      shell: true,
      env: { ...process.env, NUXT_IGNORE_LOCK: '1', ALLOW_UPLOAD_DB: '0' },
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

function put(conn, localAbs, remoteAbs) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(localAbs, remoteAbs, (e) => {
        sftp.end()
        e ? reject(e) : resolve()
      })
    })
  })
}

function exec(conn, command, timeout = 180000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('timeout'))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

console.log('==> 本地构建 frontend（不连服务器，不影响线上）')
await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))

const stamp = Date.now()
const beTar = path.join(os.tmpdir(), `backend-src-${stamp}.tgz`)
const feTar = path.join(os.tmpdir(), `frontend-dist-${stamp}.tgz`)
await run('tar', ['-czf', beTar, '-C', path.join(root, 'backend'), 'src'], root)
await run('tar', ['-czf', feTar, '-C', path.join(root, 'frontend'), 'dist'], root)

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('==> 连接服务器，不上传数据库')
const conn = await new Promise((resolve, reject) => {
  const c = new Client()
  c.on('ready', () => resolve(c))
  c.on('error', reject)
  c.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD,
    readyTimeout: 60000,
    keepaliveInterval: 10000,
  })
})

try {
  console.log('==> 备份线上程序后再覆盖')
  await exec(conn, `
    set -e
    mkdir -p /tmp/hg-bak-${stamp}
    tar -czf /tmp/hg-bak-${stamp}/backend-src.tgz -C ${APP}/backend src
    tar -czf /tmp/hg-bak-${stamp}/frontend-dist.tgz -C ${APP}/frontend dist
    echo BACKUP_OK
  `)
  console.log('==> 上传程序包')
  await put(conn, beTar, '/tmp/backend-src.tgz')
  await put(conn, feTar, '/tmp/frontend-dist.tgz')
  console.log('==> 解包并只重启一次')
  await exec(conn, `
    set -e
    cd ${APP}/backend && tar -xzf /tmp/backend-src.tgz && rm -f /tmp/backend-src.tgz
    cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
    systemctl restart hongguoduanju
  `)
  await exec(conn, `
    set -e
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 30; do
      curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break
      sleep 1
    done
    systemctl is-active hongguoduanju
    curl -sf http://127.0.0.1:5679/api/v1/health; echo
    echo -n "invite:"; curl -sS -o /tmp/invite.json -w "%{http_code}" http://127.0.0.1:5679/api/v1/auth/invite/9f3c7a2e6b14d805; echo
    echo -n "bad-invite:"; curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:5679/api/v1/auth/invite/wrongcode; echo
    echo -n "home:"; curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:5679/; echo
    cd ${APP}/backend && node -e "const Database=require('better-sqlite3'); const db=new Database('${APP}/data/huobao_drama.db',{readonly:true}); const cols=db.prepare('pragma table_info(users)').all().map(c=>c.name); if(!cols.includes('signup_source')) process.exit(2); console.log('SIGNUP_COLUMN_OK');"
  `)
} finally {
  conn.end()
  try { fs.unlinkSync(beTar) } catch { /* ignore */ }
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
}

console.log('special offer live, database not uploaded')
