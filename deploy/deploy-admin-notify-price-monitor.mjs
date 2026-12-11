/**
 * 通知通道 + 上游价格监控 · frontend 2.5.134。ALLOW_UPLOAD_DB=0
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
  ['backend/src/routes/admin-notify.ts', 'price-monitor'],
  ['backend/src/services/linglu-price-monitor.ts', 'LINGLU_PUBLIC_PRICING_URL'],
  ['backend/src/services/feishu-webhook.ts', 'open.feishu.cn'],
  ['frontend/app/components/AdminNotifyPanel.vue', '飞书 Webhook'],
  ['frontend/app/components/AdminSystemNotifyPopup.vue', 'admin-sys-notify-stack'],
  ['frontend/package.json', '"2.5.134"'],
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
      'grep -q "startLingluPriceMonitorWorker" /opt/hongguoduanju/backend/src/index.ts',
      'grep -q "admin/notify" /opt/hongguoduanju/backend/src/index.ts',
      'grep -q \'appVersion:"2.5.134"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo ADMIN_NOTIFY_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通知通道 + 价格监控已发布 · 2.5.134')
