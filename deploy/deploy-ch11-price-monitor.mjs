/**
 * 通道11上游纳入 webhook 价格/目录监控。frontend 2.5.168。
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

const monitor = fs.readFileSync(path.join(root, 'backend/src/services/blobdraw-price-monitor.ts'), 'utf8')
if (!monitor.includes('runBlobdrawUpstreamScan') || !monitor.includes('通道11上游模型不可用')) {
  console.error('校验失败: 通道11监控未写好')
  process.exit(1)
}
const worker = fs.readFileSync(path.join(root, 'backend/src/services/linglu-price-monitor.ts'), 'utf8')
if (!worker.includes('runBlobdrawUpstreamScan()')) {
  console.error('校验失败: 定时任务未挂通道11')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.168"')) {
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
      'grep -q runBlobdrawUpstreamScan /opt/hongguoduanju/backend/src/services/linglu-price-monitor.ts',
      'grep -q fetchBlobdrawVideoCatalog /opt/hongguoduanju/backend/src/services/blobdraw-price-monitor.ts',
      'grep -q \'appVersion:"2.5.168"\' /opt/hongguoduanju/frontend/dist/index.html',
      'rm -f /tmp/_probe_iblob_happy.mjs',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo CH11_MONITOR_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 通道11上游监控已发布 · 2.5.168 · 未上传数据库')
