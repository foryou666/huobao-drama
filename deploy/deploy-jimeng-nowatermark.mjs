/**
 * 通道4改为即梦下载接口取无水印原片，并回刷最近 7 天已生成的成片。
 * ALLOW_UPLOAD_DB=0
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
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'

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

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('发布通道4无水印下载')
console.log('- ALLOW_UPLOAD_DB =', process.env.ALLOW_UPLOAD_DB)

await run(['sync-backend-src'], '同步 backend/src + 重启')
await run(['exec', [
  'sleep 3',
  'systemctl is-active hongguoduanju',
  'curl -fsS --retry 8 --retry-connrefused --retry-delay 2 http://127.0.0.1:5679/api/v1/health',
  'echo',
  `grep -q findJimengUnwatermarkedDownloadUrl ${appDir}/backend/src/services/jimeng-web-video.ts && echo CODE_OK`,
].join('\n')], '确认服务')

await run(['exec', [
  `cd ${appDir}/backend`,
  'rm -f /tmp/rewash-jimeng.log',
  'setsid ./node_modules/.bin/tsx src/jobs/rewash-jimeng-nowatermark.ts > /tmp/rewash-jimeng.log 2>&1 < /dev/null &',
  'echo REWASH_LAUNCHED',
].join('\n')], '开始回刷最近7天通道4成片')

console.log('\n==> 代码已上线，回刷在服务器后台进行')
