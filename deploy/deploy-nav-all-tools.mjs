/**
 * 同步前端到线上：导航通道收口 + IP 库阅读字色。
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

const requiredLocal = [
  'frontend/app/layouts/default.vue',
  'frontend/app/constants/toolbox-items.js',
  'frontend/app/constants/video-channels.js',
  'frontend/app/pages/ip-library/[id].vue',
  'frontend/app/utils/color-theme.ts',
  'frontend/app/composables/useColorTheme.ts',
]
for (const rel of requiredLocal) {
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) {
    console.error('本地缺少文件，中止发布:', rel)
    process.exit(1)
  }
}

const layout = fs.readFileSync(path.join(root, 'frontend/app/layouts/default.vue'), 'utf8')
if (!layout.includes('全部工具')) {
  console.error('default.vue 未包含「全部工具」，中止发布')
  process.exit(1)
}
if (!layout.includes('nav-projects')) {
  console.error('default.vue 未包含 nav-projects（项目取消蓝底），中止发布')
  process.exit(1)
}
if (!layout.includes('user-dropdown')) {
  console.error('default.vue 未包含名字下拉，中止发布')
  process.exit(1)
}

const toolbox = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!toolbox.includes('在线审片')) {
  console.error('toolbox-items.js 未包含「在线审片」，中止发布')
  process.exit(1)
}

const themeUtil = fs.readFileSync(path.join(root, 'frontend/app/utils/color-theme.ts'), 'utf8')
if (!themeUtil.includes('yingguang-color-theme:v2') || !themeUtil.includes("t='dark'")) {
  console.error('color-theme.ts 未强制默认深色，中止发布')
  process.exit(1)
}

const videoNav = fs.readFileSync(path.join(root, 'frontend/app/constants/video-channels.js'), 'utf8')
if (!videoNav.includes("label: '通道4新'") || !videoNav.includes("label: '通道8新'") || !videoNav.includes("label: '通道10新'")) {
  console.error('video-channels.js 未包含通道4新/通道8新/通道10新，中止发布')
  process.exit(1)
}
if (!videoNav.includes("VIDEO_NAV_LIMITED_PATHS = new Set(['/videos/jimeng-new', '/videos/funshion-new', '/videos/spark-hub-new'])")) {
  console.error('video-channels.js 导航白名单不是 4新/8新/10新，中止发布')
  process.exit(1)
}

const reader = fs.readFileSync(path.join(root, 'frontend/app/pages/ip-library/[id].vue'), 'utf8')
if (!reader.includes('color-scheme: light') || !reader.includes('#1f1a14') || !reader.includes('#2a241c')) {
  console.error('ip-library 阅读页未锁定浅色纸张字色，中止发布')
  process.exit(1)
}

for (const rel of [
  'frontend/app/pages/videos/jimeng-new.vue',
  'frontend/app/pages/videos/funshion-new.vue',
  'frontend/app/pages/videos/spark-hub-new.vue',
]) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!src.includes('studio-status-dropdown') || !src.includes('statusMenuTabs')) {
    console.error(`${rel} 未改为状态筛选下拉，中止发布`)
    process.exit(1)
  }
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「三通道状态筛选下拉」')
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
      'grep -R -l "全部工具" $APP/frontend/dist | head -n 8',
      'grep -R -l "在线审片" $APP/frontend/dist | head -n 8',
      'grep -R -l "yingguang-color-theme:v2" $APP/frontend/dist | head -n 8',
      'grep -R -l "通道4新" $APP/frontend/dist | head -n 4',
      'grep -R -l "通道8新" $APP/frontend/dist | head -n 4',
      'grep -R -l "通道10新" $APP/frontend/dist | head -n 4',
      'grep -R -l "studio-status-dropdown" $APP/frontend/dist | head -n 8',
      'systemctl is-active hongguoduanju',
      'sleep 12',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：仅前端上线。打开 http://8.160.163.57:5679')
