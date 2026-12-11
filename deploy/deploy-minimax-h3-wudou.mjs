/**
 * 活动通道 minimax-h3 wudou · 一口价 150 积分/条。frontend 2.5.160。
 * 轻量上线：ALLOW_UPLOAD_DB=0，不上传数据库，不打完整静态资源包。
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

const linglu = fs.readFileSync(path.join(root, 'backend/src/constants/linglu.ts'), 'utf8')
const policy = fs.readFileSync(path.join(root, 'backend/src/constants/special-offer-policy.ts'), 'utf8')
for (const [label, ok] of [
  ['model id', linglu.includes("MINIMAX_H3_WUDOU: 'minimax-h3-wudou'")],
  ['user credits 150', linglu.includes('LINGLU_MINIMAX_H3_WUDOU_USER_CREDITS = 150')],
  ['label', /label:\s*'minimax-h3 wudou'/.test(linglu)],
  ['policy choice', policy.includes('minimax-h3 wudou')],
  ['auto append', policy.includes('LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU')],
  ['version 2.5.160', fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.160"')],
]) {
  if (!ok) {
    console.error(`校验失败: ${label}`)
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
await run(['sync-frontend'], '轻量构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "minimax-h3-wudou" /opt/hongguoduanju/backend/src/constants/linglu.ts',
      'grep -q "LINGLU_MINIMAX_H3_WUDOU_USER_CREDITS = 150" /opt/hongguoduanju/backend/src/constants/linglu.ts',
      "grep -q \"label: 'minimax-h3 wudou'\" /opt/hongguoduanju/backend/src/constants/linglu.ts",
      'grep -q "LINGLU_VIDEO_MODELS.MINIMAX_H3_WUDOU" /opt/hongguoduanju/backend/src/constants/special-offer-policy.ts',
      'test ! -f /tmp/hongguoduanju-db-upload.sqlite || echo "unexpected db upload marker"',
      'grep -q \'appVersion:"2.5.160"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo MINIMAX_H3_WUDOU_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> minimax-h3 wudou 150积分/条已发布 · 2.5.160 · 未上传数据库')
