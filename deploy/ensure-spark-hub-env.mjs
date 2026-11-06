import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function loadEnv(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const e = { ...loadEnv(path.join(root, 'deploy/.env')), ...loadEnv(path.join(root, 'backend/.env')) }
const key = e.SHANGHAIOPC_AK || e.shanghaiopc_ak
if (!key) {
  console.error('no key')
  process.exit(1)
}

const cfg = {
  host: e.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(e.DEPLOY_SSH_PORT || 22),
  username: e.DEPLOY_SSH_USER || 'root',
  password: e.DEPLOY_SSH_PASSWORD || '',
}
const APP = e.DEPLOY_APP_DIR || '/opt/hongguoduanju'

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 30000 })
})

function exec(cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err)
      let out = ''
      let errOut = ''
      stream.on('data', d => { out += d; process.stdout.write(d) })
      stream.stderr.on('data', d => { errOut += d; process.stderr.write(d) })
      stream.on('close', code => code === 0 ? resolve(out) : reject(new Error(errOut || out || `exit ${code}`)))
    })
  })
}

const remoteCmd = [
  `ENV=${APP}/backend/.env`,
  `KEY='${key.replace(/'/g, `'\\''`)}'`,
  'touch "$ENV"',
  'grep -q "^SHANGHAIOPC_AK=" "$ENV" && sed -i "s|^SHANGHAIOPC_AK=.*|SHANGHAIOPC_AK=$KEY|" "$ENV" || printf "\\nSHANGHAIOPC_AK=%s\\n" "$KEY" >> "$ENV"',
  'grep -q "^shanghaiopc_ak=" "$ENV" && sed -i "s|^shanghaiopc_ak=.*|shanghaiopc_ak=$KEY|" "$ENV" || printf "shanghaiopc_ak=%s\\n" "$KEY" >> "$ENV"',
  'grep -E "SHANGHAIOPC|shanghaiopc" "$ENV" | sed "s/=.*/=***/"',
  'systemctl restart hongguoduanju',
  'sleep 3',
  'systemctl is-active hongguoduanju',
  `cd ${APP}/backend && node --import tsx -e "import { db, schema } from './src/db/index.ts'; const rows = db.select().from(schema.aiServiceConfigs).all().filter(r => r.serviceType==='video' && String(r.provider||'').includes('spark')); console.log(JSON.stringify(rows.map(r=>({id:r.id,name:r.name,active:!!r.isActive,hasKey:!!r.apiKey,base:r.baseUrl})),null,2))"`,
].join('\n')

await exec(remoteCmd)
conn.end()
console.log('env+config ok')
