/** 后台开户：到期时间 + 身份证照片 + 到期禁登 */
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

const users = fs.readFileSync(path.join(root, 'backend/src/routes/users.ts'), 'utf8')
if (!users.includes('membershipExpiresAt') || !users.includes('id-card-image')) {
  console.error('users 路由未就绪')
  process.exit(1)
}
const auth = fs.readFileSync(path.join(root, 'backend/src/routes/auth.ts'), 'utf8')
if (!auth.includes('已到有效期')) {
  console.error('登录拦截未就绪')
  process.exit(1)
}
const settings = fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8')
if (!settings.includes('到期时间') || !settings.includes('openExpiryDialog')) {
  console.error('设置页未就绪')
  process.exit(1)
}

function run(cmd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', cmd], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

await run('sync-backend-src')
await run('sync-frontend')
console.log('\n==> 学员有效期 / 身份证照片已部署')
