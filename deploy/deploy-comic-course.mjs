/**
 * 上线「30天漫剧实战营」：同步代码，不上传数据库。
 * 并为示例学员 18937726125 报名（用户存在时）。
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

const required = [
  'backend/src/data/comic-course-curriculum.ts',
  'backend/src/services/comic-course.ts',
  'backend/src/routes/comic-course.ts',
  'backend/src/db/index.ts',
  'backend/src/db/schema.ts',
  'backend/src/index.ts',
  'frontend/app/pages/course/index.vue',
  'frontend/app/layouts/default.vue',
  'frontend/app/composables/useApi.ts',
]
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('缺少文件:', rel)
    process.exit(1)
  }
}

const appDir = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('发布漫剧实战营 →', process.env.DEPLOY_SSH_HOST || '8.160.163.57', appDir)

await run(['sync-backend-src'], '同步 backend/src')
await run(['sync-frontend'], '构建并同步 frontend + 重启')

await run([
  'exec',
  [
    'set -e',
    `APP=${appDir}`,
    'test -f $APP/backend/src/routes/comic-course.ts',
    'test -f $APP/backend/src/data/comic-course-curriculum.ts',
    'test -f $APP/backend/src/services/comic-course.ts',
    'grep -n "comicCourse\\|/course" $APP/backend/src/index.ts | head -n 10',
    'grep -Rnl "实战营\\|day_requirement\\|当天本账号" $APP/frontend/dist/_nuxt --include="*.js" | head -n 8 || true',
    'systemctl restart hongguoduanju',
    'sleep 8',
    'systemctl is-active hongguoduanju',
    'curl -sS -o /dev/null -w "health:%{http_code}\\n" http://127.0.0.1:5679/api/v1/health',
    `python3 - <<'PY'
import sqlite3
db = sqlite3.connect("${appDir}/data/huobao_drama.db")
for t in ("course_enrollments", "course_task_submissions"):
    row = db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?", (t,)).fetchone()
    print(t, "OK" if row else "MISSING")
u = db.execute("SELECT id, username, display_name FROM users WHERE username=?", ("18937726125",)).fetchone()
print("user_18937726125", u)
if u:
    e = db.execute("SELECT id, start_date, status FROM course_enrollments WHERE user_id=? AND course_id=?", (u[0], "comic_drama_30d")).fetchone()
    print("enrollment", e)
db.close()
print("OK_COMIC_COURSE")
PY`,
  ].join('\n'),
], '校验表结构与示例学员')

console.log('\n完成。页面: http://8.160.163.57:5679/course')
