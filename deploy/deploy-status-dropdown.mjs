/**
 * 同步前端到线上：状态筛选下拉 + 生成视频(新) 导航。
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

const dropdown = fs.readFileSync(path.join(root, 'frontend/app/components/StudioStatusDropdown.vue'), 'utf8')
if (!dropdown.includes('studio-status-dropdown') || !dropdown.includes("label: '全部'")) {
  console.error('StudioStatusDropdown.vue 不完整，中止发布')
  process.exit(1)
}

for (const rel of [
  'frontend/app/pages/videos/jimeng-new.vue',
  'frontend/app/pages/videos/xyq.vue',
  'frontend/app/pages/videos/funshion-new.vue',
  'frontend/app/pages/videos/xingyuemeng.vue',
  'frontend/app/pages/videos/spark-hub-new.vue',
  'frontend/app/pages/videos/studio.vue',
]) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!src.includes('<StudioStatusDropdown') || src.includes('class="studio-tabs"')) {
    console.error(`${rel} 未改为标题行状态下拉，中止发布`)
    process.exit(1)
  }
}

const videoNav = fs.readFileSync(path.join(root, 'frontend/app/constants/video-channels.js'), 'utf8')
if (!videoNav.includes("'/videos/studio'") || !videoNav.includes("label: '生成视频(新)'")) {
  console.error('video-channels.js 未包含生成视频(新)，中止发布')
  process.exit(1)
}

const changelog = fs.readFileSync(path.join(root, 'frontend/app/constants/changelog.ts'), 'utf8')
if (!changelog.includes("version: '2.5.1'")) {
  console.error('changelog.ts 未包含 2.5.1，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.1') {
  console.error('frontend/package.json version 不是 2.5.1，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「状态下拉 + 生成视频(新)」')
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
      'grep -R -l "生成视频(新)" $APP/frontend/dist | head -n 8',
      'grep -R -l "studio-status-dropdown" $APP/frontend/dist | head -n 8',
      'grep -R -l "2.5.1" $APP/frontend/dist | head -n 8',
      'systemctl is-active hongguoduanju',
      'sleep 12',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：仅前端上线。打开 http://8.160.163.57:5679')
