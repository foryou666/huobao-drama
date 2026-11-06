/** 剧本助手顶栏单行 + 实战营浅色主题 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

const sa = fs.readFileSync(path.join(root, 'frontend/app/pages/script-assistant/index.vue'), 'utf8')
const course = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
const checks = [
  [!sa.includes('拆戏、改词、分镜思路'), '剧本助手介绍文案未去掉'],
  [sa.includes('class="sa-hero"') && sa.includes('sa-hero-actions'), '剧本助手顶栏结构异常'],
  [course.includes('html[data-theme="light"]) .course-page'), '实战营缺少浅色主题覆盖'],
]
for (const [ok, msg] of checks) {
  if (!ok) {
    console.error(msg)
    process.exit(1)
  }
}

function run(cmd) {
  return new Promise((resolve, reject) => {
    console.log('\n==>', cmd)
    const child = spawn(process.execPath, ['remote.mjs', cmd], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

await run('sync-frontend')
console.log('\n==> 已部署：剧本助手单行顶栏、实战营浅色模式')
