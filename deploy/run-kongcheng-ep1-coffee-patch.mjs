/**
 * 上传并跑第1集泼咖啡补拍 + 可选一并触发的部署
 * node deploy/run-kongcheng-ep1-coffee-patch.mjs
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
        sftp.fastPut(abs, remotePath, (e) => { sftp.end(); e ? reject(e) : resolve() })
      })
    })
  })
}

const files = [
  ['backend/scripts/_kongcheng_dialogue_coverage.mjs', `${APP}/backend/scripts/_kongcheng_dialogue_coverage.mjs`],
  ['backend/scripts/kongcheng-ep1-coffee-patch-on-server.mjs', `${APP}/backend/scripts/kongcheng-ep1-coffee-patch-on-server.mjs`],
]
const logRemote = `${APP}/data/tmp/kongcheng-ep1-coffee.log`
const pidRemote = `${APP}/data/tmp/kongcheng-ep1-coffee.pid`

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP}/data/tmp ${APP}/backend/scripts`)
  for (const [local, remote] of files) {
    console.log('upload', local)
    await uploadFile(conn, local, remote)
  }
  await exec(conn, `rm -f ${APP}/data/tmp/kongcheng-ep1-coffee-jobs.json`)
  await exec(conn, `if [ -f ${pidRemote} ] && kill -0 $(cat ${pidRemote}) 2>/dev/null; then echo already_running $(cat ${pidRemote}); else nohup npx --yes tsx ${APP}/backend/scripts/kongcheng-ep1-coffee-patch-on-server.mjs > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); fi`)
  await exec(conn, `sleep 5; tail -n 40 ${logRemote} || true`)
} finally {
  conn.end()
}
