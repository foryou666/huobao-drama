/**
 * 实战营讲师「全部生成视频」无预览修复：优先 local static，不下发上游临时链。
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

const comic = fs.readFileSync(path.join(root, 'backend/src/services/comic-course.ts'), 'utf8')
if (!comic.includes('sanitizeUserFacingLocalPath') || !comic.includes('/api/media/download-video/')) {
  console.error('comic-course videoPlayPath 未就绪，中止')
  process.exit(1)
}
const auth = fs.readFileSync(path.join(root, 'backend/src/middleware/auth.ts'), 'utf8')
if (!auth.includes('access_token') || !auth.includes('/media/download-video/')) {
  console.error('auth query token 未就绪，中止')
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
      'grep -q sanitizeUserFacingLocalPath /opt/hongguoduanju/backend/src/services/comic-course.ts && echo BE_OK',
      'test -f /opt/hongguoduanju/frontend/dist/index.html && echo FE_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 实战营讲师视频预览修复已发布')
