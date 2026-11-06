/**
 * 用户侧不展示上游失败原文。frontend 2.5.21。ALLOW_UPLOAD_DB=0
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

const sanit = fs.readFileSync(path.join(root, 'backend/src/utils/provider-error-sanitize.ts'), 'utf8')
if (!sanit.includes('USER_UPSTREAM_FAILURE_MESSAGE') || !sanit.includes('isPlatformUserVisibleError')) {
  console.error('sanitize 未就绪，中止')
  process.exit(1)
}

const fail = fs.readFileSync(path.join(root, 'backend/src/utils/generation-failure.ts'), 'utf8')
if (!fail.includes('const stored = String(errorMsg') || !fail.includes('errorMsg: stored')) {
  console.error('failVideoGeneration 未改为写入原文，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.21') {
  console.error('frontend version 不是 2.5.21')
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
      'grep -q USER_UPSTREAM_FAILURE_MESSAGE /opt/hongguoduanju/backend/src/utils/provider-error-sanitize.ts && echo SANITIZE_OK',
      'grep -q "const stored" /opt/hongguoduanju/backend/src/utils/generation-failure.ts && echo STORE_RAW_OK',
      'grep -q 2.5.21 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.21 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 用户侧隐藏上游错误原文 2.5.21 已发布')
