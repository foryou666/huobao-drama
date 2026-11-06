/**
 * 部署用户通道折扣「整表替换」保存修复 + 确认 qiao1 无折扣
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
if (!discountSvc.includes('opts?.replace') || !discountSvc.includes('replace?: boolean')) {
  console.error('user-channel-discounts 未含 replace 逻辑，中止')
  process.exit(1)
}

const api = fs.readFileSync(path.join(root, 'frontend/app/composables/useApi.ts'), 'utf8')
if (!api.includes('replace: true')) {
  console.error('frontend setChannelDiscounts 未传 replace:true，中止')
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

const probeCmd = 'cd /opt/hongguoduanju/backend && node /tmp/_probe-qiao1-discount.cjs'

await run(['upload', 'deploy/_probe-qiao1-discount.cjs', '/tmp/_probe-qiao1-discount.cjs'], '上传探测脚本')
await run(['exec', probeCmd], '探测 qiao1 折扣')
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "opts?.replace" /opt/hongguoduanju/backend/src/services/user-channel-discounts.ts && echo REPLACE_OK',
      'systemctl is-active hongguoduanju',
      probeCmd,
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 折扣整表替换修复已发布；请确认上方 qiao1 discount 为 null')
