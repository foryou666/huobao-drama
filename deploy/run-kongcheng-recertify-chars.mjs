/**
 * 上传并跑《请别叫醒我》角色通道10强制重认证
 * 用法：node deploy/run-kongcheng-recertify-chars.mjs
 * 可选：KONGCHENG_CHAR_ONLY=苏然,周晓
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
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = '', stderr = ''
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
      const remoteDir = path.posix.dirname(remotePath.replace(/\\/g, '/'))
      sftp.mkdir(remoteDir, { mode: 0o755 }, () => {
        sftp.fastPut(abs, remotePath, (putErr) => {
          sftp.end()
          if (putErr) reject(putErr)
          else resolve()
        })
      })
    })
  })
}

const runnerLocal = path.join(root, 'backend/scripts/kongcheng-recertify-chars-on-server.mjs')
const runnerRemote = `${APP}/backend/scripts/kongcheng-recertify-chars-on-server.mjs`
const logRemote = `${APP}/data/tmp/kongcheng-recertify-chars.log`
const pidRemote = `${APP}/data/tmp/kongcheng-recertify-chars.pid`
const only = String(process.env.KONGCHENG_CHAR_ONLY || '').trim()

const conn = await connect()
try {
  console.log('upload runner')
  await exec(conn, `mkdir -p ${APP}/data/tmp ${APP}/backend/scripts`)
  await uploadFile(conn, runnerLocal, runnerRemote)
  const envPrefix = only ? `KONGCHENG_CHAR_ONLY=${JSON.stringify(only).slice(1, -1)}` : ''
  // Prefer shell-safe env: write only names into a file if set
  let startCmd
  if (only) {
    await exec(conn, `printf '%s' ${JSON.stringify(only)} > ${APP}/data/tmp/kongcheng-recertify-only.txt`)
    startCmd = `if [ -f ${pidRemote} ] && kill -0 $(cat ${pidRemote}) 2>/dev/null; then echo already_running $(cat ${pidRemote}); else nohup env KONGCHENG_CHAR_ONLY="$(cat ${APP}/data/tmp/kongcheng-recertify-only.txt)" npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); fi`
  } else {
    startCmd = `if [ -f ${pidRemote} ] && kill -0 $(cat ${pidRemote}) 2>/dev/null; then echo already_running $(cat ${pidRemote}); else nohup npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); fi`
  }
  console.log('start nohup', envPrefix || '(all chars)')
  await exec(conn, startCmd)
  await exec(conn, `sleep 4; tail -n 40 ${logRemote} || true`)
  console.log('log:', logRemote)
} finally {
  conn.end()
}
