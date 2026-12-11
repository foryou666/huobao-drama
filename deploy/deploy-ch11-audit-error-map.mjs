/**
 * 通道11「内容未通过审核」写入失败提示白名单。frontend 2.5.92。ALLOW_UPLOAD_DB=0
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

const seeds = fs.readFileSync(path.join(root, 'backend/src/data/spark-hub-error-map-seeds.ts'), 'utf8')
if (!seeds.includes('内容未通过审核')) {
  console.error('seeds 未含「内容未通过审核」，中止')
  process.exit(1)
}

const sanit = fs.readFileSync(path.join(root, 'backend/src/utils/provider-error-sanitize.ts'), 'utf8')
if (!sanit.includes('内容未通过审核')) {
  console.error('sanitize 未含「内容未通过审核」，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.92') {
  console.error('frontend version 不是 2.5.92')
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

await run(
  ['upload', 'deploy/_insert-ch11-audit-error-map.py', '/tmp/_insert-ch11-audit-error-map.py'],
  '上传 DB 插入脚本',
)
await run(['exec', 'python3 /tmp/_insert-ch11-audit-error-map.py'], '写入 upstream_error_maps')
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "内容未通过审核" /opt/hongguoduanju/backend/src/data/spark-hub-error-map-seeds.ts && echo SEED_OK',
      'grep -q "内容未通过审核" /opt/hongguoduanju/backend/src/utils/provider-error-sanitize.ts && echo SANITIZE_OK',
      `python3 - <<'PY'
import sqlite3
con=sqlite3.connect('/opt/hongguoduanju/data/huobao_drama.db')
rows=con.execute("SELECT match_text, user_message, enabled FROM upstream_error_maps WHERE match_text LIKE '%内容未通过审核%' ORDER BY sort_order").fetchall()
assert rows, 'no audit rows'
for r in rows: print('MAP', r[0][:40], '=>', r[1][:40], 'en', r[2])
print('MAP_OK', len(rows))
PY`,
      'grep -q 2.5.92 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.92 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 内容未通过审核 失败提示白名单 2.5.92 已发布')
