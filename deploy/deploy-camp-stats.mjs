/** 后台设置：训练营按日生图/生视频/积分消耗/余额 */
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

const svc = fs.readFileSync(path.join(root, 'backend/src/services/camp-team-stats.ts'), 'utf8')
const routes = fs.readFileSync(path.join(root, 'backend/src/routes/comic-course.ts'), 'utf8')
const settings = fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8')
if (!svc.includes('getCampTeamDayStats') || !svc.includes('getCampTeamRangeStats')) {
  console.error('camp-team-stats 未就绪')
  process.exit(1)
}
if (!routes.includes('/admin/camp-stats')) {
  console.error('camp-stats 路由未就绪')
  process.exit(1)
}
if (!settings.includes('camp-stats') || !settings.includes('AdminCampStatsPanel')) {
  console.error('设置页未挂训练营用量')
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
console.log('\n==> 训练营用量（后台设置）已部署')
