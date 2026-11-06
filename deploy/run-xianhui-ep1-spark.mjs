/**
 * 上传并后台提交《贤惠女人》第1集视频。不打断真人资产重生。
 * 用法（仓库根）: node deploy/run-xianhui-ep1-spark.mjs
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

function exec(conn, command, { timeout = 120000 } = {}) {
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

const runnerLocal = path.join(root, 'backend/scripts/xianhui-ep1-spark-on-server.mjs')
const runnerRemote = `${APP_DIR}/backend/scripts/xianhui-ep1-spark-on-server.mjs`
const logRemote = `${APP_DIR}/data/tmp/xianhui-ep1-spark.log`
const pidRemote = `${APP_DIR}/data/tmp/xianhui-ep1-spark.pid`
const imgPidRemote = `${APP_DIR}/data/tmp/xianhui-live-gen.pid`
const restart = process.argv.includes('--restart')

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, runnerLocal, runnerRemote)

  await exec(conn, `
    echo '---IMAGE_GEN---'
    if [ -f ${imgPidRemote} ] && kill -0 "$(cat ${imgPidRemote})" 2>/dev/null; then
      echo "live_image_alive pid=$(cat ${imgPidRemote})"
    else
      echo "live_image_not_running"
    fi
    echo '---EP1_VIDEO---'
    PIDFILE=${pidRemote}
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      if [ "${restart ? '1' : '0'}" = "1" ]; then
        echo "stopping_ep1 pid=$(cat "$PIDFILE")"
        kill "$(cat "$PIDFILE")" 2>/dev/null || true
        sleep 2
        kill -9 "$(cat "$PIDFILE")" 2>/dev/null || true
      else
        echo "already_running pid=$(cat "$PIDFILE")"
        tail -n 30 ${logRemote} || true
        exit 0
      fi
    fi
    cd ${APP_DIR}/backend
    nohup npx tsx ${runnerRemote} >> ${logRemote} 2>&1 &
    echo $! > "$PIDFILE"
    echo "started_pid $(cat "$PIDFILE")"
    sleep 12
    echo '---LOG---'
    tail -n 50 ${logRemote} || true
  `)
} finally {
  conn.end()
}
