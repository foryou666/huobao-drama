/**
 * 活动通道暂停 S 2.5 按条。价格异动仍提醒。frontend 2.5.161。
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
const monitor = fs.readFileSync(path.join(root, 'backend/src/services/linglu-price-monitor.ts'), 'utf8')
for (const [label, ok] of [
  ['shelved list', linglu.includes('LINGLU_SHELVED_VIDEO_MODELS') && linglu.includes('LINGLU_VIDEO_MODELS.SEEDANCE_2_5,')],
  ['not in enabled block after flash', !/SEEDANCE_2_5_FLASH,\s*\n\s*LINGLU_VIDEO_MODELS\.SEEDANCE_2_5,/.test(linglu)],
  ['baseline 720p 7.5', linglu.includes("'720p': 7.5")],
  ['policy dropped sale choice', !policy.includes("label: 'S 2.5 按条'")],
  ['price watch kept', monitor.includes('...LINGLU_SHELVED_VIDEO_MODELS')],
  ['version 2.5.161', fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.161"')],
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
      'grep -q LINGLU_SHELVED_VIDEO_MODELS /opt/hongguoduanju/backend/src/constants/linglu.ts',
      'grep -q LINGLU_SHELVED_VIDEO_MODELS /opt/hongguoduanju/backend/src/services/linglu-price-monitor.ts',
      '! grep -q "LINGLU_VIDEO_MODELS.SEEDANCE_2_5," /opt/hongguoduanju/backend/src/constants/special-offer-policy.ts',
      'grep -q \'appVersion:"2.5.161"\' /opt/hongguoduanju/frontend/dist/index.html',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo SHELVE_S25_PER_VIDEO_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> S 2.5 按条已暂停售卖 · 价格变动仍提醒 · 2.5.161 · 未上传数据库')
