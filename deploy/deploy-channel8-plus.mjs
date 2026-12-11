/**
 * 通道8 隐藏原 S 2.5，上架 S 2.5 Plus（仅 480p，72 积分/秒）。frontend 2.5.105。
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

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/funshion-web.ts'), 'utf8')
const enabled = constants.match(/FUNSHION_ENABLED_VIDEO_MODELS[\s\S]*?=\s*\[([\s\S]*?)\]/)
const shelf = enabled ? enabled[1] : ''
if (!shelf.includes('SEEDANCE_2_5_PUHUI') || /SEEDANCE_2_5(?!_PUHUI)/.test(shelf)) {
  console.error('通道8 货架不是仅 S 2.5 Plus，中止')
  process.exit(1)
}
for (const needle of [
  "SEEDANCE_2_5_PUHUI: 'funshion-video-seedance-2.5-puhui'",
  "[FUNSHION_VIDEO_MODELS.SEEDANCE_2_5_PUHUI]: 'doubao-2.5-puhui'",
  'FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND = 72',
  "return 'S 2.5 Plus'",
  'applyFunshionSeedance25PlusLabelMigration',
]) {
  const file = needle.startsWith('apply')
    ? path.join(root, 'backend/src/index.ts')
    : path.join(root, 'backend/src/constants/funshion-web.ts')
  if (!fs.readFileSync(file, 'utf8').includes(needle)) {
    console.error(`缺少 ${needle}，中止`)
    process.exit(1)
  }
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.105') {
  console.error('frontend version 不是 2.5.105')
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
      'text=open("/opt/hongguoduanju/backend/src/constants/funshion-web.ts",encoding="utf-8").read()',
      'm=re.search(r"FUNSHION_ENABLED_VIDEO_MODELS[\\s\\S]*?=\\s*\\[([\\s\\S]*?)\\]", text)',
      'shelf=m.group(1) if m else ""',
      'assert "SEEDANCE_2_5_PUHUI" in shelf, shelf',
      'assert re.search(r"SEEDANCE_2_5(?!_PUHUI)", shelf) is None, shelf',
      'assert "return \'S 2.5 Plus\'" in text',
      'assert "FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND = 72" in text',
      'print("SHELF_OK")',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'rows=c.execute("SELECT action,cost,label FROM credit_pricing WHERE action IN (\'video.generate.funshion.seedance2_5_puhui\',\'video.generate.funshion.seedance2_5\') ORDER BY action").fetchall()',
      'print("pricing", [(a, int(cost), label) for a,cost,label in rows])',
      'got={a:(int(cost), label) for a,cost,label in rows}',
      'plus=got.get("video.generate.funshion.seedance2_5_puhui")',
      'old=got.get("video.generate.funshion.seedance2_5")',
      'assert plus and plus[0]==72 and "Plus" in plus[1], plus',
      'assert old and "已下线" in old[1], old',
      'for key in ("credit_pricing_funshion_seedance25_puhui_480_72_v1","credit_pricing_funshion_seedance25_plus_label_v1"):',
      '    assert c.execute("SELECT key FROM app_meta WHERE key=?", (key,)).fetchone(), key',
      'print("PRICING_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.105"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道8 S 2.5 Plus 仅 480p 72 积分/秒  2.5.105 已发布，未上传数据库')
