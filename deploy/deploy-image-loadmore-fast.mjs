/**
 * 图片「加载更多」加速 · 2.5.145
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

for (const [rel, needle] of [
  ['backend/src/services/image-ledger.ts', 'needStats'],
  ['backend/src/utils/oss-upload.ts', 'lookupOssObjectKeysBatch'],
  ['frontend/app/pages/images/index.vue', '优先用 ledger 已签发的地址'],
  ['frontend/package.json', '"2.5.145"'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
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
await run(['upload', 'backend/scripts/_bench-image-ledger-full.mjs', '/opt/hongguoduanju/backend/scripts/_bench-image-ledger-full.mjs'], '上传 bench')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q needStats /opt/hongguoduanju/backend/src/services/image-ledger.ts',
      'grep -q lookupOssObjectKeysBatch /opt/hongguoduanju/backend/src/utils/oss-upload.ts',
      'grep -q \'appVersion:"2.5.145"\' /opt/hongguoduanju/frontend/dist/index.html',
      'cd /opt/hongguoduanju/backend && npx tsx scripts/_bench-image-ledger-full.mjs',
      'systemctl is-active hongguoduanju',
      'echo IMAGE_LOADMORE_FAST_OK',
    ].join('\n'),
  ],
  '校验 + bench',
)
console.log('\n==> 图片加载更多加速已发布 · 2.5.145')
