/**
 * 双11积分专区对齐即梦「本周超值推荐」7 档。frontend 2.5.117。
 * ALLOW_UPLOAD_DB=0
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

const recharge = fs.readFileSync(path.join(root, 'backend/src/constants/recharge.ts'), 'utf8')
for (const needle of [
  "id: 'd11w_75'",
  "id: 'd11w_100000'",
  "jimengPoints: 1125",
  "jimengPoints: 8500000",
  "memberMinTier: 'basic'",
  "endsAt: '2026-12-06T16:00:00.000Z'",
]) {
  if (!recharge.includes(needle)) {
    console.error(`缺少 ${needle}，中止`)
    process.exit(1)
  }
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.117') {
  console.error('frontend version 不是 2.5.117')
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
      'import re',
      'text=open("/opt/hongguoduanju/backend/src/constants/recharge.ts",encoding="utf-8").read()',
      'assert "d11w_75" in text and "d11w_100000" in text',
      'assert "jimengPoints: 1125" in text',
      'assert "2026-12-06T16:00:00.000Z" in text',
      'assert "memberMinTier: \'basic\'" in text',
      'print("RECHARGE_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.117"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 双11本周超值推荐 7 档已同步  2.5.117，未上传数据库')
