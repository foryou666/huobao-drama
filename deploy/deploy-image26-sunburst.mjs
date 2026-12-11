/**
 * Image 2.6 Sunburst（28/38/48）+ Seedream 5.5=18 + 无水印下载。
 * frontend 2.5.105。ALLOW_UPLOAD_DB=0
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
  ['backend/src/constants/linglu-image.ts', 'gpt-image-2.6-sunburst'],
  ['backend/src/constants/linglu-image.ts', 'Image 2.6 Sunburst'],
  ['backend/src/constants/credit-actions.ts', 'LINGLU_IMAGE25_CREDIT_COST = 28'],
  ['backend/src/constants/credit-actions.ts', 'SEEDREAM_55_IMAGE_CREDIT_COST = 18'],
  ['backend/src/services/jimeng-web-client.ts', 'fetchJimengDownloadImageUrl'],
  ['backend/src/services/credits.ts', 'credit_pricing_linglu_image26_sunburst_1k28_2k38_4k48_v1'],
  ['frontend/package.json', '2.5.105'],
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
      'grep -q gpt-image-2.6-sunburst /opt/hongguoduanju/backend/src/constants/linglu-image.ts && echo LINGLU_OK',
      'grep -q fetchJimengDownloadImageUrl /opt/hongguoduanju/backend/src/services/jimeng-web-client.ts && echo JIMENG_OK',
      'grep -q Image.2.6.Sunburst /opt/hongguoduanju/frontend/dist/_nuxt/*.js | head -1 | grep -q . && echo FE_OK || grep -q image-2.6-sunburst /opt/hongguoduanju/frontend/dist/_nuxt/*.js | head -1',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'c=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'rows=c.execute("SELECT action,cost FROM credit_pricing WHERE action LIKE \'image.generate.linglu.image25%\' OR action=\'image.generate.seedream55\' ORDER BY action").fetchall()',
      'print("pricing", rows)',
      'm={a:int(cost) for a,cost in rows}',
      'assert m.get("image.generate.linglu.image25")==28, m',
      'assert m.get("image.generate.linglu.image25.2k")==38, m',
      'assert m.get("image.generate.linglu.image25.4k")==48, m',
      'assert m.get("image.generate.seedream55")==18, m',
      'print("PRICING_OK")',
      'PY',
      'grep -q 2.5.105 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> Image 2.6 Sunburst + Seedream18 + 无水印 2.5.105 已发布')
