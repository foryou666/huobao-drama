/**
 * 实战营：全员「已完成课点开提示已完成、不可再进」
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

const be = fs.readFileSync(path.join(root, 'backend/src/services/course-completed-block-settings.ts'), 'utf8')
if (!be.includes('全员默认开启') || !be.includes('block_completed === false')) {
  console.error('course-completed-block-settings 未改为全员默认')
  process.exit(1)
}
const be2 = fs.readFileSync(path.join(root, 'backend/src/services/comic-course.ts'), 'utf8')
if (!be2.includes('全员（非讲师）')) {
  console.error('comic-course.ts 注释未更新')
  process.exit(1)
}
const fe = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
if (!fe.includes('全员（非讲师）') || !fe.includes("showToast('已完成')")) {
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
const verifyCmd = [
  'set -e',
  `grep -q '全员默认开启' ${APP}/backend/src/services/course-completed-block-settings.ts && echo BE_OK`,
  `grep -q 'block_completed === false' ${APP}/backend/src/services/course-completed-block-settings.ts && echo BE2_OK`,
  `grep -q block_completed_days ${APP}/backend/src/services/comic-course.ts && echo BE3_OK`,
  `grep -Rql blockCompletedDays ${APP}/frontend/dist && echo FE_OK`,
  'systemctl is-active hongguoduanju',
  `cd ${APP}/backend && npx --yes tsx -e "import { userBlocksCompletedCourseDays } from './src/services/course-completed-block-settings.ts'; console.log('VERIFY', JSON.stringify({ any: userBlocksCompletedCourseDays('13900000000'), known: userBlocksCompletedCourseDays('18037708271'), empty: userBlocksCompletedCourseDays('') }))"`,
].join('\n')

console.log('\n==> 校验')
await new Promise((resolve, reject) => {
  const conn = new Client()
  conn
    .on('ready', () => {
      conn.exec(verifyCmd, (err, stream) => {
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
          if (code !== 0) return reject(new Error(`verify exit ${code}`))
          if (!out.includes('BE_OK') || !out.includes('FE_OK') || !out.includes('active')) {
            return reject(new Error('上线校验失败'))
          }
          if (!out.includes('"any":true') || !out.includes('"known":true')) {
            return reject(new Error('全员 block 校验失败'))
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

console.log('\nDONE: 实战营已完成课全员不可再进')
