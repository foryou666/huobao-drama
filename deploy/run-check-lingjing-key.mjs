import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}
const conn = new Client()
await new Promise((res, rej) => {
  conn.on('ready', res).on('error', rej).connect({ ...cfg, readyTimeout: 60000 })
})
await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastPut(path.join(deployDir, '_remote-check-lingjing-key.mjs'), '/tmp/_remote-check-lingjing-key.mjs', (e) => {
      sftp.end(); e ? reject(e) : resolve()
    })
  })
})
await new Promise((resolve) => {
  conn.exec(`cp /tmp/_remote-check-lingjing-key.mjs ${APP}/backend/ && cd ${APP}/backend && npx --yes tsx _remote-check-lingjing-key.mjs`, (err, stream) => {
    if (err) { console.error(err); resolve(); return }
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', () => resolve())
  })
})
conn.end()
