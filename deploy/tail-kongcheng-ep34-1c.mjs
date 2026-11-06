import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy/.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const conn = new Client()
await new Promise((res, rej) => {
  conn.on('ready', res)
  conn.on('error', rej)
  conn.connect({
    host: process.env.DEPLOY_SSH_HOST,
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD || '',
    readyTimeout: 30000,
  })
})
await new Promise((res, rej) => {
  conn.exec(
    `echo PID=$(cat ${APP}/data/tmp/kongcheng-ep34-1c-resubmit.pid 2>/dev/null); ps -p $(cat ${APP}/data/tmp/kongcheng-ep34-1c-resubmit.pid 2>/dev/null) -o pid,etime,cmd 2>/dev/null || echo dead; echo ---LOG---; tail -n 40 ${APP}/data/tmp/kongcheng-ep34-1c-resubmit.log; echo ---DB---; python3 - <<'PY'
import sqlite3
db=sqlite3.connect('${APP}/data/huobao_drama.db')
r=db.execute('SELECT id,status,error_msg,video_url FROM video_generations WHERE id=9949').fetchone()
print(r)
PY`,
    (e, s) => {
      if (e) return rej(e)
      s.on('data', (d) => process.stdout.write(d))
      s.stderr.on('data', (d) => process.stderr.write(d))
      s.on('close', () => res())
    },
  )
})
conn.end()
