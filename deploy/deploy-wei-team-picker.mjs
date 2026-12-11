/**
 * 合并空重复「大有可为」+ 图片工作台空团队提示 · 2.5.144
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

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

for (const [rel, needle] of [
  ['frontend/app/pages/images/index.vue', '当前团队暂无项目'],
  ['frontend/app/pages/images/index.vue', 'watch(activeTeamId'],
  ['frontend/package.json', '"2.5.144"'],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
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

await run(['upload', 'deploy/_merge-wei-dayoukewei-teams.py', '/tmp/_merge-wei-dayoukewei-teams.py'], '上传合并脚本')
await run(['exec', 'python3 /tmp/_merge-wei-dayoukewei-teams.py'], '合并空重复团队')
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')
await run(
  [
    'exec',
    [
      'set -e',
      'grep -q \'appVersion:"2.5.144"\' /opt/hongguoduanju/frontend/dist/index.html',
      'python3 - <<\'PY\'',
      'import sqlite3',
      'db=sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")',
      'assert db.execute("select id from teams where id=31").fetchone() is None',
      'n=db.execute("select count(*) from dramas where team_id=14 and deleted_at is null").fetchone()[0]',
      'assert n>=4, n',
      'print("TEAM14_DRAMAS", n)',
      'PY',
      'systemctl is-active hongguoduanju',
      'echo WEI_TEAM_PICKER_OK',
    ].join('\n'),
  ],
  '校验',
)
console.log('\n==> 2.5.144 已发布，空重复「大有可为」已删除')
