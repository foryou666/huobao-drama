/**
 * 部署：用户自定义视频通道权限 + 后台充值记录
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

const svc = fs.readFileSync(
  path.join(root, 'backend/src/services/user-enabled-video-channels.ts'),
  'utf8',
)
if (!svc.includes('USER_ENABLED_VIDEO_CHANNELS_META_KEY')) {
  console.error('user-enabled-video-channels 未就绪')
  process.exit(1)
}
const payments = fs.readFileSync(path.join(root, 'backend/src/routes/payments.ts'), 'utf8')
if (!payments.includes('/admin/orders')) {
  console.error('payments admin/orders 未就绪')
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
await run(['sync-frontend'], '构建并同步 frontend + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'test -f /opt/hongguoduanju/backend/src/services/user-enabled-video-channels.ts && echo CHANNEL_ACCESS_OK',
      'grep -q "/admin/orders" /opt/hongguoduanju/backend/src/routes/payments.ts && echo RECHARGE_ORDERS_OK',
      'grep -q enabled_video_channels /opt/hongguoduanju/backend/src/routes/auth.ts && echo AUTH_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道权限自定义 + 充值记录已发布')
