/**
 * 加速：图片列表 EXISTS 过滤、镜头页按剧本查图、通道账号 20s 缓存。
 * frontend 版本 2.5.10。不上传数据库。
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

const ledger = fs.readFileSync(path.join(root, 'backend/src/services/image-ledger.ts'), 'utf8')
if (!ledger.includes('buildImageOwnerFilterCondition') || !ledger.includes('from activity_logs al')) {
  console.error('image-ledger 归属过滤未改为 EXISTS/子查询，中止发布')
  process.exit(1)
}
if (ledger.includes('const txIds = uniquePositiveIds')) {
  console.error('image-ledger 仍在把积分 ID 列表塞进 SQL，中止发布')
  process.exit(1)
}
if (!fs.existsSync(path.join(root, 'backend/src/utils/ttl-promise-cache.ts'))) {
  console.error('缺少 ttl-promise-cache，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.10') {
  console.error('frontend/package.json version 不是 2.5.10，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「列表与通道页加速」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- 数据库: 不会上传 / 不会覆盖')

await run(['sync-backend-src'], '同步 backend/src 并重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'grep -n "ttl-promise-cache" $APP/backend/src/utils/jimeng-web-video-options.ts',
      'grep -n "buildImageOwnerFilterCondition" $APP/backend/src/services/image-ledger.ts',
      'test -f $APP/backend/src/utils/ttl-promise-cache.ts',
      'grep -R -l "2.5.10" $APP/frontend/dist | head -n 8',
      'systemctl is-active hongguoduanju',
      'sleep 12',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：后端+前端上线。打开 http://8.160.163.57:5679')
