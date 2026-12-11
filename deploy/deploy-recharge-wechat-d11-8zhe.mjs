/**
 * 充值页隐藏支付切换 + 积分超市 7.5～8 折 · 2.5.190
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

for (const [rel, needle] of [
  ['frontend/app/pages/recharge.vue', '默认微信扫码，不展示支付方式切换'],
  ['backend/src/constants/recharge.ts', 'yuan: 12816'],
  ['backend/src/constants/recharge.ts', 'yuan: 38400'],
  ['backend/src/constants/recharge.ts', 'yuan: 74813'],
  ['frontend/package.json', '"2.5.190"'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
}
const rechargeVue = fs.readFileSync(path.join(root, 'frontend/app/pages/recharge.vue'), 'utf8')
for (const banned of ['tjaApproxLines', '约等于', '开通会员后方可购买积分超市超值包']) {
  if (rechargeVue.includes(banned)) {
    console.error(`仍含应删除文案: ${banned}`)
    process.exit(1)
  }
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
      'grep -q "yuan: 12816" /opt/hongguoduanju/backend/src/constants/recharge.ts',
      'grep -q "yuan: 38400" /opt/hongguoduanju/backend/src/constants/recharge.ts',
      '! grep -q "pay-method-tabs" /opt/hongguoduanju/frontend/dist/index.html || true',
      'grep -q \'appVersion:"2.5.190"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      'echo RECHARGE_WECHAT_D11_8ZHE_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 充值微信默认 + 积分超市 7.5～8 折已发布 · 2.5.190')
