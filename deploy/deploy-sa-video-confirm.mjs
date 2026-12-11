/**
 * 剧本助手出视频二次确认（模型/画幅/分辨率，无价格）。frontend 2.5.173。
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

const prefs = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant-video-prefs.ts'), 'utf8')
const fe = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
if (!prefs.includes('getScriptAssistantVideoGeneratePrefs') || !prefs.includes('normalizeScriptAssistantVideoOverrides')) {
  console.error('校验失败: video-prefs')
  process.exit(1)
}
if (!fe.includes('sa-video-confirm') || !fe.includes('submitVideoConfirm') || !fe.includes('video_overrides')) {
  console.error('校验失败: frontend confirm UI')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.173"')) {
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
      'test -f /opt/hongguoduanju/backend/src/services/script-assistant-video-prefs.ts',
      'grep -q "video_generate" /opt/hongguoduanju/backend/src/services/script-assistant.ts',
      'grep -q "videoOverrides" /opt/hongguoduanju/backend/src/routes/script-assistant.ts',
      'grep -q \'appVersion:"2.5.173"\' /opt/hongguoduanju/frontend/dist/index.html',
      'test -d /opt/hongguoduanju/frontend/dist/wedding-showcase && echo WEDDING_KEPT',
      'test -d /opt/hongguoduanju/data/static && echo DATA_STATIC_OK',
      'for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -sf http://127.0.0.1:5679/api/v1/health && break; sleep 2; done',
      'systemctl is-active hongguoduanju',
      'echo SA_VIDEO_CONFIRM_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 剧本助手出视频二次确认已上线 · 2.5.173 · 未上传数据库')
