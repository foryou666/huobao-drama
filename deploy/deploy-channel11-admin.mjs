/**
 * 通道11 设置页管理 + 980/1480 计价。frontend 2.5.19。
 * ALLOW_UPLOAD_DB=0
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const env = {
  ...loadEnvFile(path.join(deployDir, '.env')),
  ...process.env,
}
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD（请在 deploy/.env 配置）')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
      shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const settings = fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8')
if (!settings.includes("id: 'channel11'") || !settings.includes('AdminChannel11Panel')) {
  console.error('设置页未加入通道11，中止发布')
  process.exit(1)
}

const pricing = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
if (!pricing.includes('980') || !pricing.includes('1480')) {
  console.error('通道11 一口价未改为 980/1480，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.19') {
  console.error('frontend/package.json version 不是 2.5.19，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「通道11 管理与计价」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'grep -q "blobdraw-balance" "$APP/backend/src/routes/aiConfigs.ts" && echo ROUTES_OK',
      'grep -q "980" "$APP/backend/src/constants/blobdraw.ts" && echo PRICE_OK',
      'test -f "$APP/frontend/dist/index.html" && echo FRONTEND_OK',
      'grep -q "2.5.19" "$APP/frontend/dist/index.html" || grep -q "2.5.19" "$APP/frontend/package.json"',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验通道11管理',
)

console.log('\n==> 通道11 管理与计价 2.5.19 已发布')
