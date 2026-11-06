/**
 * 充值档位 200(实战营) / 980 / 1980 / 3980 / 5980 / 9980。ALLOW_UPLOAD_DB=0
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

const src = fs.readFileSync(path.join(root, 'backend/src/constants/recharge.ts'), 'utf8')
for (const needle of ["id: 'p980'", "id: 'p1980'", "id: 'p3980'", "id: 'p5980'", "id: 'p9980'", 'campOnly: true']) {
  if (!src.includes(needle)) {
    console.error(`recharge.ts 缺少 ${needle}`)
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

const withFrontend = process.argv.includes('--with-frontend')
await run(['sync-backend-src'], '同步 backend/src + 重启')
if (withFrontend) await run(['sync-frontend'], '构建并同步 frontend')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "p9980" /opt/hongguoduanju/backend/src/constants/recharge.ts && echo PKG_OK',
      'grep -q userCanSeeCampRechargeStarter /opt/hongguoduanju/backend/src/services/recharge-access.ts && echo ACCESS_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 充值档位已发布')
