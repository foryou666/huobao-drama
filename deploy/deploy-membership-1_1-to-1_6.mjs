/**
 * 会员月赠加成 1.1～1.6 递进 · 2.5.189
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
  ['backend/src/constants/channel10-membership.ts', 'basic: 1.1'],
  ['backend/src/constants/channel10-membership.ts', 'standard: 1.2'],
  ['backend/src/constants/channel10-membership.ts', 'advanced_12320: 1.3'],
  ['backend/src/constants/channel10-membership.ts', 'super: 1.6'],
  ['frontend/package.json', '"2.5.189"'],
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
      'grep -q "basic: 1.1" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      'grep -q "super: 1.6" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      'grep -q \'appVersion:"2.5.189"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      'echo MEMBERSHIP_1_1_TO_1_6_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 会员月赠 1.1～1.6 已发布 · 2.5.189')
