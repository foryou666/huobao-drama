/**
 * 启动后续全集：先出三维立绘，同时从第10集开始交视频。
 * node deploy/run-cuojia-rest.mjs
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

const files = [
  ['backend/scripts/_cuojia_rest_remote.mjs', `${APP_DIR}/backend/scripts/_cuojia_rest_remote.mjs`],
]

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  for (const [local, remote] of files) {
    console.log('upload', local)
    await uploadFile(conn, path.join(root, local), remote)
  }
  await exec(conn, `
    set -e
    if [ -f ${APP_DIR}/data/tmp/cuojia-rest.pid ]; then
      old=$(cat ${APP_DIR}/data/tmp/cuojia-rest.pid)
      if kill -0 "$old" 2>/dev/null; then
        echo stop_rest $old
        kill "$old" || true
        sleep 2
        kill -9 "$old" 2>/dev/null || true
      fi
    fi
    python3 - <<'PY'
import sqlite3
from datetime import datetime, timezone
db=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")
now=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
ids=(9541,9542,9543,9544,9545)
rows=list(db.execute("SELECT id,status,deleted_at FROM video_generations WHERE id IN (%s)" % ",".join(map(str,ids))))
print("EXTRAS", rows)
for r in rows:
    if not r[2]:
        db.execute("UPDATE video_generations SET deleted_at=?, updated_at=? WHERE id=?", (now, now, r[0]))
        print(" tombstone", r[0], r[1])
db.commit()
print("tombstoned")
PY
    : > ${APP_DIR}/data/tmp/cuojia-rest.log
    nohup env CUOJIA_EP_START=10 CUOJIA_EP_END=80 CUOJIA_SKIP_EPS=8 npx tsx ${APP_DIR}/backend/scripts/_cuojia_rest_remote.mjs >> ${APP_DIR}/data/tmp/cuojia-rest.log 2>&1 &
    echo $! > ${APP_DIR}/data/tmp/cuojia-rest.pid
    echo started_rest $(cat ${APP_DIR}/data/tmp/cuojia-rest.pid)
    sleep 20
    echo '=== REST ==='
    tail -n 60 ${APP_DIR}/data/tmp/cuojia-rest.log || true
  `, { timeout: 180000 })
} finally {
  conn.end()
}
