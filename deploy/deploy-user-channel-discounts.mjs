/**
 * 指定用户通道折扣（通道1–12）+ 前台划线价。frontend 2.5.35。ALLOW_UPLOAD_DB=0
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

const discountSvc = fs.readFileSync(
  path.join(root, 'backend/src/services/user-channel-discounts.ts'),
  'utf8',
)
if (!discountSvc.includes('USER_CHANNEL_DISCOUNTS_META_KEY') || !discountSvc.includes('applyUserChannelDiscount')) {
  console.error('user-channel-discounts 未就绪，中止')
  process.exit(1)
}

const usersRoute = fs.readFileSync(path.join(root, 'backend/src/routes/users.ts'), 'utf8')
if (!usersRoute.includes('channel-discounts') || !usersRoute.includes('setUserChannelDiscounts')) {
  console.error('users 路由未接入通道折扣，中止')
  process.exit(1)
}

const videosRoute = fs.readFileSync(path.join(root, 'backend/src/routes/videos.ts'), 'utf8')
if (
  !videosRoute.includes('applyUserChannelDiscount')
  || !videosRoute.includes('applyUserDiscountToVideoOptionsPayload')
  || !videosRoute.includes('resolveDiscountChannelFromVideoFlags')
) {
  console.error('videos 扣费/options 未接入用户折扣，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.35') {
  console.error('frontend version 不是 2.5.35')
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
      'test -f /opt/hongguoduanju/backend/src/services/user-channel-discounts.ts && echo DISCOUNT_SVC_OK',
      'grep -q channel-discounts /opt/hongguoduanju/backend/src/routes/users.ts && echo USERS_OK',
      'grep -q applyUserChannelDiscount /opt/hongguoduanju/backend/src/routes/videos.ts && echo VIDEOS_OK',
      'grep -q "\'12\'" /opt/hongguoduanju/backend/src/services/user-channel-discounts.ts && grep -q resolveDiscountChannelFromVideoFlags /opt/hongguoduanju/backend/src/routes/videos.ts && echo ALL_CHANNELS_OK',
      'grep -q 2.5.35 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.35 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 用户通道折扣（全通道）2.5.35 已发布')
