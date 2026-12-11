/**
 * 第8天末条：取消剪映30s上传要求 → 系统内勾选 2×15s。
 * 只同步代码，不上传数据库。
 */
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

const cur = fs.readFileSync(path.join(root, 'backend/src/data/comic-course-curriculum.ts'), 'utf8')
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/course/index.vue'), 'utf8')
const checks = [
  [cur.includes("key: 'd8_vid_outdoor_long'"), '缺 d8_vid_outdoor_long'],
  [cur.includes('requireCount: 2'), '末条未设 requireCount: 2'],
  [cur.includes('交2条15s'), '末条文案未改为 2×15s'],
  [cur.includes('skipLong30 = new Set([8,'), '第8天未加入 skipLong30'],
  [page.includes('末条勾选2×15s'), '前端提示未更新'],
]
for (const [ok, msg] of checks) {
  if (!ok) {
    console.error(msg)
    process.exit(1)
  }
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
await run(['sync-frontend'], '同步 frontend')
await run(
  [
    'exec',
    [
      'set -e',
      'F=/opt/hongguoduanju/backend/src/data/comic-course-curriculum.ts',
      'grep -q "requireCount: 2" "$F" && echo D8_REQ2_OK',
      'grep -q "skipLong30 = new Set(\\[8," "$F" && echo D8_SKIP30_OK',
      'grep -q "交2条15s" "$F" && echo D8_COPY_OK',
      'systemctl is-active hongguoduanju',
      'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    ].join('\n'),
  ],
  '校验线上课表',
)
console.log('\n==> 第8天末条已改为系统内勾选 2×15s（未动数据库文件）')
