/**
 * 用户管理：管理员「登录该用户」代登能力上线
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

const beUsers = fs.readFileSync(path.join(root, 'backend/src/routes/users.ts'), 'utf8')
if (!beUsers.includes('/:id/impersonate') || !beUsers.includes('user.impersonate')) {
  console.error('backend users.ts impersonate 未就绪')
  process.exit(1)
}
const beAuth = fs.readFileSync(path.join(root, 'backend/src/routes/auth.ts'), 'utf8')
if (!beAuth.includes('buildAuthUserPayload')) {
  console.error('backend auth.ts buildAuthUserPayload 未就绪')
  process.exit(1)
}
const feSettings = fs.readFileSync(path.join(root, 'frontend/app/pages/settings.vue'), 'utf8')
if (!feSettings.includes('登录该用户') || !feSettings.includes('loginAsUser')) {
  console.error('frontend settings.vue 未就绪')
  process.exit(1)
}
const feAuth = fs.readFileSync(path.join(root, 'frontend/app/composables/useAuth.ts'), 'utf8')
if (!feAuth.includes('impersonateUser') || !feAuth.includes('exitImpersonation')) {
  console.error('frontend useAuth.ts 未就绪')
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
  `grep -q '/:id/impersonate' ${APP}/backend/src/routes/users.ts && echo BE_OK`,
  `grep -q buildAuthUserPayload ${APP}/backend/src/routes/auth.ts && echo BE2_OK`,
  `grep -Rql '登录该用户' ${APP}/frontend/dist && echo FE_OK`,
  `grep -Rql exitImpersonation ${APP}/frontend/dist && echo FE2_OK`,
  'systemctl is-active hongguoduanju',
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

console.log('\nDONE: 用户管理已支持「登录该用户」')
