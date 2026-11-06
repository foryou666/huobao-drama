/** 全部工具隐藏价格表 */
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

const src = fs.readFileSync(path.join(root, 'frontend/app/constants/toolbox-items.js'), 'utf8')
if (!src.includes('TOOLBOX_SHOW_PRICING = false')) {
  console.error('toolbox-items 未关闭价格表')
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
console.log('\n==> 全部工具已隐藏价格表')
