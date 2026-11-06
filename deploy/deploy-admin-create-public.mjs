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

const src = fs.readFileSync(path.join(root, 'backend/src/routes/users.ts'), 'utf8')
if (!src.includes("body.access_tier === 'full' ? 'full' : 'public'") && !src.includes("access_tier === 'full' ? 'full' : 'public'")) {
  if (!src.includes("role === 'admin' || body.access_tier === 'full'")) {
    console.error('users.ts 未包含新建用户 public 默认，中止')
    process.exit(1)
  }
}

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('exit ' + code))))
  })
}

await run(['sync-backend-src'])
await run(['exec', "grep -n \"accessTier: role === 'admin'\" /opt/hongguoduanju/backend/src/routes/users.ts && systemctl is-active hongguoduanju"])
console.log('OK: admin create users default public')
