/**
 * 同步视频列表数据库分页：backend 查询改 LIMIT/COUNT，frontend 版本号 2.5.8。
 * 只传代码和 frontend/dist，绝不上传/覆盖生产库。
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

const ledger = fs.readFileSync(path.join(root, 'backend/src/services/video-ledger.ts'), 'utf8')
if (!ledger.includes('.limit(limit)') || !ledger.includes('.offset(offset)') || !ledger.includes('count(*)')) {
  console.error('video-ledger 未改为数据库分页，中止发布')
  process.exit(1)
}
if (ledger.includes('rows.slice(offset')) {
  console.error('video-ledger 仍在内存截页，中止发布')
  process.exit(1)
}

const dbIndex = fs.readFileSync(path.join(root, 'backend/src/db/index.ts'), 'utf8')
if (!dbIndex.includes('idx_video_generations_ledger_list')) {
  console.error('缺少 video_generations 列表索引，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.8') {
  console.error('frontend/package.json version 不是 2.5.8，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「视频列表数据库分页」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- 数据库: 不会上传 / 不会覆盖')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

await run(['sync-backend-src'], '同步 backend/src 并重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'grep -n "limit(limit)" $APP/backend/src/services/video-ledger.ts',
      'grep -n "idx_video_generations_ledger_list" $APP/backend/src/db/index.ts',
      'test -f $APP/frontend/dist/index.html',
      'grep -R -l "2.5.8" $APP/frontend/dist | head -n 8',
      'systemctl is-active hongguoduanju',
      'sleep 12',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：后端+前端上线。打开 http://8.160.163.57:5679')
