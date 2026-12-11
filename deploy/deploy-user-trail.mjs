/**
 * 后台用户轨迹。frontend 2.5.170。
 * ALLOW_UPLOAD_DB=0，不上传数据库，不打完整静态资源包。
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
process.env.FRONTEND_FULL = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const usersRoute = fs.readFileSync(path.join(root, 'backend/src/routes/users.ts'), 'utf8')
if (!usersRoute.includes("app.get('/:id/trail'")) {
  console.error('校验失败: 缺少用户轨迹接口')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.170"')) {
  console.error('校验失败: version')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8').includes('用户轨迹')) {
  console.error('校验失败: 设置页没有用户轨迹')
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

console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '轻量构建并同步 frontend/dist')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "/:id/trail" /opt/hongguoduanju/backend/src/routes/users.ts',
      'grep -q \'appVersion:"2.5.170"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo USER_TRAIL_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 用户轨迹已上线 · 2.5.170 · 未上传数据库')
