/**
 * wan3.0 / 一键复刻：固定上游 480p（不再用 720p）。frontend 2.5.80。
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

const blobdraw = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
const remake = fs.readFileSync(path.join(root, 'backend/src/services/viral-remake.ts'), 'utf8')
if (!blobdraw.includes("[BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: ['480p']")) {
  console.error('blobdraw WAN 分辨率未改为仅 480p')
  process.exit(1)
}
if (!blobdraw.includes("if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return '480p'")) {
  console.error('normalizeBlobdrawResolution 未强制 wan→480p')
  process.exit(1)
}
if (!remake.includes("export const REMAKE_RESOLUTION = '480p'")) {
  console.error('viral-remake 仍非 480p')
  process.exit(1)
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.80') {
  console.error('frontend version 不是 2.5.80:', pkg.version)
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
      "grep -q \"WAN_3_0_VIDEO\\]: \\['480p'\\]\" /opt/hongguoduanju/backend/src/constants/blobdraw.ts && echo WAN_RES_OK",
      "grep -q \"REMAKE_RESOLUTION = '480p'\" /opt/hongguoduanju/backend/src/services/viral-remake.ts && echo REMAKE_OK",
      "grep -q \"return '480p'\" /opt/hongguoduanju/backend/src/constants/blobdraw.ts && echo FORCE_OK",
      'grep -q \'appVersion:"2.5.80"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      `cd /opt/hongguoduanju/backend && npx --yes tsx -e "import { normalizeBlobdrawResolution, BLOBDRAW_VIDEO_MODELS, blobdrawResolutions } from './src/constants/blobdraw.ts'; import { REMAKE_RESOLUTION } from './src/services/viral-remake.ts'; console.log(JSON.stringify({ wanRes: blobdrawResolutions(BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO), force720: normalizeBlobdrawResolution('720p', BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO), remake: REMAKE_RESOLUTION }))"`,
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> wan3.0 / 一键复刻 已固定 480p · frontend 2.5.80')
