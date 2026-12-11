/**
 * 通道10 S2.0 参考上限：提交时拒绝超限，不再静默丢掉第 10 张图。
 * - 只上传改动的 backend 源码 + 轻量 frontend dist
 * - 不打包 data/static，不上传、不覆盖生产数据库
 */
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'

function loadEnv(filePath) {
  const out = {}
  if (!fs.existsSync(filePath)) return out
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return out
}

const env = {
  ...process.env,
  ...loadEnv(path.join(root, 'deploy', '.env')),
}

const files = [
  'backend/src/utils/spark-hub-video-options.ts',
  'backend/src/routes/videos.ts',
]

for (const rel of files) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!text.includes('assertSparkHubReferencesAllowed')) {
    console.error('缺少 assertSparkHubReferencesAllowed', rel)
    process.exit(1)
  }
}

const cfg = {
  host: env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(env.DEPLOY_SSH_PORT || 22),
  username: env.DEPLOY_SSH_USER || 'root',
  password: env.DEPLOY_SSH_PASSWORD || '',
}
if (!cfg.password) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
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

function upload(conn, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(localPath, remotePath, (putErr) => {
        sftp.end()
        if (putErr) reject(putErr)
        else resolve()
      })
    })
  })
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: 'inherit', shell: false })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

const conn = await connect()
try {
  console.log('==> 轻量上传 backend（不碰 dist / static / db）')
  for (const rel of files) {
    const remote = `${APP}/${rel.replace(/\\/g, '/')}`
    await upload(conn, path.join(root, rel), remote)
    console.log('uploaded', rel)
  }
  await exec(conn, `grep -n assertSparkHubReferencesAllowed ${APP}/backend/src/routes/videos.ts ${APP}/backend/src/utils/spark-hub-video-options.ts`)
  await exec(conn, `test -f ${APP}/data/huobao_drama.db && echo DB_UNTOUCHED`)
} finally {
  conn.end()
}

console.log('==> 轻量上传 frontend dist（保留演示视频，不碰 data/static / db）')
await run(process.execPath, ['deploy/remote.mjs', 'sync-frontend'])

const conn2 = await connect()
try {
  await exec(conn2, `
set -e
for i in $(seq 1 25); do
  sleep 2
  if curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health; then
    echo HEALTH_OK
    exit 0
  fi
done
echo HEALTH_FAIL
exit 1
`)
  await exec(conn2, `test -f ${APP}/data/huobao_drama.db && echo DB_STILL_THERE`)
} finally {
  conn2.end()
}

console.log('==> 完成：S2.0 超限会在提交时拒绝。未覆盖生产数据库。')
