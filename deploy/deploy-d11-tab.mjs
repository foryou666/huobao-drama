/**
 * 充值页顶栏增加「双11积分专区」Tab。frontend 2.5.109。ALLOW_UPLOAD_DB=0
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

const fe = fs.readFileSync(path.join(root, 'frontend/app/pages/recharge.vue'), 'utf8')
if (!fe.includes("switchProductTab('double11')") || !fe.includes('d11-tab')) {
  console.error('recharge.vue 缺少双11 Tab')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('2.5.109')) {
  console.error('package.json 版本不是 2.5.109')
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

await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q 2.5.109 /opt/hongguoduanju/frontend/dist/index.html',
      'grep -q 双11积分专区 /opt/hongguoduanju/frontend/dist/_nuxt/*.js | head -1 | grep -q . || grep -rl 双11积分专区 /opt/hongguoduanju/frontend/dist/_nuxt | head -1 | grep -q .',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '远端校验',
)
console.log('\nDONE')
