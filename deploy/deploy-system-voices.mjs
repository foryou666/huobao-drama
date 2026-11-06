/**
 * 部署系统音色：同步 backend/frontend + 播种系统音色
 *   node deploy/deploy-system-voices.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const deployDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

function run(args, label) {
  console.log(`\n==> ${label}`)
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

console.log('\n==> 播种系统音色')
await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['seed-system-voices.mjs'], {
    cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
  })
  child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seed exit ${code}`))))
})

console.log('\n全部完成：系统音色已对所有用户可见')
