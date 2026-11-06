/**
 * 抽取缺失音色，然后按 S2.5 最长 30s 继续交全集。
 * node deploy/run-cuojia-fill-voices-rest.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envText = fs.existsSync(path.join(root, 'deploy/.env')) ? fs.readFileSync(path.join(root, 'deploy/.env'), 'latin1') : ''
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
function exec(conn, command, { timeout = 180000 } = {}) {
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

const conn = await connect()
try {
  await exec(conn, `
    if [ -f ${APP_DIR}/data/tmp/cuojia-rest.pid ]; then
      kill "$(cat ${APP_DIR}/data/tmp/cuojia-rest.pid)" 2>/dev/null || true
      sleep 1
      kill -9 "$(cat ${APP_DIR}/data/tmp/cuojia-rest.pid)" 2>/dev/null || true
      echo stopped_rest
    fi
    mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts ${APP_DIR}/data/static/assets
  `)
  await uploadFile(conn, path.join(root, 'backend/scripts/_cuojia_fill_voices_remote.mjs'), `${APP_DIR}/backend/scripts/_cuojia_fill_voices_remote.mjs`)
  await uploadFile(conn, path.join(root, 'backend/scripts/_cuojia_rest_remote.mjs'), `${APP_DIR}/backend/scripts/_cuojia_rest_remote.mjs`)
  console.log('filling voices...')
  await exec(conn, `cd ${APP_DIR}/backend && npx tsx ${APP_DIR}/backend/scripts/_cuojia_fill_voices_remote.mjs`, { timeout: 240000 })
  await exec(conn, `
    : > ${APP_DIR}/data/tmp/cuojia-rest.log
    cd ${APP_DIR}/backend
    nohup env CUOJIA_EP_START=10 CUOJIA_EP_END=80 CUOJIA_SKIP_EPS=8 npx tsx ${APP_DIR}/backend/scripts/_cuojia_rest_remote.mjs >> ${APP_DIR}/data/tmp/cuojia-rest.log 2>&1 &
    echo $! > ${APP_DIR}/data/tmp/cuojia-rest.pid
    echo started_rest $(cat ${APP_DIR}/data/tmp/cuojia-rest.pid)
    sleep 10
    tail -n 30 ${APP_DIR}/data/tmp/cuojia-rest.log || true
  `)
} finally {
  conn.end()
}
