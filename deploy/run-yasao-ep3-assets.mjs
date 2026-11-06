import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}
function connect() {
  return new Promise((resolve, reject) => {
    const c = new Client()
    c.on('ready', () => resolve(c))
    c.on('error', reject)
    c.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}
function exec(conn, command, timeout = 120000) {
  return new Promise((resolve, reject) => {
    let stdout = '', stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0 || code == null) resolve(stdout)
        else reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}
function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

const remotePath = `${APP}/backend/scripts/submit-yasao-ep3-assets.mjs`
const logRemote = `${APP}/data/tmp/yasao-ep3-assets.log`
const pidRemote = `${APP}/data/tmp/yasao-ep3-assets.pid`
const conn = await connect()
try {
  await exec(conn, `mkdir -p ${APP}/data/tmp ${APP}/backend/scripts`)
  await upload(conn, path.join(deployDir, 'submit-yasao-ep3-assets.mjs'), remotePath)
  await exec(conn, `rm -f ${pidRemote}; nohup npx --yes tsx ${remotePath} > ${logRemote} 2>&1 & echo $! > ${pidRemote}; echo started $(cat ${pidRemote}); sleep 15; tail -n 30 ${logRemote}`, 90000)
} finally {
  conn.end()
}
