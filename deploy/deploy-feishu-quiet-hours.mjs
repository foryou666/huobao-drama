/**
 * 飞书 Webhook 夜间静默 22:00～08:00 · 2.5.192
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
  ['backend/src/services/admin-notify-settings.ts', 'isAdminNotifyFeishuQuietHours'],
  ['backend/src/services/admin-notifications.ts', 'quiet_hours'],
  ['backend/src/constants/admin-notify.ts', 'feishu_quiet_hours_enabled: true'],
  ['frontend/app/components/AdminNotifyPanel.vue', '飞书夜间静默'],
  ['frontend/package.json', '"2.5.192"'],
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
      'grep -q isAdminNotifyFeishuQuietHours /opt/hongguoduanju/backend/src/services/admin-notify-settings.ts',
      'grep -q quiet_hours /opt/hongguoduanju/backend/src/services/admin-notifications.ts',
      'grep -q \'appVersion:"2.5.192"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      'echo FEISHU_QUIET_HOURS_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 飞书夜间静默已发布 · 2.5.192')
