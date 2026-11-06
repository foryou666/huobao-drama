/**
 * 去掉第4天变现加练，保证原 D3 已完成学员拆分后 D3+D4 均为完成。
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
if (cur.includes('d4_vid_monetize_encore')) {
  console.error('本地仍含 d4_vid_monetize_encore，中止')
  process.exit(1)
}
if (!cur.includes('d.day === 4 ? 3 : 4')) {
  console.error('缺少第4天视频下限例外，中止')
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
      'F=/opt/hongguoduanju/backend/src/data/comic-course-curriculum.ts',
      '! grep -q d4_vid_monetize_encore "$F" && echo NO_ENCORE_OK',
      'grep -q "day === 4 ? 3 : 4" "$F" && echo MIN3_OK',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 第4天已去掉加练，原 D3 完成 = 新 D3+D4 完成')
