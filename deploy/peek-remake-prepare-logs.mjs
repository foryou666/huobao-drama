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
    echo '=== journal viral-remake prepare ==='
    journalctl -u hongguoduanju --since '2026-10-28 14:00:00' --until '2026-10-29 09:00:00' --no-pager 2>/dev/null \\
      | grep -E 'viral-remake/prepare|douyin|v\\.douyin|iesdouyin' \\
      | tail -n 120 || true
    echo '=== nginx access ==='
    for f in /var/log/nginx/access.log /var/log/nginx/access.log.1 /www/wwwlogs/*.log; do
      [ -f "$f" ] || continue
      echo FILE "$f"
      grep -E 'viral-remake/prepare' "$f" 2>/dev/null | tail -n 40 || true
    done
    echo '=== app log files ==='
    ls -la /opt/hongguoduanju/backend/logs 2>/dev/null | head
    ls -la /opt/hongguoduanju/data/logs 2>/dev/null | head
    find /opt/hongguoduanju -name '*.log' 2>/dev/null | head -30
  `, (err, stream) => {
    if (err) return reject(err)
    stream.on('data', (d) => process.stdout.write(d))
    stream.stderr.on('data', (d) => process.stderr.write(d))
    stream.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
})
conn.end()
