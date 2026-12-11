/**
 * 会员档去掉 12.3K 缩写，改为完整积分数。frontend 2.5.115。ALLOW_UPLOAD_DB=0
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

const be = fs.readFileSync(path.join(root, 'backend/src/constants/channel10-membership.ts'), 'utf8')
if (be.includes('12.3K') || be.includes('18.5K') || be.includes('27.7K')) {
  console.error('channel10-membership.ts 仍含 K 缩写')
  process.exit(1)
}
if (!be.includes('高级会员 · 12320积分') || !be.includes('高级会员 · 18480积分') || !be.includes('高级会员 · 27720积分')) {
  console.error('缺少完整积分 label')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('2.5.115')) {
  console.error('package.json 版本不是 2.5.115')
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
      'grep -q "高级会员 · 12320积分" /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      '! grep -q 12.3K /opt/hongguoduanju/backend/src/constants/channel10-membership.ts',
      'grep -q 2.5.115 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '远端校验',
)
console.log('\nDONE')
