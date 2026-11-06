/** 旁白配音按秒扣积分（0.3 元/秒等值，不对用户展示） */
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

const actions = fs.readFileSync(path.join(root, 'backend/src/constants/credit-actions.ts'), 'utf8')
const helper = fs.readFileSync(path.join(root, 'backend/src/services/tts-credits.ts'), 'utf8')
const rh = fs.readFileSync(path.join(root, 'backend/src/routes/tts-runninghub.ts'), 'utf8')
const catalog = fs.readFileSync(path.join(root, 'backend/src/services/pricing-catalog.ts'), 'utf8')
const checks = [
  [actions.includes("TTS_GENERATE: 'tts.generate'"), '缺少 tts.generate 定价项'],
  [helper.includes('tryChargeTtsGeneration'), '缺少旁白配音扣费辅助'],
  [rh.includes('tryChargeTtsGeneration'), 'RunningHub 配音未扣费'],
  [catalog.includes("'tts.generate'"), '价格表未隐藏旁白配音'],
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

await run('sync-backend-src')
await run('sync-frontend')
console.log('\n==> 已部署：旁白配音按 0.3 元/秒等值积分后台扣除')
