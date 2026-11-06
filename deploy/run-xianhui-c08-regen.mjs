/**
 * 上传并后台跑 C08 认证 + 37集后纠错新镜头（新视频 ID，不覆盖旧错片）。
 * node deploy/run-xianhui-c08-regen.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, 'deploy', '.env')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/)
    if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
  }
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

const runnerLocal = path.join(root, 'backend/scripts/xianhui-c08-regen-spark.mjs')
const runnerRemote = `${APP_DIR}/backend/scripts/xianhui-c08-regen-spark.mjs`
const logRemote = `${APP_DIR}/data/tmp/xianhui-c08-regen.log`
const pidRemote = `${APP_DIR}/data/tmp/xianhui-c08-regen.pid`
const fullPid = `${APP_DIR}/data/tmp/xianhui-full-spark.pid`

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, runnerLocal, runnerRemote)
  await exec(conn, `
    set -e
    echo '---FULL---'
    f=${fullPid}
    if [ -f "$f" ]; then pid=$(cat "$f"); if kill -0 "$pid" 2>/dev/null; then echo full_spark_alive $pid; else echo full_spark_dead $pid; fi; else echo full_spark_no-pid; fi
    PIDFILE=${pidRemote}
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      echo already_running pid=$(cat "$PIDFILE")
      tail -n 30 ${logRemote} || true
      exit 0
    fi
    cd ${APP_DIR}/backend
    : > ${logRemote}
    nohup npx tsx ${runnerRemote} >> ${logRemote} 2>&1 &
    echo $! > "$PIDFILE"
    echo started_pid $(cat "$PIDFILE")
    sleep 10
    echo '---LOG---'
    tail -n 50 ${logRemote} || true
  `)
} finally {
  conn.end()
}
