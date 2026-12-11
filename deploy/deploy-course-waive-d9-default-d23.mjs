/**
 * 18037708271：第9天跳过（不锁补课），默认打开第23天
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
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
  `grep -q userWaivedCourseDays ${APP}/backend/src/services/course-completed-block-settings.ts && echo BE_OK`,
  `grep -q preferred_day ${APP}/backend/src/services/comic-course.ts && echo BE2_OK`,
  'systemctl is-active hongguoduanju',
  `cd ${APP}/backend && npx --yes tsx -e ${JSON.stringify(`
import { eq } from 'drizzle-orm'
import { db, schema } from './src/db/index.ts'
import { getCourseOverview } from './src/services/comic-course.ts'
import { upsertCourseStudentOverride, getCourseStudentOverride } from './src/services/course-completed-block-settings.ts'
const phone = '${phone}'
const settings = upsertCourseStudentOverride(phone, {
  block_completed: true,
  waive_days: [9],
  default_day: 23,
})
console.log('SEED_OK', JSON.stringify(getCourseStudentOverride(phone)))
const [u] = db.select().from(schema.users).where(eq(schema.users.username, phone)).all()
if (!u) { console.log('USER_MISSING'); process.exit(0) }
const ov = getCourseOverview(u.id)
const incomplete = (ov.days || []).filter((d) => d.unlocked !== false && d.can_submit !== false && !d.is_future && !d.progress?.complete).map((d) => d.day)
console.log('VERIFY', JSON.stringify({
  preferred_day: ov.preferred_day,
  waived_days: ov.waived_days,
  incomplete_open_days: incomplete,
  day9_complete: !!(ov.days || []).find((d) => d.day === 9)?.progress?.complete,
  day23_unlocked: !!(ov.days || []).find((d) => d.day === 23 && d.unlocked !== false && d.can_submit !== false),
  focus: incomplete[0] || ov.preferred_day,
}))
`.trim())}`,
].join('\n')

console.log('\n==> 写入覆盖并校验')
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
          if (code !== 0) return reject(new Error('seed exit ' + code))
          if (!out.includes('SEED_OK') || !out.includes('"default_day":23')) {
            return reject(new Error('覆盖写入校验失败'))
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

console.log('\nDONE: 第9天已跳过，默认打开第23天')
