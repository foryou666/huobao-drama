/**
 * 积分有效期真实生效：批次入账/扣费/过期 + 会员月赠。frontend 2.5.120。
 * ALLOW_UPLOAD_DB=0（表结构由后端启动 DDL 自动建）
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
  ['backend/src/services/credit-batches.ts', 'startCreditExpireWorker'],
  ['backend/src/services/credits.ts', 'grantMembershipMonthlyCredits'],
  ['backend/src/services/channel10-membership.ts', 'grantChannel10MembershipMonthlyIfDue'],
  ['backend/src/constants/credit-validity.ts', 'STANDARD_RECHARGE_CREDIT_VALID_DAYS'],
  ['backend/src/db/schema.ts', 'creditBatches'],
  ['backend/src/index.ts', 'startCreditExpireWorker'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.120') {
  console.error('frontend version 不是 2.5.120')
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
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'python3 - <<\'PY\'',
      'from pathlib import Path',
      'root=Path("/opt/hongguoduanju")',
      'assert "startCreditExpireWorker" in (root/"backend/src/index.ts").read_text(encoding="utf-8")',
      'assert "grantMembershipMonthlyCredits" in (root/"backend/src/services/credits.ts").read_text(encoding="utf-8")',
      'assert "credit_batches" in (root/"backend/src/db/index.ts").read_text(encoding="utf-8")',
      'assert "STANDARD_RECHARGE_CREDIT_VALID_DAYS" in (root/"backend/src/constants/credit-validity.ts").read_text(encoding="utf-8")',
      'print("CREDIT_EXPIRY_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.120"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'journalctl -u hongguoduanju -n 80 --no-pager | grep -E "CreditBatches|Channel10Membership|expire-worker|monthly-grant" || true',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 积分有效期真实生效 2.5.120 已发布，未上传数据库')
