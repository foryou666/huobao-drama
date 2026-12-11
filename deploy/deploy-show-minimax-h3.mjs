/**
 * 活动通道露出 minimax-h3 系列。frontend 2.5.162。
 * 只同步轻量 frontend，不上传数据库，不打静态资源包。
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

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/videos/special.vue'), 'utf8')
const labels = fs.readFileSync(path.join(root, 'frontend/app/utils/seedance-display.js'), 'utf8')
if (!page.includes("id.includes('minimax')")) {
  console.error('校验失败: special.vue 未排除 minimax')
  process.exit(1)
}
if (/'minimax-h3': 'H3'/.test(labels)) {
  console.error('校验失败: 仍把 minimax-h3 显示成 H3')
  process.exit(1)
}
if (!fs.readFileSync(path.join(root, 'frontend/package.json'), 'utf8').includes('"2.5.162"')) {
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

await run(['sync-frontend'], '轻量构建并同步 frontend/dist')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q \'appVersion:"2.5.162"\' /opt/hongguoduanju/frontend/dist/index.html',
      'echo SHOW_MINIMAX_H3_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 活动通道 minimax-h3 系列已露出 · 2.5.162')
