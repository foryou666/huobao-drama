/**
 * 图片工作台接入 seedream-5.5（通道4 即梦），会员价 1 积分。frontend 2.5.95。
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
  ['backend/src/constants/jimeng-web-image.ts', 'high_aes_general_v55'],
  ['backend/src/constants/credit-actions.ts', 'IMAGE_GENERATE_SEEDREAM_55'],
  ['backend/src/routes/images.ts', 'SEEDREAM_55'],
  ['frontend/package.json', '2.5.95'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error('校验失败', rel, needle)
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
await run(['sync-frontend'], '构建并同步 frontend')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q high_aes_general_v55 /opt/hongguoduanju/backend/src/constants/jimeng-web-image.ts && echo UPSTREAM_OK',
      'grep -q IMAGE_GENERATE_SEEDREAM_55 /opt/hongguoduanju/backend/src/constants/credit-actions.ts && echo CREDIT_OK',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'row=c.execute("SELECT action,cost,label FROM credit_pricing WHERE action=?", ("image.generate.seedream55",)).fetchone()',
      'print("pricing", row)',
      'assert row and int(row[1])==1, row',
      'print("PRICING_OK")',
      'PY',
      'grep -q 2.5.95 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.95 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> seedream-5.5 已发布')
