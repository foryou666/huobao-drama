/**
 * 积分超市：售价不变，积分按 7.5～8 折 · 2.5.191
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

const recharge = fs.readFileSync(path.join(root, 'backend/src/constants/recharge.ts'), 'utf8')
for (const needle of ['yuan: 3000', 'yuan: 8000', 'yuan: 15000', 'yuan: 50000', 'zhe: 0.8', 'zhe: 0.75']) {
  if (!recharge.includes(needle)) {
    console.error(`缺少 ${needle}`)
    process.exit(1)
  }
}
if (recharge.includes('yuan: 12816') || recharge.includes('jimengPoints:')) {
  console.error('仍含旧抬价/×10 口径')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.191"')) {
  console.error('缺少 frontend 2.5.191')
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
      'grep -q "yuan: 3000" /opt/hongguoduanju/backend/src/constants/recharge.ts',
      'grep -q "zhe: 0.8" /opt/hongguoduanju/backend/src/constants/recharge.ts',
      '! grep -q "yuan: 12816" /opt/hongguoduanju/backend/src/constants/recharge.ts',
      'grep -q \'appVersion:"2.5.191"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      'echo D11_CREDITS_NOT_PRICE_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 积分超市售价不变、积分 7.5～8 折已发布 · 2.5.191')
