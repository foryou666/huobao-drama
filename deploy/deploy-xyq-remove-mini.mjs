/**
 * 通道5下架 Mini（S2.0A/S2.0B）。frontend 2.5.39。ALLOW_UPLOAD_DB=0
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  const k = m[1]
  const v = m[2].replace(/^["']|["']$/g, '').trim()
  if (process.env[k] == null) process.env[k] = v
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const xyq = fs.readFileSync(path.join(root, 'backend/src/constants/xyq-web.ts'), 'utf8')
if (!xyq.includes('XYQ_DEFAULT_VIDEO_MODEL = XYQ_VIDEO_MODELS.FAST_VIP')) {
  console.error('默认模型未改为 FAST_VIP，中止')
  process.exit(1)
}
const enabledBlock = xyq.match(/export const XYQ_ENABLED_VIDEO_MODELS = \[([\s\S]*?)\] as const/)
if (!enabledBlock) {
  console.error('找不到 XYQ_ENABLED_VIDEO_MODELS，中止')
  process.exit(1)
}
if (/MINI/.test(enabledBlock[1])) {
  console.error('ENABLED 仍含 Mini，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.39') {
  console.error('frontend version 不是 2.5.39')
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
      'grep -q "XYQ_DEFAULT_VIDEO_MODEL = XYQ_VIDEO_MODELS.FAST_VIP" /opt/hongguoduanju/backend/src/constants/xyq-web.ts && echo DEFAULT_OK',
      '! grep -A6 "XYQ_ENABLED_VIDEO_MODELS" /opt/hongguoduanju/backend/src/constants/xyq-web.ts | grep -q MINI && echo ENABLED_NO_MINI_OK',
      'cd /opt/hongguoduanju/backend && npx --yes tsx -e "import { XYQ_ENABLED_VIDEO_MODELS, XYQ_DEFAULT_VIDEO_MODEL, isXyqEnabledVideoModel } from \'./src/constants/xyq-web.ts\'; console.log(JSON.stringify({ default: XYQ_DEFAULT_VIDEO_MODEL, enabled: [...XYQ_ENABLED_VIDEO_MODELS], miniEnabled: isXyqEnabledVideoModel(\'xyq-video-seedance-2.0-mini\') })); if (isXyqEnabledVideoModel(\'xyq-video-seedance-2.0-mini\') || isXyqEnabledVideoModel(\'xyq-video-seedance-2.0-mini-trial\')) process.exit(2);"',
      'grep -q 2.5.39 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.39 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)

console.log('\n==> 通道5 Mini 已下架（2.5.39）')
