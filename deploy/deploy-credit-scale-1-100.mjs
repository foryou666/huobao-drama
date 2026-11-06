/**
 * 积分比例恢复 1:100（余额/定价/流水 ×10）。frontend 2.5.38。ALLOW_UPLOAD_DB=0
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

const creditActions = fs.readFileSync(path.join(root, 'backend/src/constants/credit-actions.ts'), 'utf8')
if (!creditActions.includes('CREDITS_PER_YUAN = 100')) {
  console.error('CREDITS_PER_YUAN 不是 100，中止')
  process.exit(1)
}

const creditsSvc = fs.readFileSync(path.join(root, 'backend/src/services/credits.ts'), 'utf8')
if (!creditsSvc.includes('applyCreditScaleRestore1Yuan100CreditsMigration')) {
  console.error('缺少 restore 1:100 迁移，中止')
  process.exit(1)
}

const indexTs = fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8')
if (!indexTs.includes('applyCreditScaleRestore1Yuan100CreditsMigration()')) {
  console.error('index.ts 未调用 restore 迁移，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.38') {
  console.error('frontend version 不是 2.5.38')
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

await run(['sync-backend-src'], '同步 backend/src + 重启（触发 ×10 迁移）')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

console.log('\n==> 校验')
await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [path.join(deployDir, '_verify-credit-restore.mjs')], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  })
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`校验 exit ${code}`))))
})
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "CREDITS_PER_YUAN = 100" /opt/hongguoduanju/backend/src/constants/credit-actions.ts && echo CREDITS_PER_YUAN_OK',
      'grep -q applyCreditScaleRestore1Yuan100CreditsMigration /opt/hongguoduanju/backend/src/index.ts && echo RESTORE_HOOK_OK',
      'grep -q 2.5.38 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.38 /opt/hongguoduanju/frontend/dist/index.html',
    ].join('\n'),
  ],
  '代码标记校验',
)
console.log('\n==> 积分比例已恢复 1:100（2.5.38）')
