/**
 * 开放手机号短信注册（frontend 2.5.50）。同步 backend/src + .env + frontend，校验短信配置。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const backendEnv = fs.readFileSync(path.join(root, 'backend/.env'), 'utf8')
for (const key of [
  'ALIYUN_SMS_ACCESS_KEY_ID',
  'ALIYUN_SMS_ACCESS_KEY_SECRET',
  'ALIYUN_SMS_SIGN_NAME',
  'ALIYUN_SMS_TEMPLATE_CODE',
]) {
  if (!backendEnv.includes(`${key}=`)) {
    console.error(`backend/.env 缺少 ${key}`)
    process.exit(1)
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.50') {
  console.error('frontend version 不是 2.5.50')
  process.exit(1)
}

const authTs = fs.readFileSync(path.join(root, 'backend/src/routes/auth.ts'), 'utf8')
if (!authTs.includes('/sms/send') || !authTs.includes('sendAliyunSmsCode')) {
  console.error('auth.ts 未包含短信注册逻辑')
  process.exit(1)
}

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['upload', 'backend/.env', '/opt/hongguoduanju/backend/.env'], '上传 backend/.env')
await run(
  [
    'exec',
    [
      'set -e',
      'systemctl restart hongguoduanju',
      'sleep 3',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '重启加载 .env',
)
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      'grep -q ALIYUN_SMS_ACCESS_KEY_ID /opt/hongguoduanju/backend/.env && echo SMS_ENV_OK',
      'grep -q SMS_512591238 /opt/hongguoduanju/backend/.env && echo SMS_TPL_OK',
      "grep -q '郑州云网' /opt/hongguoduanju/backend/.env && echo SMS_SIGN_OK",
      'grep -q sms/send /opt/hongguoduanju/backend/src/routes/auth.ts && echo AUTH_OK',
      'grep -q sms_codes /opt/hongguoduanju/backend/src/db/index.ts && echo DB_OK',
      'grep -q createHmac /opt/hongguoduanju/backend/src/services/aliyun-sms.ts && echo SMS_IMPL_OK',
      'systemctl is-active hongguoduanju',
      'CODE=$(curl -sS -o /tmp/sms_probe.json -w "%{http_code}" -X POST http://127.0.0.1:5679/api/v1/auth/sms/send -H "Content-Type: application/json" -d \'{"phone":"10000000000","purpose":"register"}\')',
      'echo HTTP_$CODE',
      'cat /tmp/sms_probe.json',
      'echo',
      'grep -q "有效的手机号" /tmp/sms_probe.json',
    ].join('\n'),
  ],
  '校验',
)

console.log('\n==> 短信注册已部署（2.5.50）')
