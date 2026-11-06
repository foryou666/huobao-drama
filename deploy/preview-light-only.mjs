/**
 * Download a few light-only result images for visual QA.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const text = fs.readFileSync(path.join(root, 'deploy', '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT = path.join(root, 'backend/scripts/_animal_light_only_preview')
const paths = [
  'static/images/d516b024-a194-4dca-bce2-f2a6f9519822.png',
  'static/images/15b7032b-bf3a-4224-b0f3-4c28f7fcebc6.png',
  'static/images/4bc38058-37ec-4cbc-968f-888cc1a67e0b.png',
  'static/images/99baa3ab-734e-4a14-be55-18d84f85036e.png',
]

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
    conn.connect({ ...cfg, readyTimeout: 30000 })
  })
}

function downloadFile(conn, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      fs.mkdirSync(path.dirname(localPath), { recursive: true })
      sftp.fastGet(remotePath, localPath, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const conn = await connect()
try {
  fs.mkdirSync(OUT, { recursive: true })
  for (const p of paths) {
    const remote = `${APP_DIR}/data/${p}`
    const local = path.join(OUT, path.basename(p))
    await downloadFile(conn, remote, local)
    console.log('got', local)
  }
} finally {
  conn.end()
}
