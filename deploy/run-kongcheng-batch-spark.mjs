/**
 * 上传并后台跑批量分镜（默认 6–62，不挂 hei，快节奏）
 * node deploy/run-kongcheng-batch-spark.mjs
 * env: KONGCHENG_FROM KONGCHENG_TO KONGCHENG_ONLY_EPS KONGCHENG_FORCE_NEW KONGCHENG_NO_HEI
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
function exec(conn, command, { timeout = 180000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = '', stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('timeout'))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => {
        stdout += d
        process.stdout.write(d)
      })
      stream.stderr.on('data', (d) => {
        stderr += d
        process.stderr.write(d)
      })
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
        sftp.fastPut(abs, remotePath, (e) => {
          sftp.end()
          e ? reject(e) : resolve()
        })
      })
    })
  })
}

const files = [
  'backend/scripts/_kongcheng_spark_lib.mjs',
  'backend/scripts/_kongcheng_auto_packs.mjs',
  'backend/scripts/_kongcheng_dialogue_coverage.mjs',
  'backend/scripts/_kongcheng_script.txt',
  'backend/scripts/kongcheng-batch-spark-on-server.mjs',
]
const runnerRemote = `${APP_DIR}/backend/scripts/kongcheng-batch-spark-on-server.mjs`
const logRemote = `${APP_DIR}/data/tmp/kongcheng-batch-spark.log`
const pidRemote = `${APP_DIR}/data/tmp/kongcheng-batch-spark.pid`

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  for (const f of files) {
    await uploadFile(conn, f, `${APP_DIR}/${f.replace(/\\/g, '/')}`)
    console.log('uploaded', f)
  }
  const from = String(process.env.KONGCHENG_FROM ?? '6').trim()
  const to = String(process.env.KONGCHENG_TO ?? '62').trim()
  const noHei = String(process.env.KONGCHENG_NO_HEI ?? '1').trim()
  const force = String(process.env.KONGCHENG_FORCE_NEW || '').trim()
  const onlyEps = String(process.env.KONGCHENG_ONLY_EPS || '').trim()
  const onlyCodes = String(process.env.KONGCHENG_ONLY_CODES || '').trim()
  const pollEach = String(process.env.KONGCHENG_POLL_EACH || '').trim()
  const envParts = [`KONGCHENG_NO_HEI=${noHei}`, `KONGCHENG_FROM=${from}`, `KONGCHENG_TO=${to}`]
  if (force) envParts.push(`KONGCHENG_FORCE_NEW=${force}`)
  if (onlyEps) envParts.push(`KONGCHENG_ONLY_EPS=${onlyEps}`)
  if (onlyCodes) envParts.push(`KONGCHENG_ONLY_CODES=${onlyCodes}`)
  if (pollEach) envParts.push(`KONGCHENG_POLL_EACH=${pollEach}`)
  const envPrefix = envParts.join(' ')
  console.log('start nohup', envPrefix)
  // 先杀掉旧 batch（若有）
  await exec(
    conn,
    `if [ -f ${pidRemote} ]; then kill $(cat ${pidRemote}) 2>/dev/null || true; rm -f ${pidRemote}; fi; nohup env ${envPrefix} npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote})`,
  )
  await exec(conn, `sleep 10; tail -n 80 ${logRemote} || true`)
  console.log('log:', logRemote)
} finally {
  conn.end()
}
