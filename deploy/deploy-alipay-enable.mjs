/**
 * 开放支付宝：上传证书 + 同步 backend/frontend 2.5.77。ALLOW_UPLOAD_DB=0
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const text = fs.readFileSync(path.join(deployDir, '.env')).toString('latin1')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const recharge = fs.readFileSync(path.join(root, 'backend/src/constants/recharge.ts'), 'utf8')
if (!recharge.includes('RECHARGE_ALIPAY_VISIBLE = true')) {
  console.error('RECHARGE_ALIPAY_VISIBLE 未打开，中止')
  process.exit(1)
}

const priv = fs.readFileSync(path.join(root, 'backend/certs/alipay_app_private.pem'), 'utf8')
const pub = fs.readFileSync(path.join(root, 'backend/certs/alipay_public.pem'), 'utf8')
if (!priv.includes('BEGIN PRIVATE KEY') || !pub.includes('BEGIN PUBLIC KEY')) {
  console.error('本地支付宝证书不完整，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.77') {
  console.error('frontend version 不是 2.5.77')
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

await run(
  ['upload', path.join(root, 'backend/certs/alipay_app_private.pem'), '/opt/hongguoduanju/backend/certs/alipay_app_private.pem'],
  '上传应用私钥',
)
await run(
  ['upload', path.join(root, 'backend/certs/alipay_public.pem'), '/opt/hongguoduanju/backend/certs/alipay_public.pem'],
  '上传支付宝公钥',
)
await run(
  [
    'exec',
    [
      'set -e',
      'chmod 600 /opt/hongguoduanju/backend/certs/alipay_app_private.pem',
      'chmod 644 /opt/hongguoduanju/backend/certs/alipay_public.pem',
      'grep -q "BEGIN PRIVATE KEY" /opt/hongguoduanju/backend/certs/alipay_app_private.pem',
      'grep -q "BEGIN PUBLIC KEY" /opt/hongguoduanju/backend/certs/alipay_public.pem',
      'openssl pkey -in /opt/hongguoduanju/backend/certs/alipay_app_private.pem -noout && echo PRIV_OK',
      'openssl pkey -pubin -in /opt/hongguoduanju/backend/certs/alipay_public.pem -noout && echo PUB_OK',
      'grep -E "^ALIPAY_ENABLED=1|^ALIPAY_APP_ID=|^ALIPAY_NOTIFY_URL=" /opt/hongguoduanju/backend/.env',
    ].join('\n'),
  ],
  '校验线上证书可读',
)

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "RECHARGE_ALIPAY_VISIBLE = true" /opt/hongguoduanju/backend/src/constants/recharge.ts && echo ALIPAY_VISIBLE',
      'grep -q \'appVersion:"2.5.77"\' /opt/hongguoduanju/frontend/dist/index.html && echo FE_OK',
      'systemctl is-active hongguoduanju',
      'curl -sS -o /tmp/alipay_notify_probe2.txt -w "notify_http=%{http_code}\\n" -X POST https://ai.weikuaiche.cn/api/v1/payments/alipay/notify -H "Content-Type: application/x-www-form-urlencoded" -d "out_trade_no=probe&sign=x"',
      'head -c 40 /tmp/alipay_notify_probe2.txt; echo',
    ].join('\n'),
  ],
  '上线校验',
)

console.log('\n==> 支付宝电脑网站支付 2.5.77 已发布')
