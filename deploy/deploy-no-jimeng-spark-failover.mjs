/**
 * 禁用通道4→通道10自动 failover；积分不足仅在通道4启用号内改分。
 * ALLOW_UPLOAD_DB=0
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

const videoGen = fs.readFileSync(path.join(root, 'backend/src/services/video-generation.ts'), 'utf8')
if (!videoGen.includes('jimeng-failover-spark-hub-disabled')) {
  console.error('video-generation.ts 未禁用 failover')
  process.exit(1)
}
const jimengVideo = fs.readFileSync(path.join(root, 'backend/src/services/jimeng-web-video.ts'), 'utf8')
if (jimengVideo.includes('tryFailoverJimengToSparkHub') || jimengVideo.includes('jimeng-credit-preempt-spark-hub')) {
  console.error('jimeng-web-video.ts 仍含 spark failover 调用')
  process.exit(1)
}
if (!jimengVideo.includes('jimeng-credit-rebind-channel4')) {
  console.error('jimeng-web-video.ts 缺少通道4改分逻辑')
  process.exit(1)
}
const bind = fs.readFileSync(path.join(root, 'backend/src/services/jimeng-session-binding.ts'), 'utf8')
if (!bind.includes('session-no-credit-reassign')) {
  console.error('binding 未改为通道4内改分')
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
await run(
  [
    'exec',
    [
      'set -e',
      'cd /opt/hongguoduanju/backend',
      'grep -q jimeng-failover-spark-hub-disabled src/services/video-generation.ts && echo FAILOVER_DISABLED_OK',
      'grep -q jimeng-credit-rebind-channel4 src/services/jimeng-web-video.ts && echo REBIND_OK',
      'grep -q session-no-credit-reassign src/services/jimeng-session-binding.ts && echo BIND_REASSIGN_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验代码已上线',
)

console.log('\n==> 已禁用通道4→通道10自动切换')