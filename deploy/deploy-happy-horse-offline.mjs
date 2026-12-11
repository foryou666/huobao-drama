/**
 * 通道11下架两种 Happy-horse。frontend 2.5.169。
 * ALLOW_UPLOAD_DB=0，不上传数据库，不打完整静态资源包。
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
process.env.FRONTEND_FULL = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
const shelf = constants.match(/BLOBDRAW_ENABLED_VIDEO_MODELS[\s\S]*?=\s*\[([\s\S]*?)\]/)
const body = shelf ? shelf[1] : ''
if (!body.includes('SD25_TJA_A') || !body.includes('WAN30_VT') || body.includes('HAPPY_HORSE')) {
  console.error('校验失败: 货架不正确')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.169"')) {
  console.error('校验失败: version')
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
await run(['sync-frontend'], '轻量构建并同步 frontend/dist')
await run(
  [
    'exec',
    [
      'set -e',
      'python3 - <<\'PY\'',
      'import re',
      'text=open("/opt/hongguoduanju/backend/src/constants/blobdraw.ts",encoding="utf-8").read()',
      'm=re.search(r"BLOBDRAW_ENABLED_VIDEO_MODELS[\\s\\S]*?=\\s*\\[([\\s\\S]*?)\\]", text)',
      'shelf=m.group(1) if m else ""',
      'assert "SD25_TJA_A" in shelf and "WAN30_VT" in shelf and "HAPPY_HORSE" not in shelf, shelf',
      'print("SHELF_OK")',
      'PY',
      'grep -q \'appVersion:"2.5.169"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo HAPPY_HORSE_OFFLINE_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道11已下架两种 Happy-horse · 2.5.169 · 未上传数据库')
