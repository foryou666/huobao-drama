import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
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

const conn = await new Promise((resolve, reject) => {
  const c = new Client()
  c.on('ready', () => resolve(c))
  c.on('error', reject)
  c.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
})

const cmd = [
  `PIDF=${APP}/data/tmp/kongcheng-recertify-chars.pid`,
  `LOG=${APP}/data/tmp/kongcheng-recertify-chars.log`,
  'echo PID=$(cat $PIDF 2>/dev/null)',
  'ps -p $(cat $PIDF 2>/dev/null) -o pid,etime,cmd 2>/dev/null || echo dead',
  'echo ---',
  'tail -n 100 $LOG',
].join('; ')

await new Promise((resolve, reject) => {
  conn.exec(cmd, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', resolve)
  })
})
conn.end()
