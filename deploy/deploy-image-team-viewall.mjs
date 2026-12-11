/**
 * 图片「查看全部」可见同队成片 · 2.5.146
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
  ['backend/src/services/image-ledger.ts', 'getTeamMemberUserIdsExcludingPlatformAdmins'],
  ['backend/src/services/image-ledger.ts', '查看全部 + 有活跃团队'],
  ['frontend/package.json', '"2.5.146"'],
  ['frontend/app/constants/changelog.ts', '图片「查看全部」可见同队成片'],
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
      'grep -q getTeamMemberUserIdsExcludingPlatformAdmins /opt/hongguoduanju/backend/src/services/image-ledger.ts',
      'grep -q \'appVersion:"2.5.146"\' /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
      'echo IMAGE_TEAM_VIEWALL_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 图片查看全部同队可见已发布 · 2.5.146')
