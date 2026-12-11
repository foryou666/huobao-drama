/**
 * 每日汇总：北京时间当天 · 2.5.143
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
  ['backend/src/services/ops-notify.ts', 'cstYmd'],
  ['backend/src/services/ops-notify.ts', 'untilNow: true'],
  ['frontend/app/components/AdminNotifyPanel.vue', '北京时间；推送当天'],
  ['frontend/package.json', '"2.5.143"'],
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
      'grep -q cstYmd /opt/hongguoduanju/backend/src/services/ops-notify.ts',
      'grep -q untilNow /opt/hongguoduanju/backend/src/services/ops-notify.ts',
      'grep -q \'appVersion:"2.5.143"\' /opt/hongguoduanju/frontend/dist/index.html',
      'cd /opt/hongguoduanju/backend && npx tsx scripts/_force-daily-digest.mjs',
      'systemctl is-active hongguoduanju',
      'echo DIGEST_CST_TODAY_OK',
    ].join('\n'),
  ],
  '校验并强制推送今日汇总',
)
console.log('\n==> 每日汇总已改为北京时间当天 · 2.5.143')
