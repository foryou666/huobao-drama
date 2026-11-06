/**
 * 上传并执行：drama67 场景+道具种子与生图
 * 用法: node deploy/seed-gas-scenes-props.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const text = fs.readFileSync(path.join(deployDir, '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const REMOTE_JOB = path.join(deployDir, '_remote-seed-gas-scenes-props.mjs')
const TPL = path.join(root, 'backend/src/constants/image-prompt-templates.ts')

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

function exec(conn, command, { timeout = 3600000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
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

function uploadFile(conn, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.mkdir(path.posix.dirname(remotePath), { mode: 0o755 }, () => {
        sftp.fastPut(localPath, remotePath, (e) => {
          sftp.end()
          if (e) reject(e)
          else resolve()
        })
      })
    })
  })
}

const conn = await connect()
try {
  console.log('==> upload templates + job')
  await uploadFile(conn, TPL, `${APP}/backend/src/constants/image-prompt-templates.ts`)
  await uploadFile(conn, REMOTE_JOB, '/tmp/_remote-seed-gas-scenes-props.mjs')
  await exec(conn, `for i in $(seq 1 30); do curl -fsS http://127.0.0.1:5679/api/v1/health >/dev/null && echo HEALTH_OK && break; sleep 2; done`)
  console.log('==> run seed (生图可能 10–25 分钟)')
  await exec(
    conn,
    [
      `cp /tmp/_remote-seed-gas-scenes-props.mjs ${APP}/backend/_remote-seed-gas-scenes-props.mjs`,
      `cd ${APP}/backend && APP_DIR=${APP} DRAMA_ID=67 npx --yes tsx _remote-seed-gas-scenes-props.mjs`,
    ].join(' && '),
    { timeout: 3600000 },
  )
  await exec(conn, 'test -f /tmp/gas-scenes-props-result.json && cat /tmp/gas-scenes-props-result.json')
} finally {
  conn.end()
}
console.log('==> 完成')
