/**
 * 上传并后台跑《请别叫醒我》第2集（通道10 Seedance 2.0 480p）
 * 用法：node deploy/run-kongcheng-ep2-spark.mjs
 * 可选：KONGCHENG_ONLY_CODES=2-1A KONGCHENG_FORCE_NEW=1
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

const runnerLocal = path.join(root, 'backend/scripts/kongcheng-ep2-spark-on-server.mjs')
const runnerRemote = `${APP_DIR}/backend/scripts/kongcheng-ep2-spark-on-server.mjs`
const logRemote = `${APP_DIR}/data/tmp/kongcheng-ep2-spark.log`
const pidRemote = `${APP_DIR}/data/tmp/kongcheng-ep2-spark.pid`

const conn = await connect()
try {
  console.log('upload runner')
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, path.join(root, 'backend/scripts/_kongcheng_dialogue_coverage.mjs'), `${APP_DIR}/backend/scripts/_kongcheng_dialogue_coverage.mjs`)
  await uploadFile(conn, runnerLocal, runnerRemote)
  await exec(conn, `rm -f ${APP_DIR}/data/tmp/kongcheng-ep2-spark-jobs.json`)
  const only = String(process.env.KONGCHENG_ONLY_CODES || '').trim()
  const force = String(process.env.KONGCHENG_FORCE_NEW || '').trim()
  const envParts = []
  if (only) envParts.push(`KONGCHENG_ONLY_CODES=${only}`)
  if (force) envParts.push(`KONGCHENG_FORCE_NEW=${force}`)
  const envPrefix = envParts.join(' ')
  console.log('start nohup', envPrefix || '(all ep2 shots, seedance_2 480p)')
  const startCmd = envPrefix
    ? `if [ -f ${pidRemote} ] && kill -0 $(cat ${pidRemote}) 2>/dev/null; then echo already_running $(cat ${pidRemote}); else nohup env ${envPrefix} npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); fi`
    : `if [ -f ${pidRemote} ] && kill -0 $(cat ${pidRemote}) 2>/dev/null; then echo already_running $(cat ${pidRemote}); else nohup npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); fi`
  await exec(conn, startCmd)
  await exec(conn, `sleep 4; tail -n 50 ${logRemote} || true`)
  console.log('log:', logRemote)
} finally {
  conn.end()
}
