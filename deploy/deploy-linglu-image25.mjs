/**
 * 图片工作台接入灵鹿 image2.5（GPT Image 2.5 Flare 特价，18 积分）。
 * 2.6-flare 实测 409 未开通，本次不接。frontend 2.5.94。ALLOW_UPLOAD_DB=0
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

const checks = [
  ['backend/src/constants/linglu-image.ts', 'image2.5'],
  ['backend/src/services/adapters/linglu-image.ts', 'LingluImageAdapter'],
  ['backend/src/utils/image-config-routing.ts', 'isLingluStudioImageModel'],
  ['backend/src/constants/credit-actions.ts', 'IMAGE_GENERATE_LINGLU_IMAGE25'],
  ['frontend/package.json', '2.5.94'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(needle)) {
    console.error(`校验失败: ${rel} 缺少 ${needle}`)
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
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q image2.5 /opt/hongguoduanju/backend/src/constants/linglu-image.ts && echo LINGLU_IMG_OK',
      'grep -q IMAGE_GENERATE_LINGLU_IMAGE25 /opt/hongguoduanju/backend/src/constants/credit-actions.ts && echo CREDIT_OK',
      'grep -q LingluImageAdapter /opt/hongguoduanju/backend/src/services/adapters/registry.ts && echo ADAPTER_OK',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'row=c.execute("SELECT action,cost,label FROM credit_pricing WHERE action=?", ("image.generate.linglu.image25",)).fetchone()',
      'print("pricing", row)',
      'assert row and int(row[1])==18, row',
      'print("PRICING_OK")',
      'PY',
      'grep -q 2.5.94 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.94 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 灵鹿 image2.5 已发布（2.6-flare 未开通，未接入）')
