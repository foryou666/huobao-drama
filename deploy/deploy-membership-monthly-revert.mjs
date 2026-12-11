/**
 * 会员月赠改回即梦同档数字（撤回 ×10）· 2.5.187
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
  ['backend/src/constants/channel10-membership.ts', 'toSiteMembershipMonthlyCredits'],
  ['backend/src/constants/channel10-membership.ts', '每月12320积分'],
  ['backend/src/constants/channel10-membership.ts', '每月54600积分'],
  ['backend/src/constants/channel10-membership.ts', '不再 ×10'],
  ['frontend/package.json', '"2.5.187"'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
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
      'grep -q "每月12320积分" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      'grep -q "每月54600积分" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      '! grep -q "每月123200积分" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      'grep -q \'appVersion:"2.5.187"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      'echo MEMBERSHIP_MONTHLY_REVERT_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 会员月赠已改回即梦同档数字 · 2.5.187')
