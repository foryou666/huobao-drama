/**
 * 充值档位 200/1000/2000/5000。frontend 2.5.66。ALLOW_UPLOAD_DB=0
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
for (const yuan of [200, 1000, 2000, 5000]) {
  if (!recharge.includes(`yuan: ${yuan}`)) {
    console.error(`缺少档位 ${yuan}，中止`)
    process.exit(1)
  }
}
if (recharge.includes("id: 'p500'") || !recharge.includes('RECHARGE_MIN_YUAN = 200')) {
  console.error('档位或最低金额不正确，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.66') {
  console.error('frontend version 不是 2.5.66')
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
      'grep -q "yuan: 200" /opt/hongguoduanju/backend/src/constants/recharge.ts && echo PKG_OK',
      'grep -q "RECHARGE_MIN_YUAN = 200" /opt/hongguoduanju/backend/src/constants/recharge.ts && echo MIN_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 充值档位 200/1000/2000/5000  2.5.66 已发布')
