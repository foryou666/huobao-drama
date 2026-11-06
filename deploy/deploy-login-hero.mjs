/**
 * 同步前端到线上：登录页视频背景。
 * 只传 frontend/dist，绝不上传/覆盖生产库。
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

const env = {
  ...loadEnvFile(path.join(deployDir, '.env')),
  ...process.env,
}
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD（请在 deploy/.env 配置）')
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

const login = fs.readFileSync(path.join(root, 'frontend/app/pages/login.vue'), 'utf8')
if (!login.includes('login-hero') || !login.includes("from '~/assets/login/hero-1.mp4'")) {
  console.error('login.vue 未接入多段视频背景，中止发布')
  process.exit(1)
}
if (!login.includes('justify-content: center')) {
  console.error('login.vue 登录框未居中，中止发布')
  process.exit(1)
}

const heroJpg = path.join(root, 'frontend/app/assets/login/hero.jpg')
const heroClips = [1, 2, 3, 4, 5].map((n) => path.join(root, `frontend/app/assets/login/hero-${n}.mp4`))
for (const clip of heroClips) {
  if (!fs.existsSync(clip) || fs.statSync(clip).size < 200_000) {
    console.error('缺少登录背景分段', clip)
    process.exit(1)
  }
}
if (!fs.existsSync(heroJpg)) {
  console.error('缺少登录封面 frontend/app/assets/login/hero.jpg，中止发布')
  process.exit(1)
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('安全发布「登录页视频背景」')
console.log('- 目标:', process.env.DEPLOY_SSH_HOST || '8.160.163.57')
console.log('- 目录:', appDir)
console.log('- 数据库: 不会上传 / 不会覆盖')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)
for (const clip of heroClips) {
  console.log('-', path.basename(clip) + ':', fs.statSync(clip).size, 'bytes')
}

await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

await run(
  [
    'exec',
    [
      'set -e',
      `APP=${appDir}`,
      'test -f $APP/frontend/dist/index.html',
      'grep -R -l "login-hero" $APP/frontend/dist | head -n 8',
      'grep -R -l "登录后继续制作" $APP/frontend/dist | head -n 8',
      'find $APP/frontend/dist -name "*.mp4" | head -n 8',
      'systemctl is-active hongguoduanju',
      'sleep 12',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
      'curl -sS -o /dev/null -w "login:%{http_code}\\n" http://127.0.0.1:5679/login',
    ].join(' && '),
  ],
  '冒烟检查（不覆盖数据库）',
)

console.log('\n完成：仅前端上线。打开 http://8.160.163.57:5679/login')
