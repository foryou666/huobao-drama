/**
 * 第8天起：每天5条视频（4×15s + 1×30s）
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

const cur = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
if (!cur.includes("key: 'd8_vid_outdoor_long'") || !cur.includes('d.day >= 8 ? 5')) {
  console.error('课表未就绪（缺 30s 长镜或 minVideos=5），中止')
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
await run(['sync-frontend'], '同步 frontend')
await run(
  [
    'exec',
    [
      'set -e',
      'F=/opt/hongguoduanju/backend/src/data/comic-course-curriculum.ts',
      'grep -q d8_vid_outdoor_long "$F" && echo D8_LONG30_OK',
      'grep -q "day >= 8 ? 5" "$F" && echo MIN5_OK',
      'grep -c "durationSec: 30" "$F" | awk \'{ if($1>=25) print "LONG30_COUNT_OK "$1; else exit 1 }\'',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 第8天起每天5视频（4×15s+1×30s）已发布')
