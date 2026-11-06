/**
 * 新用户空页展示平台最新：videos/images/assets showcase。frontend 2.5.68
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

const showcase = fs.readFileSync(path.join(root, 'backend/src/services/platform-showcase.ts'), 'utf8')
if (!showcase.includes('listVideoShowcase') || !showcase.includes('listImageShowcase') || !showcase.includes('listAssetShowcase')) {
  console.error('platform-showcase 未就绪，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.68') {
  console.error('frontend version 不是 2.5.68')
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
      'test -f /opt/hongguoduanju/backend/src/services/platform-showcase.ts && echo SHOWCASE_OK',
      'grep -q listVideoShowcase /opt/hongguoduanju/backend/src/services/platform-showcase.ts',
      'grep -q /videos/showcase /opt/hongguoduanju/backend/src/routes/videos.ts',
      'grep -q /images/showcase /opt/hongguoduanju/backend/src/routes/images.ts',
      'grep -q /assets/showcase /opt/hongguoduanju/backend/src/routes/assets.ts',
      'grep -q 2.5.68 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.68 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 平台最新 showcase 2.5.68 已发布')
