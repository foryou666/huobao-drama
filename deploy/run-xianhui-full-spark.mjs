/**
 * 上传并后台提交《贤惠女人》60集。已有成片改挂，缺镜续交。通道10 Seedance 2.0 480p 9:16 15s。
 * 用法（仓库根）: node deploy/run-xianhui-full-spark.mjs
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
  if (!cfg.password) {
    console.error('请设置 DEPLOY_SSH_PASSWORD（deploy/.env）')
    process.exit(1)
  }
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 30000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 180000 } = {}) {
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
      const abs = path.isAbsolute(localPath) ? localPath : path.join(root, localPath)
      const remoteDir = path.posix.dirname(remotePath.replace(/\\/g, '/'))
      sftp.mkdir(remoteDir, { mode: 0x1ed }, () => {
        sftp.fastPut(abs, remotePath, (putErr) => {
          sftp.end()
          if (putErr) reject(putErr)
          else resolve()
        })
      })
    })
  })
}

const restart = process.argv.includes('--restart')
const runnerLocal = path.join(root, 'backend/scripts/xianhui-full-spark-on-server.mjs')
const shotsLocal = path.join(root, 'data/tmp/xianhui-full-shots.json')
const jobsLocal = path.join(root, 'data/tmp/xianhui-live-jobs.json')
const runnerRemote = `${APP_DIR}/backend/scripts/xianhui-full-spark-on-server.mjs`
const shotsRemote = `${APP_DIR}/data/tmp/xianhui-full-shots.json`
const jobsRemote = `${APP_DIR}/data/tmp/xianhui-live-jobs.json`
const logRemote = `${APP_DIR}/data/tmp/xianhui-full-spark.log`
const pidRemote = `${APP_DIR}/data/tmp/xianhui-full-spark.pid`

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, runnerLocal, runnerRemote)
  await uploadFile(conn, shotsLocal, shotsRemote)
  if (fs.existsSync(jobsLocal)) await uploadFile(conn, jobsLocal, jobsRemote)

  await exec(conn, `
    PIDFILE=${pidRemote}
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      if [ "${restart ? '1' : '0'}" = "1" ]; then
        echo "stopping_full pid=$(cat "$PIDFILE")"
        kill "$(cat "$PIDFILE")" 2>/dev/null || true
        sleep 2
        kill -9 "$(cat "$PIDFILE")" 2>/dev/null || true
      else
        echo "already_running pid=$(cat "$PIDFILE")"
        tail -n 40 ${logRemote} || true
        exit 0
      fi
    fi
    : > ${logRemote}
    cd ${APP_DIR}/backend
    nohup npx tsx ${runnerRemote} >> ${logRemote} 2>&1 &
    echo $! > "$PIDFILE"
    echo "started_pid $(cat "$PIDFILE")"
    sleep 18
    echo '---LOG---'
    tail -n 80 ${logRemote} || true
  `)
} finally {
  conn.end()
}
