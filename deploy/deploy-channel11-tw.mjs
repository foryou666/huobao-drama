/**
 * 通道11 改挂 Seedance2.5-TW渠道A。480p 980 / 720p 1200。frontend 2.5.101。
 * ALLOW_UPLOAD_DB=0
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

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
const enabled = constants.match(/BLOBDRAW_ENABLED_VIDEO_MODELS[\s\S]*?=\s*\[([\s\S]*?)\]/)
const shelf = enabled ? enabled[1] : ''
if (!shelf.includes("SD25_TW_A") || shelf.includes('SD25_AP_A')) {
  console.error('通道11 货架不是仅 TW，中止')
  process.exit(1)
}
for (const needle of [
  "SD25_TW_A: 'Seedance2.5-TW渠道A'",
  '[BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: 427',
  "[BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: { '480p': 980, '720p': 1200 }",
  'applyBlobdrawSd25TwACreditPricingMigration',
]) {
  const file = needle.startsWith('apply')
    ? path.join(root, 'backend/src/index.ts')
    : path.join(root, 'backend/src/constants/blobdraw.ts')
  if (!fs.readFileSync(file, 'utf8').includes(needle)) {
    console.error(`缺少 ${needle}，中止`)
    process.exit(1)
  }
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.101') {
  console.error('frontend version 不是 2.5.101')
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

console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'python3 - <<\'PY\'',
      'import re, sqlite3',
      'text=open("/opt/hongguoduanju/backend/src/constants/blobdraw.ts",encoding="utf-8").read()',
      'm=re.search(r"BLOBDRAW_ENABLED_VIDEO_MODELS[\\s\\S]*?=\\s*\\[([\\s\\S]*?)\\]", text)',
      'shelf=m.group(1) if m else ""',
      'assert "SD25_TW_A" in shelf and "SD25_AP_A" not in shelf, shelf',
      'assert "[BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: 427" in text',
      'print("SHELF_OK")',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'rows=c.execute("SELECT action,cost FROM credit_pricing WHERE action IN (\'video.generate.blobdraw.sd25_tw_a\',\'video.generate.blobdraw.sd25_ap_a\') ORDER BY action").fetchall()',
      'print("pricing", rows)',
      'got={a:int(cost) for a,cost in rows}',
      'assert got.get("video.generate.blobdraw.sd25_tw_a")==980, got',
      'meta=c.execute("SELECT key FROM app_meta WHERE key=\'credit_pricing_blobdraw_sd25_tw_a_980_1200_v1\'").fetchone()',
      'assert meta, "migration meta missing"',
      'print("PRICING_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.101"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道11 Seedance2.5-TW渠道A 480p 980 / 720p 1200  2.5.101 已发布，未上传数据库')
