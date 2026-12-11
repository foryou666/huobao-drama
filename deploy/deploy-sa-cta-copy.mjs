/**
 * 剧本助手 CTA：统一「要不要直接生成视频」，去掉本站/外站说法。frontend 2.5.165。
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

const grammar = fs.readFileSync(path.join(root, 'backend/src/constants/script-assistant-shot-grammar.ts'), 'utf8')
const sa = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant.ts'), 'utf8')
if (!grammar.includes('要不要直接生成视频') || grammar.includes('是否要在本站')) {
  console.error('校验失败: shot-grammar CTA')
  process.exit(1)
}
if (!sa.includes('要不要直接生成视频') || !sa.includes("replace(/本站/g, '')")) {
  console.error('校验失败: script-assistant scrub')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.165"')) {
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
      'grep -q "要不要直接生成视频" /opt/hongguoduanju/backend/src/constants/script-assistant-shot-grammar.ts',
      '! grep -q "是否要在本站直接生成视频" /opt/hongguoduanju/backend/src/constants/script-assistant-shot-grammar.ts',
      'grep -q \'appVersion:"2.5.165"\' /opt/hongguoduanju/frontend/dist/index.html',
      'test -d /opt/hongguoduanju/frontend/dist/wedding-showcase && echo WEDDING_KEPT',
      'test -d /opt/hongguoduanju/data/static && echo DATA_STATIC_OK',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo SA_CTA_COPY_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 剧本助手 CTA 文案已更新 · 2.5.165 · 未上传数据库')
