/**
 * 参考图超限文案进失败提示白名单 + sanitize 放行。frontend 2.5.107。ALLOW_UPLOAD_DB=0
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

const checks = [
  ['backend/src/utils/provider-error-sanitize.ts', '参考(?:图片|视频|音频)数量超过当前模型规格上限'],
  ['backend/src/services/upstream-error-map.ts', 'ensureMediaCountExceededUpstreamErrorMaps'],
  ['backend/src/index.ts', 'ensureMediaCountExceededUpstreamErrorMaps()'],
  ['frontend/package.json', '2.5.107'],
]
for (const [rel, needle] of checks) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(needle)) {
    console.error(`校验失败: ${rel} 缺少 ${needle}`)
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

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q ensureMediaCountExceededUpstreamErrorMaps /opt/hongguoduanju/backend/src/services/upstream-error-map.ts && echo CODE_OK',
      'grep -q "参考(?:图片|视频|音频)数量超过当前模型规格上限" /opt/hongguoduanju/backend/src/utils/provider-error-sanitize.ts && echo SANITIZE_OK',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'rows=c.execute("SELECT id, match_text, user_message, enabled FROM upstream_error_maps WHERE match_text LIKE \'%参考图片数量超过%\' OR match_text LIKE \'%media_image_count_exceeded%\'").fetchall()',
      'print("maps", rows)',
      'assert rows, "whitelist rows missing"',
      'assert any(r[3] for r in rows), rows',
      'print("MAP_OK")',
      'PY',
      'grep -q 2.5.107 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '远端校验',
)
console.log('\nDONE')
