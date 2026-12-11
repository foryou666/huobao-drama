/**
 * Magi-2 展示名：按条 / Magi-2（无特价、无按秒）。frontend 2.5.130。ALLOW_UPLOAD_DB=0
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

const linglu = fs.readFileSync(path.join(root, 'backend/src/constants/linglu.ts'), 'utf8')
const policy = fs.readFileSync(path.join(root, 'backend/src/constants/special-offer-policy.ts'), 'utf8')
if (!linglu.includes("label: 'Magi-2 按条'") || !linglu.includes("label: 'Magi-2'")) {
  console.error('linglu labels 不正确')
  process.exit(1)
}
if (/label:\s*'Magi-2 按秒'/.test(linglu + policy) || /label:\s*'Magi-2[^']*特价'/.test(linglu + policy)) {
  console.error('仍含按秒/特价展示名')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.130"')) {
  console.error('frontend version 不是 2.5.130')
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
      'grep -q "label: \'Magi-2 按条\'" /opt/hongguoduanju/backend/src/constants/linglu.ts',
      'grep -q "label: \'Magi-2\'" /opt/hongguoduanju/backend/src/constants/linglu.ts',
      '! grep -E "label: .Magi-2 按秒.|label: .Magi-2.*特价." /opt/hongguoduanju/backend/src/constants/linglu.ts',
      'grep -q \'appVersion:"2.5.130"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo MAGI2_LABEL_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> Magi-2 展示名：Magi-2 按条 / Magi-2 · 2.5.130')
