/**
 * 停掉第9集失败提交，把三维立绘送通道10人像认证。
 * node deploy/run-cuojia-ep9-cert.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, 'deploy', '.env')
const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'latin1') : ''
for (const line of envText.split(/\r?\n/)) {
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
    conn.connect({ ...cfg, readyTimeout: 30000, keepaliveInterval: 15000 })
  })
}
function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve()
        else reject(new Error('exit ' + code))
      })
      stream.on('data', (d) => process.stdout.write(d))
      stream.stderr.on('data', (d) => process.stderr.write(d))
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

const genLocal = path.join(root, 'backend/scripts/_cuojia_cert_ep9_spark_remote.mjs')
const genRemote = `${APP_DIR}/backend/scripts/_cuojia_cert_ep9_spark_remote.mjs`
const logRemote = `${APP_DIR}/data/tmp/cuojia-ep9-cert.log`
const pidRemote = `${APP_DIR}/data/tmp/cuojia-ep9-cert.pid`
const ep9Pid = `${APP_DIR}/data/tmp/cuojia-ep9.pid`

const conn = await connect()
try {
  await exec(conn, `
    if [ -f ${ep9Pid} ]; then
      kill "$(cat ${ep9Pid})" 2>/dev/null || true
      sleep 1
      kill -9 "$(cat ${ep9Pid})" 2>/dev/null || true
      echo stopped_ep9_submit
    fi
    mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts
  `)
  await uploadFile(conn, genLocal, genRemote)
  await exec(conn, `
    : > ${logRemote}
    cd ${APP_DIR}/backend
    nohup npx tsx ${genRemote} >> ${logRemote} 2>&1 &
    echo $! > ${pidRemote}
    echo started_pid $(cat ${pidRemote})
    sleep 12
    tail -n 40 ${logRemote} || true
  `)
} finally {
  conn.end()
}
