/**
 * 先生成红盖头罩脸道具/定妆，再提交第8集。
 * 用法（仓库根）: node deploy/run-cuojia-ep8.mjs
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

function startNohup(scriptRemote, logRemote, pidRemote, restart) {
  return `
    PIDFILE=${pidRemote}
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      if [ "${restart ? '1' : '0'}" = "1" ]; then
        echo "stopping pid=$(cat "$PIDFILE")"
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
    nohup npx tsx ${scriptRemote} >> ${logRemote} 2>&1 &
    echo $! > "$PIDFILE"
    echo "started_pid $(cat "$PIDFILE")"
  `
}

const veilLocal = path.join(root, 'backend/scripts/_cuojia_gen_veil_on_remote.mjs')
const ep8Local = path.join(root, 'backend/scripts/_cuojia_ep8_remote.mjs')
const veilRemote = `${APP_DIR}/backend/scripts/_cuojia_gen_veil_on_remote.mjs`
const ep8Remote = `${APP_DIR}/backend/scripts/_cuojia_ep8_remote.mjs`
const veilLog = `${APP_DIR}/data/tmp/cuojia-veil-on.log`
const veilPid = `${APP_DIR}/data/tmp/cuojia-veil-on.pid`
const ep8Log = `${APP_DIR}/data/tmp/cuojia-ep8.log`
const ep8Pid = `${APP_DIR}/data/tmp/cuojia-ep8.pid`
const onlyEp8 = process.argv.includes('--ep8-only')
const restart = process.argv.includes('--restart')

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, veilLocal, veilRemote)
  await uploadFile(conn, ep8Local, ep8Remote)

  if (onlyEp8) {
    await exec(conn, startNohup(ep8Remote, ep8Log, ep8Pid, restart) + `
      sleep 28
      echo '---EP8 LOG---'
      tail -n 80 ${ep8Log} || true
    `)
  } else {
    await exec(conn, startNohup(veilRemote, veilLog, veilPid, restart))
    await exec(conn, `sleep 8; echo '---VEIL LOG---'; tail -n 30 ${veilLog} || true`)
    console.log('veil gen started; waiting then will launch ep8')
  }
} finally {
  conn.end()
}
