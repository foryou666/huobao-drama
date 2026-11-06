import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve)
  conn.on('error', reject)
  conn.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 60000,
  })
})

await new Promise((resolve, reject) => {
  conn.exec(`
    echo '=== routes ensure/meta ==='
    grep -n 'ensureRemakeClip\\|app.get(.*/meta\\|SHORT_REMAKE\\|course-packs' /opt/hongguoduanju/backend/src/routes/viral-remake.ts | head -40
    echo '=== is routes a service file? ==='
    head -n 8 /opt/hongguoduanju/backend/src/routes/viral-remake.ts
    echo '=== svc ==='
    grep -n 'SHORT_REMAKE_MAX_SEC' /opt/hongguoduanju/backend/src/services/viral-remake.ts | head -10
    echo '=== journal ==='
    journalctl -u hongguoduanju -n 50 --no-pager | tail -n 50
  `, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
})
conn.end()
