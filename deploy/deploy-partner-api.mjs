/**
 * 主站合作商 Agent API 上线：同步 backend/src 并重启，冒烟 /partners。
 * 用法：node deploy/deploy-partner-api.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const required = [
  'backend/src/services/partners.ts',
  'backend/src/routes/partner-api.ts',
  'backend/src/routes/partners.ts',
]
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('缺少文件', rel)
    process.exit(1)
  }
}
const indexTs = fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8')
if (!indexTs.includes("api.route('/partner/v1'") || !indexTs.includes("api.route('/partners'")) {
  console.error('index.ts 未挂载 partner 路由')
  process.exit(1)
}
const dbIndex = fs.readFileSync(path.join(root, 'backend/src/db/index.ts'), 'utf8')
if (!dbIndex.includes('CREATE TABLE IF NOT EXISTS partners')) {
  console.error('db/index.ts 未包含 partners 建表')
  process.exit(1)
}

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: { ...process.env, ALLOW_UPLOAD_DB: '0' },
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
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
function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

await run(['sync-backend-src'], '同步 backend/src + 重启')

const conn = await connect()
try {
  await exec(conn, `
set -e
test -f ${APP}/backend/src/services/partners.ts
test -f ${APP}/backend/src/routes/partner-api.ts
test -f ${APP}/backend/src/routes/partners.ts
grep -q "partner/v1" ${APP}/backend/src/index.ts
systemctl is-active hongguoduanju
sleep 2
curl -sS -o /tmp/partner-health.json -w "%{http_code}" http://127.0.0.1:5679/api/v1/health
echo
cat /tmp/partner-health.json
echo
# 无 token 应 401
code=$(curl -sS -o /tmp/partner-me.json -w "%{http_code}" http://127.0.0.1:5679/api/v1/partner/v1/me || true)
echo "partner/me_without_token=$code"
# admin 列表需登录；用库里 admin 签发太重，只验路由存在：无 JWT 访问 /partners 应 401
code2=$(curl -sS -o /tmp/partners.json -w "%{http_code}" http://127.0.0.1:5679/api/v1/partners || true)
echo "partners_without_jwt=$code2"
# 表已创建
cd ${APP}/backend && python3 - <<'PY'
import sqlite3
c=sqlite3.connect('${APP}/data/huobao_drama.db')
tables={r[0] for r in c.execute("select name from sqlite_master where type='table'")}
for t in ('partners','partner_api_tokens','partner_jobs'):
    print(t, 'OK' if t in tables else 'MISSING')
    if t not in tables: raise SystemExit(1)
print('schema_ok')
PY
`)
  console.log('\n==> 主站合作商 API 已上线')
} finally {
  conn.end()
}
