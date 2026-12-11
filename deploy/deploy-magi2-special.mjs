/**
 * 活动通道 Magi-2 按条/按秒特价（上游+10%）。frontend 2.5.128。ALLOW_UPLOAD_DB=0
 *   node deploy/deploy-magi2-special.mjs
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
  ['backend/src/constants/linglu.ts', 'MAGI_2_PER_VIDEO'],
  ['backend/src/constants/linglu.ts', 'LINGLU_MAGI_USER_PRICE_MULTIPLIER'],
  ['backend/src/services/adapters/linglu-video.ts', 'media/tasks'],
  ['backend/src/constants/special-offer-policy.ts', 'Magi-2 按秒特价'],
  ['frontend/package.json', '"2.5.128"'],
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
await run(
  [
    'exec',
    [
      'set -e',
      'python3 - <<\'PY\'',
      'from pathlib import Path',
      'root=Path("/opt/hongguoduanju")',
      'linglu=(root/"backend/src/constants/linglu.ts").read_text(encoding="utf-8")',
      'assert "magi-2-per-video" in linglu',
      'assert "LINGLU_MAGI_USER_PRICE_MULTIPLIER" in linglu',
      'assert "1.1" in linglu',
      'adapter=(root/"backend/src/services/adapters/linglu-video.ts").read_text(encoding="utf-8")',
      'assert "/v1/media/tasks" in adapter',
      'print("MAGI2_SPECIAL_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.128"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 活动通道 Magi-2 按条/按秒特价已发布 · 2.5.128')
