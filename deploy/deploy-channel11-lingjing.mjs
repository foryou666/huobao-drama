/**
 * 通道11 仅 lingjing 团队可见。frontend 2.5.20。
 * ALLOW_UPLOAD_DB=0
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

const access = fs.readFileSync(path.join(root, 'backend/src/utils/blobdraw-access.ts'), 'utf8')
if (!access.includes('userCanUseBlobdrawChannel') || !access.includes('lingjing|灵境')) {
  console.error('blobdraw-access 未就绪，中止发布')
  process.exit(1)
}

const videos = fs.readFileSync(path.join(root, 'backend/src/routes/videos.ts'), 'utf8')
if (!videos.includes('通道11 仅对 lingjing 团队开放')) {
  console.error('videos.ts 未加 lingjing 拦截，中止发布')
  process.exit(1)
}

const channels = fs.readFileSync(path.join(root, 'frontend/app/constants/video-channels.js'), 'utf8')
if (!channels.includes('includeBlobdraw') || !channels.includes('canUseBlobdrawChannel')) {
  console.error('video-channels 未按团队过滤通道11，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.20') {
  console.error('frontend/package.json version 不是 2.5.20，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「通道11 仅 lingjing 可见」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'grep -q "userCanUseBlobdrawChannel" "$APP/backend/src/utils/blobdraw-access.ts" && echo ACCESS_OK',
      'grep -q "通道11 仅对 lingjing 团队开放" "$APP/backend/src/routes/videos.ts" && echo GATE_OK',
      'grep -q "includeBlobdraw" "$APP/frontend/app/constants/video-channels.js" && echo NAV_OK',
      'test -f "$APP/frontend/dist/index.html" && echo FRONTEND_OK',
      'grep -q "2.5.20" "$APP/frontend/dist/index.html" || grep -q "2.5.20" "$APP/frontend/package.json"',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验通道11 lingjing 可见性',
)

console.log('\n==> 通道11 仅 lingjing 可见 2.5.20 已发布')
