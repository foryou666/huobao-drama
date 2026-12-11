/**
 * 双11套餐卡对齐即梦（限时折/立省/会员专享）+ 高级及以上才能买。
 * frontend 2.5.113。ALLOW_UPLOAD_DB=0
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
  ['backend/src/constants/recharge.ts', '创作加油包'],
  ['backend/src/constants/recharge.ts', 'memberMinTier: \'advanced\''],
  ['backend/src/constants/recharge.ts', 'memberExclusiveLabel'],
  ['backend/src/services/recharge-access.ts', 'userCanPurchaseDouble11'],
  ['backend/src/routes/payments.ts', 'can_purchase: canBuyD11'],
  ['frontend/app/pages/recharge.vue', '立省'],
  ['frontend/app/pages/recharge.vue', 'd11-chip save'],
  ['frontend/app/pages/recharge.vue', '高级以上会员专享'],
  ['frontend/package.json', '2.5.113'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(needle)) {
    console.error(`校验失败: ${rel} 缺少 ${needle}`)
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
      'grep -q 创作加油包 /opt/hongguoduanju/backend/src/constants/recharge.ts && echo PACK_OK',
      'grep -q userCanPurchaseDouble11 /opt/hongguoduanju/backend/src/services/recharge-access.ts && echo GATE_OK',
      'grep -q 2.5.113 /opt/hongguoduanju/frontend/dist/index.html',
      'grep -rl "立省" /opt/hongguoduanju/frontend/dist/_nuxt | head -1 | grep -q .',
      'grep -rl "高级以上会员专享" /opt/hongguoduanju/frontend/dist/_nuxt | head -1 | grep -q .',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '远端校验',
)
console.log('\nDONE')
