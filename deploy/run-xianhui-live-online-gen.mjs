/**
 * 上传真人提示词任务并在线上后台串行重生。
 * 用法（仓库根）: node deploy/run-xianhui-live-online-gen.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'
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

const parsed = spawnSync('python', [path.join(root, 'deploy', 'parse-xianhui-live-prompts.py')], { encoding: 'utf8' })
if (parsed.status !== 0) {
  console.error(parsed.stdout || '')
  console.error(parsed.stderr || '')
  process.exit(parsed.status || 1)
}
console.log(parsed.stdout.trim())

const jobsLocal = path.join(root, 'data', 'tmp', 'xianhui-live-jobs.json')
const runnerLocal = path.join(root, 'deploy', 'xianhui-live-gen-on-server.mjs')
const jobsRemote = `${APP_DIR}/data/tmp/xianhui-live-jobs.json`
const runnerRemote = `${APP_DIR}/backend/scripts/xianhui-live-gen-on-server.mjs`
const logRemote = `${APP_DIR}/data/tmp/xianhui-live-gen.log`
const stateRemote = `${APP_DIR}/data/tmp/xianhui-live-gen-state.json`
const pidRemote = `${APP_DIR}/data/tmp/xianhui-live-gen.pid`
const restart = process.argv.includes('--restart')

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  await uploadFile(conn, jobsLocal, jobsRemote)
  await uploadFile(conn, runnerLocal, runnerRemote)
  await uploadFile(conn, path.join(root, 'deploy/_query-xianhui-credits.mjs'), `${APP_DIR}/backend/scripts/_query-xianhui-credits.mjs`)
  await exec(conn, `cd ${APP_DIR}/backend && node scripts/_query-xianhui-credits.mjs`)

  await exec(conn, `
    PIDFILE=${pidRemote}
    if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
      if [ "${restart ? '1' : '0'}" = "1" ]; then
        echo "stopping pid=$(cat "$PIDFILE")"
        kill "$(cat "$PIDFILE")" 2>/dev/null || true
        sleep 2
        kill -9 "$(cat "$PIDFILE")" 2>/dev/null || true
      else
        echo "already_running pid=$(cat "$PIDFILE")"
        exit 0
      fi
    fi
    cd ${APP_DIR}/backend
    nohup npx tsx ${runnerRemote} >> ${logRemote} 2>&1 &
    echo $! > "$PIDFILE"
    echo "started_pid $(cat "$PIDFILE")"
    sleep 8
    echo '---PID---'
    cat "$PIDFILE" 2>/dev/null || true
    echo '---LOG---'
    tail -n 40 ${logRemote} || true
    echo '---STATE---'
    python3 - <<'PY'
import json,os
p="${stateRemote}"
print(open(p,encoding="utf-8").read()[:2000] if os.path.exists(p) else "no-state")
PY
  `)
} finally {
  conn.end()
}
