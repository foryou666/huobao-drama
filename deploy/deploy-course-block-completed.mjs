/**
 * 实战营：指定学员点开已完成课 → 提示「已完成」
 * 写入手机号 18037708271 并上线前后端
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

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

const phone = '18037708271'
const be = fs.readFileSync(path.join(root, 'backend/src/services/course-completed-block-settings.ts'), 'utf8')
if (!be.includes('userBlocksCompletedCourseDays') || !be.includes('comic_course_block_completed_days_v1')) {
  console.error('course-completed-block-settings 未就绪')
  process.exit(1)
}
const fe = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
if (!fe.includes('blockCompletedDays') || !fe.includes("showToast('已完成')")) {
  console.error('frontend course/index.vue 未就绪')
  process.exit(1)
}

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const seedCmd = [
  'set -e',
  `grep -q userBlocksCompletedCourseDays ${APP}/backend/src/services/course-completed-block-settings.ts && echo BE_OK`,
  `grep -q block_completed_days ${APP}/backend/src/services/comic-course.ts && echo BE2_OK`,
  `grep -Rql blockCompletedDays ${APP}/frontend/dist && echo FE_OK`,
  'systemctl is-active hongguoduanju',
  `cd ${APP}/backend && npx --yes tsx -e "import { addCourseCompletedBlockPhone, getCourseCompletedBlockSettings } from './src/services/course-completed-block-settings.ts'; const s = addCourseCompletedBlockPhone('${phone}'); console.log('SEED_OK', JSON.stringify(s)); console.log('HAS', getCourseCompletedBlockSettings().phones.includes('${phone}'))"`,
].join('\n')

console.log('\n==> 校验并写入手机号')
await new Promise((resolve, reject) => {
  const conn = new Client()
  conn
    .on('ready', () => {
      conn.exec(seedCmd, (err, stream) => {
        if (err) {
          conn.end()
          return reject(err)
        }
        let out = ''
        stream.on('data', (d) => {
          const s = d.toString()
          out += s
          process.stdout.write(s)
        })
        stream.stderr.on('data', (d) => process.stderr.write(d))
        stream.on('close', (code) => {
          conn.end()
          if (code !== 0) return reject(new Error(`seed exit ${code}`))
          if (!out.includes('SEED_OK') || !out.includes('HAS true')) {
            return reject(new Error('手机号写入校验失败'))
          }
          resolve()
        })
      })
    })
    .on('error', reject)
    .connect({
      host: process.env.DEPLOY_SSH_HOST,
      port: +(process.env.DEPLOY_SSH_PORT || 22),
      username: process.env.DEPLOY_SSH_USER || 'root',
      password: process.env.DEPLOY_SSH_PASSWORD,
      readyTimeout: 60000,
    })
})

console.log('\nDONE: 18037708271 已加入「已完成课点开提示」名单，可拉入实战营团队')
