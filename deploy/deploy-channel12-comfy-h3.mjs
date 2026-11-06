/**
 * 通道12 局域网 Comfy MiniMax H3 拉取队列。frontend 2.5.27。ALLOW_UPLOAD_DB=0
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

const constants = fs.readFileSync(path.join(root, 'backend/src/constants/comfy-h3.ts'), 'utf8')
if (!constants.includes("COMFY_H3_PROVIDER = 'comfy_h3'") || !constants.includes('minimax-hailuo-3')) {
  console.error('comfy-h3 常量未就绪，中止')
  process.exit(1)
}

const indexTs = fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8')
if (!indexTs.includes("api.route('/comfy-h3'") || !indexTs.includes('startComfyH3QueueWorker')) {
  console.error('index.ts 未挂载通道12，中止')
  process.exit(1)
}

const nav = fs.readFileSync(path.join(root, 'frontend/app/constants/video-channels.js'), 'utf8')
if (!nav.includes("'/videos/comfy-h3'") || !nav.includes("label: '通道12'")) {
  console.error('导航未列入通道12，中止')
  process.exit(1)
}

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/videos/comfy-h3.vue'), 'utf8')
if (!page.includes('comfy_h3: true') || !page.includes('通道12')) {
  console.error('comfy-h3.vue 未就绪，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.27') {
  console.error('frontend version 不是 2.5.27')
  process.exit(1)
}
if (!constants.includes('COMFY_H3_CREDIT_COST = 1') || !constants.includes('min: 5')) {
  console.error('通道12 未改为 1 积分 / 5–15 秒，中止')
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
  ['upload', path.join(root, 'deploy/comfy-h3-worker.mjs'), '/opt/hongguoduanju/deploy/comfy-h3-worker.mjs'],
  '上传 worker 脚本',
)
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "COMFY_H3_CREDIT_COST = 1" /opt/hongguoduanju/backend/src/constants/comfy-h3.ts && echo COST_OK',
      'grep -q "min: 5" /opt/hongguoduanju/backend/src/constants/comfy-h3.ts && echo DUR_OK',
      'grep -q applyComfyH3OneCreditPricingMigration /opt/hongguoduanju/backend/src/index.ts && echo MIGRATE_OK',
      'grep -q "/videos/comfy-h3" /opt/hongguoduanju/frontend/app/constants/video-channels.js && echo NAV_OK',
      'grep -q 2.5.27 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.27 /opt/hongguoduanju/frontend/dist/index.html',
      'test -f /opt/hongguoduanju/deploy/comfy-h3-worker.mjs && echo WORKER_OK',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do sleep 3; if curl -sf -m 5 http://127.0.0.1:5679/api/v1/health >/dev/null; then echo HEALTH_OK; break; fi; echo wait_$i; done',
      'curl -sS -m 8 -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
      'curl -sS -m 8 -o /dev/null -w "claim:%{http_code}\\n" -X POST http://127.0.0.1:5679/api/v1/comfy-h3/jobs/claim',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道12 2.5.27（1 积分 · 5–15 秒）已发布')
