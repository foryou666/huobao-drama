/** 复刻改挂 MiniMax-H3（wan3.0 上游已下架） */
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

const vr = fs.readFileSync(path.join(root, 'backend/src/services/viral-remake.ts'), 'utf8')
const adapter = fs.readFileSync(path.join(root, 'backend/src/services/adapters/blobdraw-video.ts'), 'utf8')
const checks = [
  [vr.includes('MINIMAX_H3') && vr.includes("REMAKE_RESOLUTION = '768p'"), '复刻未改挂 MiniMax-H3'],
  [adapter.includes('matchStoredBlobdrawModel'), '未同步上游型号别名'],
]
for (const [ok, msg] of checks) {
  if (!ok) {
    console.error(msg)
    process.exit(1)
  }
}

await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['remote.mjs', 'sync-backend-src'], {
    cwd: deployDir,
    stdio: 'inherit',
    env: process.env,
  })
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
})
console.log('\n==> 已部署：复刻改走 MiniMax-H3')
