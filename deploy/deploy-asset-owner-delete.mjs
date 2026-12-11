/**
 * 资产库：添加人可删自己的图和整条资产。frontend 2.5.127。
 * 只同步代码。ALLOW_UPLOAD_DB=0，不上传、不覆盖线上数据库。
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

for (const [rel, needle] of [
  ['backend/src/routes/assets.ts', 'userOwnsWholeAsset'],
  ['backend/src/routes/assets.ts', 'ensureAssetCreatorsBackfilled'],
  ['backend/src/services/asset-image-owner.ts', 'userOwnsAssetImage'],
  ['backend/src/db/index.ts', 'asset_image_owners'],
  ['backend/src/db/index.ts', "ensureColumn('assets', 'created_by', 'INTEGER')"],
  ['frontend/app/pages/assets/index.vue', 'canDeleteWholeAsset'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.127') {
  console.error('frontend version 不是 2.5.127')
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
      'python3 - <<\'PY\'',
      'from pathlib import Path',
      'root=Path("/opt/hongguoduanju")',
      'assets=(root/"backend/src/routes/assets.ts").read_text(encoding="utf-8")',
      'assert "userOwnsWholeAsset" in assets',
      'assert "userOwnsAssetImage" in assets',
      'db=(root/"backend/src/db/index.ts").read_text(encoding="utf-8")',
      'assert "asset_image_owners" in db',
      'assert "ensureColumn(\'assets\', \'created_by\', \'INTEGER\')" in db',
      'print("ASSET_OWNER_DELETE_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.127"\' /opt/hongguoduanju/frontend/dist/index.html',
      'test ! -f /tmp/huobao_drama.db',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 资产删除权限 2.5.127 已发布（未上传数据库）')
