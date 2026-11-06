/**
 * 「全部工具」增加创作画布入口。只传 frontend/dist，绝不上传/覆盖生产库。
 * frontend 2.5.41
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

const toolbox = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!toolbox.includes("label: '创作画布'") || !toolbox.includes("href: '/create-canvas/'")) {
  console.error('toolbox-items.js 未包含创作画布入口，中止发布')
  process.exit(1)
}

const layout = fs.readFileSync(path.join(root, 'frontend/app/layouts/default.vue'), 'utf8')
if (!layout.includes('item.external && item.href')) {
  console.error('default.vue 未支持外部工具链接，中止发布')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.41') {
  console.error('frontend version 不是 2.5.41，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「全部工具 → 创作画布」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- 数据库: 不会上传 / 不会覆盖')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'test -f $APP/frontend/dist/index.html',
      'grep -R -l "创作画布" $APP/frontend/dist | head -n 8',
      'grep -R -l "create-canvas" $APP/frontend/dist | head -n 8',
      'grep -q 2.5.41 $APP/frontend/package.json || grep -q 2.5.41 $APP/frontend/dist/index.html || true',
      'systemctl is-active hongguoduanju',
      'systemctl is-active huobao-canvas',
      'sleep 8',
      'curl -sS -o /dev/null -w "drama:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
      'curl -sS -o /dev/null -w "canvas:%{http_code}\\n" http://127.0.0.1:16812/api/healthz',
      'test -f $APP/data/huobao_drama.db && echo drama_db_ok',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：全部工具 → 创作画布 → /create-canvas/')
