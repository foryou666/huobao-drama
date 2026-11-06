/** 积分明细不展示上游 wan3.0-video */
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

const credits = fs.readFileSync(path.join(root, 'backend/src/services/credits.ts'), 'utf8')
const blobdraw = fs.readFileSync(path.join(root, 'backend/src/constants/blobdraw.ts'), 'utf8')
const index = fs.readFileSync(path.join(root, 'backend/src/index.ts'), 'utf8')
if (!blobdraw.includes('publicizeUpstreamModelCopy')) {
  console.error('blobdraw 脱敏未就绪')
  process.exit(1)
}
if (!credits.includes('applyBlobdrawWan30PublicLabelMigration') || !credits.includes('publicizeUpstreamModelCopy')) {
  console.error('credits 脱敏未就绪')
  process.exit(1)
}
if (!index.includes('applyBlobdrawWan30PublicLabelMigration')) {
  console.error('启动迁移未挂上')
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
console.log('\n==> 积分明细已隐藏 wan3.0-video')
