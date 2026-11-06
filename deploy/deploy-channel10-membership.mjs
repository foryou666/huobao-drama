/**
 * 开通会员页文案收敛（无即梦/通道10/Seedance/720P）。frontend 2.5.76。ALLOW_UPLOAD_DB=0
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

const mem = fs.readFileSync(path.join(root, 'backend/src/constants/channel10-membership.ts'), 'utf8')
for (const needle of ['ch10_m_basic_y', 'ch10_m_super_y', 'yuan: 19656', 'CHANNEL10_MEMBERSHIP_PAGE_COPY']) {
  if (!mem.includes(needle)) {
    console.error(`缺少 ${needle}，中止`)
    process.exit(1)
  }
}

const recharge = fs.readFileSync(path.join(root, 'frontend/app/pages/recharge.vue'), 'utf8')
for (const needle of ['is-membership', 'member-card-grid', 'repeat(4', 'overflow-y: auto']) {
  if (!recharge.includes(needle)) {
    console.error(`recharge.vue 缺少 ${needle}，中止`)
    process.exit(1)
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.76') {
  console.error('frontend version 不是 2.5.76')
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
      'grep -q "ch10_m_super_y" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts && echo MEM_OK',
      'grep -q "channel10-membership" /opt/hongguoduanju/backend/src/routes/payments.ts && echo PAY_OK',
      'grep -q \'appVersion:"2.5.76"\' /opt/hongguoduanju/frontend/dist/index.html && echo FE_OK',
      'grep -vq "对标即梦" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts && echo COPY_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 开通会员文案收敛 2.5.76 已发布')
