/**
 * 上线企业微短剧频道。仅管理员可见。
 * 轻量前端：不重打线上已有的 wedding / course / home-demos。
 * 样片目录只在线上还没有时上传一次。
 * 不上传、不覆盖线上数据库。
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

const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

function mustInclude(rel, text) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!src.includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止发布`)
    process.exit(1)
  }
}

function mustExclude(rel, text) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (src.includes(text)) {
    console.error(`${rel} 仍包含 ${text}，中止发布`)
    process.exit(1)
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.159') {
  console.error('frontend version 不是 2.5.159')
  process.exit(1)
}

mustInclude('frontend/app/middleware/auth.global.ts', "to.path === '/enterprise-promo'")
mustInclude('frontend/app/pages/index.vue', "label: '企业微短剧'")
mustInclude('frontend/app/pages/index.vue', '挑一条现成片子，换上你的店名和产品')
mustInclude('frontend/app/pages/enterprise-promo/index.vue', '换上你的店')
mustInclude('frontend/app/pages/enterprise-promo/index.vue', '用这条当参考')
mustInclude('frontend/app/pages/enterprise-promo/index.vue', '看看一条片子怎么做出来')
mustInclude('frontend/app/constants/enterprise-showcase.js', '短剧一集')
mustInclude('frontend/app/constants/enterprise-promo-cases.js', '你们做电商还赚米吗')
mustInclude('frontend/app/constants/enterprise-promo-cases.js', '全世界只有我会做珍珠棉')
mustInclude('frontend/app/pages/enterprise-promo/index.vue', '从样片开始')
mustInclude('frontend/app/pages/enterprise-promo/index.vue', 'ep-colup')
mustInclude('frontend/app/constants/enterprise-promo-scripts.js', '看不起这门生意')
mustExclude('frontend/app/pages/index.vue', "label: '形象成片'")
mustInclude('frontend/app/constants/home-tool-tiles.js', "label: '全球发行'")
mustInclude('frontend/app/pages/distribution/index.vue', '全球发行')
mustExclude('frontend/app/layouts/default.vue', '企业日更')
mustExclude('frontend/app/layouts/default.vue', '发行中心')
mustExclude('frontend/app/constants/toolbox-items.js', 'enterprise-promo')
mustExclude('frontend/app/constants/home-tool-tiles.js', '发行中心')

process.env.ALLOW_UPLOAD_DB = '0'
delete process.env.FRONTEND_FULL
delete process.env.FRONTEND_SYNC_MODE
process.env.SKIP_HEAVY_PUBLIC = '1'
process.env.INCLUDE_NEW_SHOWCASE = '1'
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

await run(['sync-frontend'], 'build + upload frontend dist + restart')
console.log('enterprise promo live for admins, database not uploaded')
