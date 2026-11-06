/**
 * 通道11 改挂 mm-2.5-900 / mm-2.5-301010。frontend 2.5.28。ALLOW_UPLOAD_DB=0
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

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
for (const needle of ["MM_2_5_900: 'mm-2.5-900'", "MM_2_5_301010: 'mm-2.5-301010'"]) {
  if (!constants.includes(needle)) {
    console.error(`blobdraw 缺少 ${needle}，中止`)
    process.exit(1)
  }
}
if (!constants.includes('[BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 41') || !constants.includes('[BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 40')) {
  console.error('blobdraw 上游 id 不对，中止')
  process.exit(1)
}
if (!constants.includes('[BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 980') || !constants.includes('[BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 1480')) {
  console.error('blobdraw 本站价不是 980 / 1480，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.28') {
  console.error('frontend version 不是 2.5.28')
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
      'grep -q "mm-2.5-900" /opt/hongguoduanju/backend/src/constants/blobdraw.ts && echo MM900_OK',
      'grep -q "mm-2.5-301010" /opt/hongguoduanju/backend/src/constants/blobdraw.ts && echo MM30_OK',
      'grep -q applyBlobdrawMm25CreditPricingMigration /opt/hongguoduanju/backend/src/index.ts && echo MIGRATE_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道11 mm-2.5-900 / mm-2.5-301010  2.5.28 已发布')
