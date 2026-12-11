/**
 * 通道11 Happy-horse-2.0-VT 720p 最低价 450 积分（4.5 元）。frontend 2.5.167。
 * 轻量上线：ALLOW_UPLOAD_DB=0，不上传数据库，不打完整静态资源包。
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

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
if (!constants.includes("[BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: { '720p': 450, '1080p': 550 }")) {
  console.error('校验失败: 720p 不是 450')
  process.exit(1)
}
if (!constants.includes("[BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: { '720p': 520, '1080p': 590 }")) {
  console.error('校验失败: prime 价被改动')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.167"')) {
  console.error('校验失败: version')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8').includes('applyBlobdrawHappyHorseVt450CreditPricingMigration')) {
  console.error('校验失败: 未挂价格迁移')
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
      'grep -q "720p\x27: 450, \x271080p\x27: 550" /opt/hongguoduanju/backend/src/constants/blobdraw.ts',
      'grep -q applyBlobdrawHappyHorseVt450CreditPricingMigration /opt/hongguoduanju/backend/src/index.ts',
      'grep -q \'appVersion:"2.5.167"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo HAPPY_HORSE_450_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> Happy-horse-2.0-VT 720p 450积分已发布 · 2.5.167 · 未上传数据库')
