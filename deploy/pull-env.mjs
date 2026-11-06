/**
 * Pull production backend/.env to local (no DB). Backs up existing local file first.
 */
import fs from 'fs'
import path from 'path'
import { Client } from 'ssh2'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envText = fs.readFileSync(path.join(root, 'deploy/.env'), 'utf8')
const cfg = {}
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^\s*([^#=]+)=(.*)$/)
  if (m) cfg[m[1].trim()] = m[2].trim()
}

const APP_DIR = cfg.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const localPath = path.join(root, 'backend/.env')
const remotePath = `${APP_DIR}/backend/.env`

function backupLocalIfExists(relPath) {
  const abs = path.join(root, relPath)
  if (!fs.existsSync(abs)) return
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupDir = path.join(root, 'data', 'backups', `pull-env-${stamp}`)
  fs.mkdirSync(backupDir, { recursive: true })
  const dest = path.join(backupDir, path.basename(relPath))
  fs.copyFileSync(abs, dest)
  console.log(`本地备份: ${dest}`)
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({
      host: cfg.DEPLOY_SSH_HOST || '8.160.163.57',
      port: Number(cfg.DEPLOY_SSH_PORT || 22),
      username: cfg.DEPLOY_SSH_USER || 'root',
      password: cfg.DEPLOY_SSH_PASSWORD || '',
      readyTimeout: 60000,
    })
  })
}

function downloadFile(conn, remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(local), { recursive: true })
      sftp.fastGet(remote, local, (getErr) => {
        sftp.end()
        if (getErr) reject(getErr)
        else resolve(local)
      })
    })
  })
}

console.log(`==> 从 ${cfg.DEPLOY_SSH_HOST || 'server'} 拉取 ${remotePath}`)
backupLocalIfExists('backend/.env')
const conn = await connect()
try {
  await downloadFile(conn, remotePath, localPath)
  const kb = (fs.statSync(localPath).size / 1024).toFixed(1)
  const keys = fs.readFileSync(localPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*([A-Za-z0-9_-]+)=/))
    .filter(Boolean)
    .map((m) => m[1])
  console.log(`已写入 ${localPath} (${kb} KB, ${keys.length} 项)`)
  console.log('请重启本地 backend 使配置生效。')
} finally {
  conn.end()
}
