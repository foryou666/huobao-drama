/**
 * 同步前端到线上：视频生成下拉显示通道5 / 通道9，版本记录 2.5.0。
 * 只传 frontend/dist，绝不上传/覆盖生产库。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const env = {
  ...loadEnvFile(path.join(deployDir, '.env')),
  ...process.env,
}
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD（请在 deploy/.env 配置）')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
      shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const videoNav = fs.readFileSync(path.join(root, 'frontend/app/constants/video-channels.js'), 'utf8')
if (
  !videoNav.includes("to: '/videos/xyq', label: '通道5'") ||
  !videoNav.includes("to: '/videos/xingyuemeng', label: '通道9'")
) {
  console.error('video-channels.js 限量导航未包含通道5/通道9，中止发布')
  process.exit(1)
}
if (
  !videoNav.includes("'/videos/xyq'") ||
  !videoNav.includes("'/videos/xingyuemeng'")
) {
  console.error('video-channels.js 白名单未包含 xyq / xingyuemeng，中止发布')
  process.exit(1)
}

const changelog = fs.readFileSync(path.join(root, 'frontend/app/constants/changelog.ts'), 'utf8')
if (!changelog.includes("version: '2.5.0'") || !changelog.includes('通道9')) {
  console.error('changelog.ts 未包含 2.5.0 / 通道9，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.0') {
  console.error('frontend/package.json version 不是 2.5.0，中止发布')
  process.exit(1)
}

const xyq = fs.readFileSync(path.join(root, 'frontend/app/pages/videos/xyq.vue'), 'utf8')
if (!xyq.includes('studio-title">通道5')) {
  console.error('xyq.vue 标题不是通道5，中止发布')
  process.exit(1)
}

const ch9 = fs.readFileSync(path.join(root, 'frontend/app/pages/videos/xingyuemeng.vue'), 'utf8')
if (!ch9.includes('studio-title">通道9')) {
  console.error('xingyuemeng.vue 标题不是通道9，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「通道5 / 通道9 导航 + 2.5.0」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- 数据库: 不会上传 / 不会覆盖')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'test -f $APP/frontend/dist/index.html',
      'grep -R -l "通道5" $APP/frontend/dist | head -n 8',
      'grep -R -l "通道9" $APP/frontend/dist | head -n 8',
      'grep -R -l "/videos/xyq" $APP/frontend/dist | head -n 8',
      'grep -R -l "/videos/xingyuemeng" $APP/frontend/dist | head -n 8',
      'grep -R -l "2.5.0" $APP/frontend/dist | head -n 8',
      'systemctl is-active hongguoduanju',
      'sleep 12',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：仅前端上线。打开 http://8.160.163.57:5679')
