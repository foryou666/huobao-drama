/**
 * 补提 ep34 失败镜 34-1C
 * node deploy/run-kongcheng-ep34-1c-resubmit.mjs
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
function exec(conn, command, { timeout = 120000 } = {}) {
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
  'backend/scripts/_kongcheng_dialogue_coverage.mjs',
  'backend/scripts/kongcheng-ep34-1c-resubmit-on-server.mjs',
]
const runnerRemote = `${APP_DIR}/backend/scripts/kongcheng-ep34-1c-resubmit-on-server.mjs`
const logRemote = `${APP_DIR}/data/tmp/kongcheng-ep34-1c-resubmit.log`
const pidRemote = `${APP_DIR}/data/tmp/kongcheng-ep34-1c-resubmit.pid`

const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP_DIR}/data/tmp ${APP_DIR}/backend/scripts`)
  for (const f of files) {
    await uploadFile(conn, f, `${APP_DIR}/${f}`)
    console.log('uploaded', f)
  }
  await exec(
    conn,
    `if [ -f ${pidRemote} ]; then kill $(cat ${pidRemote}) 2>/dev/null || true; rm -f ${pidRemote}; fi; nohup env KONGCHENG_NO_HEI=1 npx --yes tsx ${runnerRemote} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote})`,
  )
  await exec(conn, `sleep 12; tail -n 60 ${logRemote} || true`)
  console.log('log:', logRemote)
} finally {
  conn.end()
}
