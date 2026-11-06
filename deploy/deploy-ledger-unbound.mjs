/**
 * 无项目绑定的视频：本人/管理员在列表中可见。ALLOW_UPLOAD_DB=0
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

const ledger = fs.readFileSync(path.join(root, 'backend/src/services/video-ledger.ts'), 'utf8')
if (!ledger.includes('unboundOwn') || !ledger.includes('无剧本记录不进团队')) {
  console.error('video-ledger 未包含无剧本可见修复，中止')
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
await run(['exec', 'grep -q unboundOwn /opt/hongguoduanju/backend/src/services/video-ledger.ts && echo LEDGER_OK && systemctl is-active hongguoduanju'], '校验')
console.log('\n==> 无项目视频列表可见 已发布')
