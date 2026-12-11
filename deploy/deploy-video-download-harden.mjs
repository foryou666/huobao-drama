/**
 * 灵鹿成片落盘加固：curl --http1.1 优先 + 失败异步补拉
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

const storage = fs.readFileSync(path.join(root, 'backend/src/utils/storage.ts'), 'utf8')
if (!storage.includes('--http1.1') || !storage.includes('preferCurl')) {
  console.error('storage 加固未就绪')
  process.exit(1)
}
const vg = fs.readFileSync(path.join(root, 'backend/src/services/video-generation.ts'), 'utf8')
if (!vg.includes('scheduleLocalVideoBackfill')) {
  console.error('video-generation 补拉未就绪')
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

await run(['sync-backend-src'], '同步 backend + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "--http1.1" /opt/hongguoduanju/backend/src/utils/storage.ts && echo CURL_HTTP11_OK',
      'grep -q scheduleLocalVideoBackfill /opt/hongguoduanju/backend/src/services/video-generation.ts && echo BACKFILL_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 视频落盘加固已发布')
