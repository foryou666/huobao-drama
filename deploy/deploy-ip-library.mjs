/**
 * 安全上线「IP 库」：只同步代码，绝不碰线上数据库。
 * 线上 SQLite 会在服务重启时 CREATE TABLE IF NOT EXISTS + INSERT OR IGNORE 演示书目。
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

const requiredLocal = [
  'backend/src/routes/ip-library.ts',
  'backend/src/data/ip-novels-seed.ts',
  'backend/src/db/index.ts',
  'backend/src/db/schema.ts',
  'backend/src/index.ts',
  'frontend/app/pages/ip-library/index.vue',
  'frontend/app/pages/ip-library/[id].vue',
  'frontend/app/components/IpNovelCover.vue',
  'frontend/app/layouts/default.vue',
  'frontend/app/composables/useApi.ts',
]
for (const rel of requiredLocal) {
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) {
    console.error('本地缺少文件，中止发布:', rel)
    process.exit(1)
  }
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「IP 库」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- 数据库: 不会上传 / 不会覆盖')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

await run(['sync-backend-src'], '同步 backend/src（不含 data）')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'test -f $APP/frontend/dist/index.html',
      'test -f $APP/backend/src/routes/ip-library.ts',
      'test -f $APP/backend/src/data/ip-novels-seed.ts',
      'grep -n "ip-library\\|ipNovels\\|IP_NOVEL_SEEDS" $APP/backend/src/index.ts $APP/backend/src/db/schema.ts $APP/backend/src/db/index.ts | head -n 20',
      'rg -n "IP库|/ip-library" $APP/frontend/dist -g "*.js" -g "*.html" | head -n 20 || true',
      'systemctl is-active hongguoduanju',
      'sleep 3',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
      `python3 - <<'PY'
import sqlite3
db = sqlite3.connect("${appDir}/data/huobao_drama.db")
row = db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='ip_novels'").fetchone()
count = db.execute("SELECT COUNT(*) FROM ip_novels").fetchone()[0] if row else 0
print("ip_novels_table:", "yes" if row else "no", "count:", count)
titles = db.execute("SELECT title FROM ip_novels ORDER BY sort_order").fetchall() if row else []
for t in titles:
    print("-", t[0])
db.close()
PY`,
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：仅代码上线。演示小说由服务启动时 INSERT OR IGNORE 写入。')
console.log('打开线上导航「IP库」，或访问 /ip-library')
