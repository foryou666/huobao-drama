/** 仅同步复刻后端并重启（不构建前端） */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const route = fs.readFileSync(path.join(root, 'backend/src/routes/viral-remake.ts'), 'utf8')
const metaBlock = route.match(/app\.get\('\/meta'[\s\S]*?\}\)\s*\n/)?.[0] || ''
if (!metaBlock) {
  console.error('找不到 /meta')
  process.exit(1)
}
if (/\bmodel\s*:/.test(metaBlock) || /\bchannel\s*:/.test(metaBlock) || /\bresolution\s*:/.test(metaBlock)) {
  console.error('meta 仍暴露 model/channel/resolution')
  process.exit(1)
}
if (!route.includes('yuan_per_sec') || !route.includes('findBlobdrawVideoConfigRow')) {
  console.error('路由未就绪')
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
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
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
  for (const rel of [
    'backend/src/services/viral-remake.ts',
    'backend/src/routes/viral-remake.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }
  await exec(conn, `
    systemctl restart hongguoduanju
    for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
      sleep 2
      curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
    done
    systemctl is-active hongguoduanju
    ! grep -E "app.get\\('/meta'" -A20 ${APP}/backend/src/routes/viral-remake.ts | grep -q 'model:' && echo META_NO_MODEL_OK
    curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
    echo HIDE_MODEL_OK
  `)
  console.log('\n==> 复刻接口已对用户隐藏模型信息')
} finally {
  conn.end()
}
