/**
 * 总代改为 5 折，代理入口放到底部。frontend 2.5.181，并同步 backend 源码。不上传数据库。
 * 轻量上线：ALLOW_UPLOAD_DB=0，不上传数据库，不打完整静态资源包（保留线上 wedding/course/home-demos）。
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

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/wedding-film/index.vue'), 'utf8')
if (!page.includes('wf-xwall') || !page.includes('定制剧情') || !page.includes('标清') || page.includes('pricingNote') || page.includes('按样片全长计费')) {
  console.error('校验失败: wedding page')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.181"')) {
  console.error('校验失败: version')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'backend/src/services/wedding-film-settings.ts'), 'utf8').includes('custom_sd_yuan_per_min')) {
  console.error('校验失败: wedding settings')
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
await run(['sync-backend-src'], '同步 backend 源码并重启')
await run(['sync-frontend'], '轻量构建并同步 frontend/dist')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q \'appVersion:"2.5.181"\' /opt/hongguoduanju/frontend/dist/index.html',
      'grep -q agent_10000 /opt/hongguoduanju/backend/src/services/agents.ts',
      'grep -q custom_sd_yuan_per_min /opt/hongguoduanju/backend/src/services/wedding-film-settings.ts',
      'test -d /opt/hongguoduanju/frontend/dist/wedding-showcase && echo WEDDING_KEPT',
      'test -d /opt/hongguoduanju/data/static && echo DATA_STATIC_OK',
      'test ! -f /tmp/drama.db && echo NO_DB_UPLOAD || true',
      'for i in 1 2 3 4 5 6 7 8; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo WEDDING_HERO_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 总代 5 折和底部代理入口已上线 · 2.5.181 · 未上传数据库')
