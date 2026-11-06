/**
 * 实战营课表 32 天：D3 拆分 + D8 分镜衔接；迁移提交；同步 backend/frontend。
 * frontend 2.5.74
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
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const cur = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
if (!cur.includes("COMIC_COURSE_TITLE = '32天漫剧实战营'") || !cur.includes('d8_vid_tail_a')) {
  console.error('课表未就绪（需 32 天 + D8 衔接），中止')
  process.exit(1)
}
if (!cur.includes('day(32,')) {
  console.error('缺少 day(32)，中止')
  process.exit(1)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8'))
if (pkg.version !== '2.5.74') {
  console.error('frontend version 不是 2.5.74')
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

function runNode(script, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, [script], {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

await run(['sync-backend-src'], '同步 backend/src + 重启')
await runNode('deploy/_migrate-course-submissions-32d.mjs', '迁移学员提交 day 映射')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q "32天漫剧实战营" /opt/hongguoduanju/backend/src/data/comic-course-curriculum.ts',
      'grep -q d8_vid_tail_a /opt/hongguoduanju/backend/src/data/comic-course-curriculum.ts',
      'grep -q "day(32," /opt/hongguoduanju/backend/src/data/comic-course-curriculum.ts',
      'grep -q 2.5.74 /opt/hongguoduanju/frontend/package.json || grep -q 2.5.74 /opt/hongguoduanju/frontend/dist/index.html',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 实战营 32 天课表 2.5.74 已发布')
