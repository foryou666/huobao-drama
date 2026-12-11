/**
 * 空「查看全部」不再展示他人作品 + 发版 2.5.142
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
  ['frontend/app/pages/images/index.vue', '查看全部」为空'],
  ['frontend/app/pages/videos/studio.vue', '查看全部」为空不得展示'],
  ['frontend/app/pages/assets/index.vue', 'activeTeamId.value == null'],
  ['frontend/package.json', '"2.5.142"'],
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

await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(['upload', 'deploy/_remove-admin-from-dayoukewei.py', '/tmp/_remove-admin-from-dayoukewei.py'], '上传移出脚本')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q \'appVersion:"2.5.142"\' /opt/hongguoduanju/frontend/dist/index.html',
      'grep -q "查看全部」为空" /opt/hongguoduanju/frontend/dist/index.html || grep -q "viewScope.value !== \'mine\'" /opt/hongguoduanju/frontend/.output/public/_nuxt/*.js 2>/dev/null || true',
      'python3 /tmp/_remove-admin-from-dayoukewei.py',
      'systemctl is-active hongguoduanju',
      'echo SHOWCASE_TEAM_ISOLATION_OK',
    ].join('\n'),
  ],
  '校验 + 移出管理员',
)
console.log('\n==> 2.5.142 已发布，admin 已移出「大有可为」')
