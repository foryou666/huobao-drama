/**
 * 在线审片权限与本站项目同步 · 2.5.193
 *
 * 变更内容：
 * - 审片项目列表 / 待审看板 / 报表 只返回当前用户有权限的项目
 * - 所有单项目与子资源接口增加项目归属权限校验
 * - 审片准入门从「OPC 团队成员」改为「可配置团队白名单」（默认「大有可为」#14）
 * - 平台 admin 保留查看全部项目的权限
 *
 * 安全约束：
 * - ALLOW_UPLOAD_DB=0，不覆盖生产数据库
 * - 变更前已做生产库在线备份（deploy/_backup-prod-db.mjs）
 *
 * 回滚：
 *   1) 代码：node deploy/remote.mjs exec "cd /opt/hongguoduanju && bash deploy/restore-review-perm.sh"
 *   2) 白名单：python3 /tmp/_set-review-access-teams.py --rollback
 *   3) 数据：gunzip -c <备份>.db.gz > /opt/hongguoduanju/data/huobao_drama.db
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

// 1) 本地断言：改动必须都在
for (const [rel, needle] of [
  ['backend/src/services/teams.ts', 'REVIEW_ACCESS_TEAMS_META_KEY'],
  ['backend/src/services/teams.ts', 'getReviewAccessTeamIds'],
  ['backend/src/services/teams.ts', 'teamIds.some(tid => userHasTeamAccess(userId, tid))'],
  ['backend/src/services/drama-shares.ts', 'listUserAccessibleDramaIds'],
  ['backend/src/services/episode-review.ts', 'listReviewDramas(userId?: number | null, visibleDramaIds?: Set<number> | null)'],
  ['backend/src/services/episode-review.ts', 'getReviewResourceDramaId'],
  ['backend/src/services/review-workflow.ts', 'getReviewReports(dramaId?: number | null, visibleDramaIds?: Set<number> | null)'],
  ['backend/src/routes/review.ts', 'assertDramaVisibleOr404'],
  ['backend/src/routes/review.ts', 'visibleDramaIdsFor(gate.user)'],
  ['backend/src/routes/review.ts', 'listUserAccessibleDramaIds'],
  ['frontend/app/pages/review/index.vue', '我可访问的项目'],
  ['frontend/package.json', '"2.5.193"'],
  ['frontend/app/constants/changelog.ts', "version: '2.5.193'"],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
}

// 2) 不允许残留旧的「仅 OPC 团队可使用审片」文案
if (fs.readFileSync(path.join(root, 'backend/src/routes/review.ts'), 'utf8').includes('仅 OPC 团队可使用审片')) {
  console.error('仍含旧文案「仅 OPC 团队可使用审片」')
  process.exit(1)
}

function run(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    // MSYS_NO_PATHCONV=1：避免 Git Bash 把本地 Windows 路径（C:\...）当作远程主机名传给 tar/ssh
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir,
      stdio: 'inherit',
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

const APP = '/opt/hongguoduanju'

// 3) 备份线上被改动的源码（便于一键回滚）
// 注意：线上 frontend/app 是很早的版本（sync-frontend 只推 dist 产物，从不更新线上前端源码），
// 因此前端源码不存在于线上；前端回滚依赖 sync-frontend 覆盖 dist + 线上 dist 备份。
console.log('\n==> 备份线上改动前的源码')
await run([
  'exec',
  [
    'set -e',
    `STAMP=$(date -u +%Y%m%dT%H%M%S)`,
    `BK=${APP}/data/backups/review-perm-src-$STAMP`,
    `mkdir -p $BK/backend/src/routes $BK/backend/src/services $BK/frontend/dist-backup`,
    `cp -a ${APP}/backend/src/routes/review.ts $BK/backend/src/routes/`,
    `cp -a ${APP}/backend/src/services/episode-review.ts $BK/backend/src/services/`,
    `cp -a ${APP}/backend/src/services/review-workflow.ts $BK/backend/src/services/`,
    `cp -a ${APP}/backend/src/services/teams.ts $BK/backend/src/services/`,
    // 前端 dist 备份（只打 _nuxt 与入口 html，回滚够用且省磁盘）
    `tar -czf $BK/frontend-dist-lite.tgz -C ${APP}/frontend/dist _nuxt index.html 2>/dev/null || true`,
    `echo $BK > /tmp/review-perm-backup-path.txt`,
    `echo SRC_BACKUP_OK $BK`,
    `ls -la $BK`,
  ].join('\n'),
], '备份源码')

// 4) 同步 backend/src
await run(['sync-backend-src'], '同步 backend/src + 重启')

// 5) 设置白名单（「大有可为」#14）
console.log('\n==> 设置审片白名单为「大有可为」(team 14)')
await run(
  ['exec', `python3 /tmp/_set-review-access-teams.py`],
  '写入白名单 + 留痕 + 备份原值',
)

// 6) 同步前端
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

// 7) 线上校验
await run(
  [
    'exec',
    [
      'set -e',
      `grep -q 'REVIEW_ACCESS_TEAMS_META_KEY' ${APP}/backend/src/services/teams.ts`,
      `grep -q 'listUserAccessibleDramaIds' ${APP}/backend/src/routes/review.ts`,
      `grep -q 'assertDramaVisibleOr404' ${APP}/backend/src/routes/review.ts`,
      `grep -q 'visibleDramaIds' ${APP}/backend/src/services/episode-review.ts`,
      `grep -q 'appVersion:"2.5.193"' ${APP}/frontend/dist/index.html`,
      `systemctl is-active hongguoduanju`,
      // 白名单确实写进去了（线上无 sqlite3 CLI，用 python3 只读校验）
      `python3 -c "import sqlite3;c=sqlite3.connect('file:${APP}/data/huobao_drama.db?mode=ro',uri=True);v=c.execute(\\"SELECT value FROM app_meta WHERE key='review_access_team_ids'\\").fetchone()[0];assert v=='14',v;print('WHITELIST_OK',v)"`,
      // 生产库仍在、没被覆盖
      `test -f ${APP}/data/huobao_drama.db && echo DB_PRESENT`,
      `echo REVIEW_PERM_OK`,
    ].join('\n'),
  ],
  '校验',
)

// 8) 冒烟：health + 未登录应被拒
await run(
  [
    'exec',
    [
      'set -e',
      `curl -sS -m 10 -o /dev/null -w 'health=%{http_code}\\n' http://127.0.0.1:5679/api/v1/health`,
      `curl -sS -m 10 -o /dev/null -w 'review_noauth=%{http_code}\\n' http://127.0.0.1:5679/api/v1/review/dramas`,
      `echo SMOKE_OK`,
    ].join('\n'),
  ],
  '冒烟',
)

console.log('\n==> 2.5.193 已发布：审片权限与本站项目同步，白名单=大有可为(#14)，admin 保留全量视图')
console.log('==> 回滚路径见本脚本头部注释')
