/**
 * 双11专区：去掉「对齐即梦」文案；明示 90 天有效期 + 每档限购 1 次；已购灰色「已购买过」。
 * frontend 2.5.110。ALLOW_UPLOAD_DB=0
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

const checks = [
  ['backend/src/constants/recharge.ts', 'creditValidDays: 90'],
  ['backend/src/constants/recharge.ts', '每档限购 1 次'],
  ['backend/src/services/recharge-access.ts', 'listPurchasedDouble11PackageIds'],
  ['backend/src/services/recharge-access.ts', '您已购买过'],
  ['backend/src/routes/payments.ts', 'purchased_package_ids'],
  ['backend/src/routes/payments.ts', 'once_per_package: true'],
  ['frontend/app/pages/recharge.vue', '已购买过'],
  ['frontend/app/pages/recharge.vue', 'double11CreditDays'],
  ['frontend/app/pages/recharge.vue', '每个套餐每位用户限购'],
  ['frontend/package.json', '2.5.110'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(needle)) {
    console.error(`校验失败: ${rel} 缺少 ${needle}`)
    process.exit(1)
  }
}
const fe = fs.readFileSync(path.join(root, 'frontend/app/pages/recharge.vue'), 'utf8')
if (fe.includes('对齐即梦双11') || fe.includes('指定模型包不含')) {
  console.error('recharge.vue 仍含禁用文案')
  process.exit(1)
}
const be = fs.readFileSync(path.join(root, 'backend/src/constants/recharge.ts'), 'utf8')
if (be.includes('对齐即梦双11') || be.includes('指定模型包不含')) {
  console.error('recharge.ts 仍含禁用文案')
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
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q listPurchasedDouble11PackageIds /opt/hongguoduanju/backend/src/services/recharge-access.ts && echo PURCHASED_OK',
      'grep -q "creditValidDays: 90" /opt/hongguoduanju/backend/src/constants/recharge.ts && echo DAYS90_OK',
      'grep -q once_per_package /opt/hongguoduanju/backend/src/routes/payments.ts && echo ONCE_OK',
      'grep -q 2.5.110 /opt/hongguoduanju/frontend/dist/index.html',
      'grep -rl 已购买过 /opt/hongguoduanju/frontend/dist/_nuxt | head -1 | grep -q .',
      'grep -rl "积分有效期 90 天" /opt/hongguoduanju/frontend/dist/_nuxt | head -1 | grep -q .',
      '! grep -rl "对齐即梦双11" /opt/hongguoduanju/frontend/dist/_nuxt | head -1 | grep -q .',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '远端校验',
)
console.log('\nDONE')
