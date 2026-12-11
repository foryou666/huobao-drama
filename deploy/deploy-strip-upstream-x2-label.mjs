/**
 * 积分明细去掉「按条，上游×2」。frontend 2.5.106。ALLOW_UPLOAD_DB=0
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
  ['backend/src/constants/credit-actions.ts', "label: '活动通道'"],
  ['backend/src/constants/credit-actions.ts', '按条，上游×2'],
  ['backend/src/services/credits.ts', 'credit_pricing_special_offer_no_upstream_x2_v1'],
  ['backend/src/constants/blobdraw.ts', '按条，上游×2'],
  ['frontend/package.json', '2.5.106'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  const expectAbsent = rel.includes('credit-actions') && needle.includes('上游×2')
  if (expectAbsent) {
    // DEFAULT label 行不得再含该文案；注释里可以有
    if (/label:\s*'[^']*上游×2/.test(body)) {
      console.error(`校验失败: ${rel} label 仍含 上游×2`)
      process.exit(1)
    }
    continue
  }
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
      'grep -q credit_pricing_special_offer_no_upstream_x2_v1 /opt/hongguoduanju/backend/src/services/credits.ts && echo MIG_OK',
      '! grep -E "label: .活动通道（按条，上游" /opt/hongguoduanju/backend/src/constants/credit-actions.ts && echo LABEL_OK',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'row=c.execute("SELECT label, description FROM credit_pricing WHERE action=\'video.generate.special\'").fetchone()',
      'print("special_label", row)',
      'assert row and "上游" not in (row[0] or ""), row',
      'assert row and "×2" not in (row[0] or "") and "x2" not in (row[0] or "").lower(), row',
      'meta=c.execute("SELECT value FROM app_meta WHERE key=\'credit_pricing_special_offer_no_upstream_x2_v1\'").fetchone()',
      'print("meta", meta)',
      'assert meta, "migration meta missing"',
      'print("PRICING_OK")',
      'PY',
      'grep -q 2.5.106 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '远端校验',
)
console.log('\nDONE')
