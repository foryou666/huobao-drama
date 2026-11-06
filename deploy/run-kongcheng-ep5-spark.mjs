/**
 * 上传并后台跑第5集（Seedance 2.0 480p，默认不挂 hei.mp4）
 * node deploy/run-kongcheng-ep5-spark.mjs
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
const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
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

const runnerLocal = path.join(root, 'backend/scripts/kongcheng-ep5-spark-on-server.mjs')
const coverageLocal = path.join(root, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')
const runnerRemote = `${APP_DIR}/backend/scripts/kongcheng-ep5-spark-on-server.mjs`
const logRemote = `${APP_DIR}/data/tmp/kongcheng-ep5-spark.log`
const pidRemote = `${APP_DIR}/data/tmp/kongcheng-ep5-spark.pid`

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, coverageLocal, `${APP_DIR}/backend/scripts/_kongcheng_dialogue_coverage.mjs`)
  await uploadFile(conn, runnerLocal, runnerRemote)
  await exec(conn, `rm -f ${APP_DIR}/data/tmp/kongcheng-ep5-spark-jobs.json`)
  const only = String(process.env.KONGCHENG_ONLY_CODES || '').trim()
  const force = String(process.env.KONGCHENG_FORCE_NEW || '').trim()
  // 默认 NO_HEI=1；若显式传 0 则挂 hei
  const noHei = String(process.env.KONGCHENG_NO_HEI ?? '1').trim()
  const envParts = [`KONGCHENG_NO_HEI=${noHei}`]
  if (only) envParts.push(`KONGCHENG_ONLY_CODES=${only}`)
  if (force) envParts.push(`KONGCHENG_FORCE_NEW=${force}`)
  const envPrefix = envParts.join(' ')
  console.log('start nohup', envPrefix)
  const startCmd = `if [ -f ${pidRemote} ] && kill -0 $(cat ${pidRemote}) 2>/dev/null; then echo already_running $(cat ${pidRemote}); else nohup env ${envPrefix} npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); fi`
  await exec(conn, startCmd)
  await exec(conn, `sleep 8; tail -n 60 ${logRemote} || true`)
  console.log('log:', logRemote)
} finally {
  conn.end()
}
