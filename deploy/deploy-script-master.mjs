/**
 * 安全上线「编剧大师」：只同步代码，绝不碰线上数据库。
 *
 * 步骤：
 * 1) sync-backend-src
 * 2) 上传 backend/package.json，并在服务器安装 loro-crdt
 * 3) sync-frontend（本地构建 dist 后上传）
 * 4) restart + 冒烟检查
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

// 硬保险：禁止任何 DB 上传
process.env.ALLOW_UPLOAD_DB = '0'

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

const requiredLocal = [
  'backend/src/routes/script-master.ts',
  'backend/src/services/laper-web-client.ts',
  'backend/src/services/laper-script.ts',
  'backend/src/services/laper-chat.ts',
  'backend/src/services/laper-chat-tools.ts',
  'backend/src/services/laper-chat-archive.ts',
  'backend/src/services/laper-export.ts',
  'backend/src/services/laper-doc-runtime.ts',
  'backend/src/services/laper-local-store.ts',
  'frontend/app/pages/script-master/index.vue',
  'frontend/app/pages/script-master/[id].vue',
]
for (const rel of requiredLocal) {
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) {
    console.error('本地缺少文件，中止发布:', rel)
    process.exit(1)
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'backend/package.json'), 'utf8'))
if (!pkg.dependencies?.['loro-crdt']) {
  console.error('backend/package.json 缺少 loro-crdt，中止发布')
  process.exit(1)
}

console.log('安全发布「编剧大师」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju')
console.log('- 数据库: 不会上传 / 不会覆盖')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'

// 先装依赖，避免后端重启时缺 loro-crdt
await run(
  ['upload', 'backend/package.json', `${appDir}/backend/package.json`],
  '上传 backend/package.json',
)

await run(
  [
    'exec',
    `cd ${appDir}/backend && npm install loro-crdt@1.16.1 --save --no-fund --no-audit`,
  ],
  '服务器安装 loro-crdt',
)

await run(['sync-backend-src'], '同步 backend/src（不含 data）')
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'test -f $APP/frontend/dist/index.html',
      'rg -n "编剧大师|script-master|chat/stream" $APP/frontend/dist $APP/backend/src/routes/script-master.ts -g "*.js" -g "*.html" -g "*.ts" | head -n 30 || true',
      'test -f $APP/backend/src/services/laper-chat.ts',
      'test -f $APP/backend/src/services/laper-chat-tools.ts',
      'test -f $APP/backend/src/services/laper-chat-archive.ts',
      'test -f $APP/backend/src/services/laper-local-store.ts',
      'grep -n "cache-all\\|script_master_projects\\|files+gzip\\|appendChatArchiveTurn\\|archive/export" $APP/backend/src/routes/script-master.ts $APP/backend/src/services/laper-local-store.ts $APP/backend/src/services/laper-chat-archive.ts $APP/backend/src/services/laper-chat.ts | head -n 30 || true',
      'test -f $APP/backend/src/routes/script-master.ts',
      'systemctl is-active hongguoduanju',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health || true',
      'curl -sS -o /dev/null -w "cache_stats:%{http_code}\\n" http://127.0.0.1:5679/api/v1/script-master/cache/stats || true',
      'curl -sS -o /dev/null -w "archive_stats:%{http_code}\\n" http://127.0.0.1:5679/api/v1/script-master/archive/stats || true',
    ].join(' && '),
  ],
  '冒烟检查（不读写数据库业务表）',
)

console.log('\n完成：仅代码上线，线上数据库未触碰。')
console.log('存储策略：快照 → data/static/script-master/*.loro.gz；对话轨迹 → .../chats/<session>/turns.jsonl；SQLite 仅索引。')
console.log('请管理员打开 /script-master，点「缓存全部剧本」。')
