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
    `echo PID=$(cat ${APP}/data/tmp/kongcheng-batch-spark.pid 2>/dev/null); ps -p $(cat ${APP}/data/tmp/kongcheng-batch-spark.pid 2>/dev/null) -o pid,etime,cmd 2>/dev/null || echo dead; echo ---LOG---; tail -n 120 ${APP}/data/tmp/kongcheng-batch-spark.log; echo ---JOBS---; python3 - <<'PY'
import json,os
p='${APP}/data/tmp/kongcheng-batch-spark-jobs.json'
if not os.path.exists(p):
  print('no jobs yet'); raise SystemExit
j=json.load(open(p))
print('from',j.get('from'),'to',j.get('to'),'hei',j.get('hei'),'n',len(j.get('submitted') or []))
from collections import Counter
c=Counter((x.get('episode'), x.get('status') if not x.get('reused') else 'reused') for x in (j.get('submitted') or []))
for k,v in sorted(c.items()):
  print(k,v)
print('last5', (j.get('submitted') or [])[-5:])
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
