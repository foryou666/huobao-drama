/**
 * 重出 9200/9201（第26集屏风戏穿帮）：许非墨必须在屏风这头，不能与祝小萤同框。
 * 用法：node deploy/run-cuojia-retry-9200.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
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
    conn.connect({ ...cfg, readyTimeout: 30000, keepaliveInterval: 15000 })
  })
}
function exec(conn, command, { timeout = 420000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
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
      const abs = path.isAbsolute(localPath) ? localPath : path.join(root, localPath)
      sftp.mkdir(path.posix.dirname(remotePath), { mode: 0x1ed }, () => {
        sftp.fastPut(abs, remotePath, (putErr) => {
          sftp.end()
          if (putErr) reject(putErr)
          else resolve()
        })
      })
    })
  })
}

const runner = 'backend/scripts/_cuojia_retry_9200_remote.mjs'
const remote = `${APP}/backend/scripts/_cuojia_retry_9200_remote.mjs`
const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP}/backend/scripts ${APP}/data/tmp`)
  await uploadFile(conn, runner, remote)
  await exec(conn, `cd ${APP}/backend && npx tsx ${remote}`, { timeout: 420000 })
} finally {
  conn.end()
}
