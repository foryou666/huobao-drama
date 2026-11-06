/** 生成视频(新)：输入框记忆改为可选，默认刷新清空 */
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

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/videos/studio.vue'), 'utf8')
if (!page.includes('输入框记忆') || !page.includes('persist-draft="promptMemoryEnabled"')) {
  console.error('studio.vue 输入框记忆未就绪')
  process.exit(1)
}
if (!fs.existsSync(path.join(root, 'frontend/app/utils/studio-prompt-memory.js'))) {
  console.error('缺少 studio-prompt-memory.js')
  process.exit(1)
}

await new Promise((resolve, reject) => {
  console.log('\n==> sync-frontend')
  const child = spawn(process.execPath, ['remote.mjs', 'sync-frontend'], {
    cwd: deployDir,
    stdio: 'inherit',
    env: process.env,
  })
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
})
console.log('\n==> 生成视频(新) 输入框记忆已部署')
