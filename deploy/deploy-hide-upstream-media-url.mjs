/**
 * 用户侧不暴露上游媒体链（linglulink 等）。frontend 2.5.104。ALLOW_UPLOAD_DB=0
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

const util = fs.readFileSync(path.join(root, 'backend/src/utils/user-facing-media-url.ts'), 'utf8')
if (!util.includes('sanitizeUserFacingMediaUrl') || !util.includes('isTrustedUserFacingMediaUrl')) {
  console.error('user-facing-media-url 未就绪，中止')
  process.exit(1)
}

const mediaUrl = fs.readFileSync(path.join(root, 'frontend/app/utils/media-url.js'), 'utf8')
if (!mediaUrl.includes('pickPlayableMediaSource') || !mediaUrl.includes('isTrustedRemoteMediaUrl')) {
  console.error('frontend media-url 未就绪，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.104') {
  console.error('frontend version 不是 2.5.104')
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
      'grep -q sanitizeUserFacingMediaUrl /opt/hongguoduanju/backend/src/utils/user-facing-media-url.ts && echo SANITIZE_OK',
      'grep -l maihuamei /opt/hongguoduanju/frontend/dist/_nuxt/*.js | head -1 | grep -q . && echo FE_OK',
      'grep -q 2.5.104 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 隐藏上游媒体链 2.5.104 已发布')
