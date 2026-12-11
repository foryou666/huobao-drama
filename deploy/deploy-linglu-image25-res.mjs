/**
 * image2.5：1K=18 / 2K=27 / 4K=36；尺寸按档映射。
 * GPT Image 2.6 Sunburst 上游 409 未开通，不接入。frontend 2.5.96。ALLOW_UPLOAD_DB=0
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
  ['backend/src/constants/linglu-image.ts', 'LINGLU_IMAGE_RESOLUTIONS'],
  ['backend/src/constants/credit-actions.ts', 'IMAGE_GENERATE_LINGLU_IMAGE25_4K'],
  ['backend/src/services/credits.ts', 'applyLingluImage25ResolutionPricingMigration'],
  ['backend/src/routes/images.ts', 'image2.5 分辨率仅支持'],
  ['frontend/package.json', '2.5.96'],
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
      'grep -q IMAGE_GENERATE_LINGLU_IMAGE25_4K /opt/hongguoduanju/backend/src/constants/credit-actions.ts && echo LINGLU_RES_OK',
      'grep -q applyLingluImage25ResolutionPricingMigration /opt/hongguoduanju/backend/src/index.ts && echo MIG_OK',
      'grep -q LINGLU_IMAGE_RESOLUTIONS /opt/hongguoduanju/backend/src/constants/linglu-image.ts && echo SIZE_OK',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'rows=c.execute("SELECT action,cost FROM credit_pricing WHERE action LIKE \'image.generate.linglu.image25%\' ORDER BY action").fetchall()',
      'print("pricing", rows)',
      'm={a:int(cost) for a,cost in rows}',
      'assert m.get("image.generate.linglu.image25")==18, m',
      'assert m.get("image.generate.linglu.image25.2k")==27, m',
      'assert m.get("image.generate.linglu.image25.4k")==36, m',
      'print("PRICING_OK")',
      'PY',
      'grep -q 2.5.96 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.96 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> image2.5 分辨率计价已发布（2.6 Sunburst 未开通，未接入）')
