/**
 * Ensure SHANGHAIOPC_AK on remote backend/.env, then sync backend+frontend and restart.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const env = {
  ...loadEnvFile(path.join(deployDir, '.env')),
  ...loadEnvFile(path.join(root, 'backend', '.env')),
  ...process.env,
}
const key = env.SHANGHAIOPC_AK || env.shanghaiopc_ak
if (!key) {
  console.error('missing SHANGHAIOPC_AK')
  process.exit(1)
}
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: true, cwd: deployDir, ...opts })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

const patchScript = `
ENV=/opt/hongguoduanju/backend/.env
KEY=${JSON.stringify(key)}
touch "$ENV"
if grep -q '^SHANGHAIOPC_AK=' "$ENV"; then
  sed -i "s|^SHANGHAIOPC_AK=.*|SHANGHAIOPC_AK=$KEY|" "$ENV"
else
  echo "SHANGHAIOPC_AK=$KEY" >> "$ENV"
fi
if grep -q '^shanghaiopc_ak=' "$ENV"; then
  sed -i "s|^shanghaiopc_ak=.*|shanghaiopc_ak=$KEY|" "$ENV"
else
  echo "shanghaiopc_ak=$KEY" >> "$ENV"
fi
grep -E 'SHANGHAIOPC|shanghaiopc' "$ENV" | sed 's/=.*/=***/'
`

console.log('==> patch remote .env')
await run('node', ['remote.mjs', 'exec', patchScript])

console.log('==> sync-backend-src')
await run('node', ['remote.mjs', 'sync-backend-src'])

console.log('==> sync-frontend')
await run('node', ['remote.mjs', 'sync-frontend'])

console.log('==> verify')
await run('node', ['remote.mjs', 'exec', `
  test -f /opt/hongguoduanju/frontend/dist/index.html && echo FRONTEND_OK
  test -f /opt/hongguoduanju/backend/src/constants/spark-hub.ts && echo SPARK_CONST_OK
  test -f /opt/hongguoduanju/backend/src/services/adapters/spark-hub-video.ts && echo SPARK_ADAPTER_OK
  systemctl is-active hongguoduanju
  journalctl -u hongguoduanju -n 40 --no-pager | grep -iE 'spark-hub|通道10|listening|error' || true
  cd /opt/hongguoduanju/backend && node --import tsx -e "
    import { db, schema } from './src/db/index.ts'
    const rows = db.select().from(schema.aiServiceConfigs).all()
      .filter(r => r.serviceType === 'video' && String(r.provider||'').includes('spark'))
    console.log('spark_configs', rows.map(r => ({ id: r.id, name: r.name, active: r.isActive, hasKey: !!r.apiKey, base: r.baseUrl })))
  "
`])

console.log('==> channel 10 deploy done')
