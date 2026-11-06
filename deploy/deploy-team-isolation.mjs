/**
 * 项目/团队隔离：视频&图片台账、资产库、提示词脱敏、前端缓存按团队
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

const dramaShares = fs.readFileSync(path.join(root, 'backend/src/services/drama-shares.ts'), 'utf8')
if (!dramaShares.includes('listActiveTeamVisibleDramaIds')) {
  console.error('缺少 listActiveTeamVisibleDramaIds')
  process.exit(1)
}
const assets = fs.readFileSync(path.join(root, 'backend/src/routes/assets.ts'), 'utf8')
if (!assets.includes('listActiveTeamVisibleDramaIds')) {
  console.error('assets 未按活跃团队过滤')
  process.exit(1)
}
const redact = fs.readFileSync(path.join(root, 'backend/src/utils/generation-public-redact.ts'), 'utf8')
if (!redact.includes('return true') || redact.includes('isPublicAccessTier')) {
  console.error('脱敏逻辑未改为全量非管理员')
  process.exit(1)
}
const cacheUtil = fs.readFileSync(path.join(root, 'frontend/app/utils/drama-picker-cache.js'), 'utf8')
if (!cacheUtil.includes('clearDramaPickerCaches')) {
  console.error('缺少 drama-picker-cache')
  process.exit(1)
}

process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = process.env.NUXT_IGNORE_LOCK || '1'

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
      shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

await run(['sync-backend-src'], 'upload backend src + restart')
await run(['sync-frontend'], 'build + upload frontend dist + restart')
console.log('team-isolation deployed')
