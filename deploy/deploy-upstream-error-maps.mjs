/**
 * 设置「失败提示」对应表。frontend 2.5.22。ALLOW_UPLOAD_DB=0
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

const sanit = fs.readFileSync(path.join(root, 'backend/src/utils/provider-error-sanitize.ts'), 'utf8')
if (!sanit.includes('matchUpstreamErrorMap') || !sanit.includes('isOwnPlatformError')) {
  console.error('sanitize 未接入对应表，中止')
  process.exit(1)
}

const svc = fs.readFileSync(path.join(root, 'backend/src/services/upstream-error-map.ts'), 'utf8')
if (!svc.includes('export function matchUpstreamErrorMap')) {
  console.error('upstream-error-map 服务未就绪，中止')
  process.exit(1)
}

const settings = fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8')
if (!settings.includes('error-maps') || !settings.includes('AdminUpstreamErrorMapPanel')) {
  console.error('设置页未挂失败提示 Tab，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.22') {
  console.error('frontend version 不是 2.5.22')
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
      'grep -q matchUpstreamErrorMap /opt/hongguoduanju/backend/src/utils/provider-error-sanitize.ts && echo SANITIZE_MAP_OK',
      'grep -q upstream_error_maps /opt/hongguoduanju/backend/src/db/index.ts && echo TABLE_ENSURE_OK',
      'grep -q upstreamErrorMaps /opt/hongguoduanju/backend/src/index.ts && echo ROUTE_OK',
      'grep -q 2.5.22 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.22 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 上游失败对应表 2.5.22 已发布')
