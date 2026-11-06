/**
 * 通道11 改挂 mw-sd-2.5-3010，本站 980。frontend 2.5.24。ALLOW_UPLOAD_DB=0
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
if (!constants.includes("MW_SD_2_5_3010: 'mw-sd-2.5-3010'") || !constants.includes('[BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 1')) {
  console.error('blobdraw 未改挂 mw-sd-2.5-3010 / id 1，中止')
  process.exit(1)
}
if (!constants.includes('[BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 980')) {
  console.error('blobdraw 本站价不是 980，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.24') {
  console.error('frontend version 不是 2.5.24')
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
      'grep -q "mw-sd-2.5-3010" /opt/hongguoduanju/backend/src/constants/blobdraw.ts && echo MODEL_OK',
      'grep -q "MW_SD_2_5_3010]: 980" /opt/hongguoduanju/backend/src/constants/blobdraw.ts && echo PRICE_OK',
      'grep -q applyBlobdrawMw25CreditPricingMigration /opt/hongguoduanju/backend/src/index.ts && echo MIGRATE_OK',
      'grep -q 2.5.24 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.24 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道11 mw-sd-2.5-3010 / 980  2.5.24 已发布')
