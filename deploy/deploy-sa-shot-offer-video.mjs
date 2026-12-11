/**
 * 剧本助手：正反打提示词骨架 + 一键出视频 + max 32k。frontend 2.5.164。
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

const sa = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant.ts'), 'utf8')
const grammar = fs.readFileSync(path.join(root, 'backend/src/constants/script-assistant-shot-grammar.ts'), 'utf8')
const apimart = fs.readFileSync(path.join(root, 'backend/src/constants/apimart-chat.ts'), 'utf8')
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
if (!sa.includes('SCRIPT_ASSISTANT_SHOT_GRAMMAR') || !sa.includes('offer_generate_video')) {
  console.error('校验失败: script-assistant')
  process.exit(1)
}
if (!grammar.includes('谁说话切谁') || /王斌/.test(grammar)) {
  console.error('校验失败: shot-grammar')
  process.exit(1)
}
if (!/APIMART_CHAT_MAX_OUTPUT_TOKENS\s*=\s*32_?768/.test(apimart)) {
  console.error('校验失败: max_tokens')
  process.exit(1)
}
if (!page.includes('confirmGenerateVideo') || !page.includes('用上面的提示词生成视频')) {
  console.error('校验失败: 前端按钮')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.164"')) {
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
console.log('- FRONTEND_FULL =', process.env.FRONTEND_FULL)
await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '轻量构建并同步 frontend/dist')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q SCRIPT_ASSISTANT_SHOT_GRAMMAR /opt/hongguoduanju/backend/src/services/script-assistant.ts',
      'test -f /opt/hongguoduanju/backend/src/constants/script-assistant-shot-grammar.ts',
      'grep -qE "32_768|32768" /opt/hongguoduanju/backend/src/constants/apimart-chat.ts',
      'grep -q \'appVersion:"2.5.164"\' /opt/hongguoduanju/frontend/dist/index.html',
      'test -d /opt/hongguoduanju/frontend/dist/wedding-showcase && echo WEDDING_KEPT',
      'test -d /opt/hongguoduanju/frontend/dist/course && echo COURSE_KEPT',
      'test -d /opt/hongguoduanju/data/static && echo DATA_STATIC_OK',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo SA_SHOT_OFFER_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 剧本助手出片骨架 + 一键出视频已发布 · 2.5.164 · 未上传数据库 · 未覆盖线上大静态目录')
