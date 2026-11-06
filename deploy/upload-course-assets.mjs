/**
 * 仅上传 frontend/dist/course（需先本地 generate:dist）
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import os from 'os'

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

const courseDist = path.join(root, 'frontend/dist/course')
if (!fs.existsSync(path.join(courseDist, 'day4/ex-single.jpg'))) {
  console.error('缺少 frontend/dist/course/day4，请先 npm run generate:dist')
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

const tmpTar = path.join(os.tmpdir(), `course-assets-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  console.log('\n==> 打包 course')
  const tar = spawn('tar', ['-czf', tmpTar, '-C', path.join(root, 'frontend/dist'), 'course'], {
    stdio: 'inherit',
    shell: false,
  })
  tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar exit ${code}`))))
})

await run(['upload', tmpTar, '/tmp/course-assets.tgz'], '上传 course tar')
fs.unlinkSync(tmpTar)
await run(
  [
    'exec',
    [
      'set -e',
      'mkdir -p /opt/hongguoduanju/frontend/dist',
      'cd /opt/hongguoduanju/frontend/dist && tar -xzf /tmp/course-assets.tgz && rm -f /tmp/course-assets.tgz',
      'test -f /opt/hongguoduanju/frontend/dist/course/day4/ex-single.jpg && echo DAY4_OK',
      'ls /opt/hongguoduanju/frontend/dist/course/day4',
    ].join('\n'),
  ],
  '解压并校验',
)
console.log('\n==> course 示例图已上传')
