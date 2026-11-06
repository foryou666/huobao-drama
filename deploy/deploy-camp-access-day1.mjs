/** 实训营仅团队成员可见；11月1日起开通账号第1天须交作业 */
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

const course = fs.readFileSync(path.join(root, 'backend/src/services/comic-course.ts'), 'utf8')
const routes = fs.readFileSync(path.join(root, 'backend/src/routes/comic-course.ts'), 'utf8')
const auth = fs.readFileSync(path.join(root, 'backend/src/routes/auth.ts'), 'utf8')
const layout = fs.readFileSync(path.join(root, 'frontend/app/layouts/default.vue'), 'utf8')
const mw = fs.readFileSync(path.join(root, 'frontend/app/middleware/auth.global.ts'), 'utf8')
const checks = [
  [course.includes('userCanAccessComicCourse'), '缺少团队可见判断'],
  [course.includes('DAY1_HOMEWORK_REQUIRED_FROM_ISO'), '缺少第1天作业门槛'],
  [course.includes('userMustCompleteDay1'), '缺少第1天必须完成判断'],
  [routes.includes('实训营内容仅对实训营团队成员开放'), '课程路由未加团队门禁'],
  [auth.includes('can_access_camp_course'), '登录态未带实训营可见标记'],
  [layout.includes('canAccessCampCourse'), '导航未按团队隐藏实战营'],
  [mw.includes("to.path === '/course'"), '路由中间件未拦截课表页'],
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
console.log('\n==> 已部署：实训营仅团队可见，11月1日起开通账号第1天须交作业')
