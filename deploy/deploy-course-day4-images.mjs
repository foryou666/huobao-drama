/**
 * 修复第4天课程示例图未进 dist（public/course 需显式拷贝）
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

const syncDist = fs.readFileSync(path.join(root, 'frontend/scripts/sync-dist.mjs'), 'utf8')
if (!syncDist.includes("public', 'course'") && !syncDist.includes('Copied course assets')) {
  console.error('sync-dist.mjs 未包含 course 拷贝逻辑')
  process.exit(1)
}

const day4 = path.join(root, 'frontend/public/course/day4')
if (!fs.existsSync(path.join(day4, 'ex-single.jpg'))) {
  console.error('缺少 frontend/public/course/day4/ex-single.jpg')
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

await run(['sync-frontend'], '构建并同步 frontend（含 course 示例图）')
await run(
  [
    'exec',
    [
      'set -e',
      'test -f /opt/hongguoduanju/frontend/dist/course/day4/ex-single.jpg && echo DAY4_SINGLE_OK',
      'ls /opt/hongguoduanju/frontend/dist/course/day4 | wc -l',
      'systemctl is-active hongguoduanju',
    ].join('\n'),
  ],
  '校验线上 day4 图片',
)
console.log('\n==> 第4天课程示例图已发布')
