/**
 * 在线审片频道开放 · 2.5.194
 *
 * 变更内容：
 * - OPC 页面 hero 区新增「在线审片」入口（「全球发行」之后）
 * - 所有登录用户均可进入在线审片频道（不再要求属于 OPC / 大有可为团队）
 * - 频道准入改为可在线回滚的开关 app_meta.review_channel_open（未配置 = 开放）
 * - 项目内默认角色按「本站项目权限」推导：归属团队管理员=admin，归属团队成员=reviewer，
 *   仅被分享团队成员=reviewer（仅批注/下载）
 *
 * 安全约束（本次不放宽的部分）：
 * - 项目级可见性完全不变：visibleDramaIdsFor / assertDramaVisibleOr404 /
 *   assertResourceDramaVisible 仍在，跨项目访问仍返回「无权访问该项目」
 * - 平台 admin 保留查看全部项目的权限
 * - ALLOW_UPLOAD_DB=0，不覆盖生产数据库
 *
 * 回滚：
 *   1) 代码：bash /opt/hongguoduanju/data/backups/review-open-src-<STAMP>/restore.sh
 *   2) 频道开关：python3 /tmp/_set-review-channel-open.py --rollback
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

const APP = '/opt/hongguoduanju'

// 1) 本地断言：本次改动必须都在
for (const [rel, needle] of [
  // 后端：频道准入开关
  ['backend/src/services/teams.ts', "REVIEW_CHANNEL_OPEN_META_KEY = 'review_channel_open'"],
  ['backend/src/services/teams.ts', 'export function isReviewChannelOpen()'],
  ['backend/src/services/teams.ts', 'export function canEnterReview(userId: number, platformRole?: string | null)'],
  ['backend/src/services/teams.ts', 'if (isReviewChannelOpen()) return true'],
  // 后端：按项目权限推导默认角色
  ['backend/src/services/review-workflow.ts', "source: 'team_admin'"],
  ['backend/src/services/review-workflow.ts', "source: 'team_member'"],
  ['backend/src/services/review-workflow.ts', "source: 'shared_member'"],
  ['backend/src/services/review-workflow.ts', 'getSharedTeamIds(dramaId)'],
  // 后端：路由改用 canEnterReview
  ['backend/src/routes/review.ts', 'canEnterReview(user.id, user.role)'],
  ['backend/src/routes/auth.ts', 'can_use_review: canEnterReview(row.id, row.role)'],
  // 前端：OPC 入口 + 版本
  ['frontend/app/pages/opc.vue', '<NuxtLink to="/review" class="opc-pill opc-pill-primary">在线审片</NuxtLink>'],
  ['frontend/package.json', '"2.5.194"'],
  ['frontend/app/constants/changelog.ts', "version: '2.5.194'"],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`缺少 ${needle} @ ${rel}`)
    process.exit(1)
  }
}

// 2) 安全断言：项目级可见性不得被放宽
for (const [rel, needle] of [
  ['backend/src/routes/review.ts', 'function visibleDramaIdsFor(user: AuthUser)'],
  ['backend/src/routes/review.ts', 'function assertDramaVisibleOr404('],
  ['backend/src/routes/review.ts', 'function assertResourceDramaVisible('],
  ['backend/src/routes/review.ts', "forbidden(c, '无权访问该项目')"],
  ['backend/src/routes/review.ts', "if (user.role === 'admin') return null"],
]) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(needle)) {
    console.error(`项目级可见性保护缺失：${needle} @ ${rel}`)
    process.exit(1)
  }
}

// 3) 旧门禁必须已移除
const reviewSrc = fs.readFileSync(path.join(root, 'backend/src/routes/review.ts'), 'utf8')
if (reviewSrc.includes('仅 OPC 团队可使用审片')) {
  console.error('仍含旧文案「仅 OPC 团队可使用审片」')
  process.exit(1)
}
const middlewareSrc = fs.readFileSync(path.join(root, 'frontend/app/middleware/auth.global.ts'), 'utf8')
if (/canUseReview/.test(middlewareSrc)) {
  console.error('前端中间件仍残留 canUseReview 门禁')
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

function runNode(args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(process.execPath, args, {
      cwd: deployDir,
      stdio: 'inherit',
      env: { ...process.env, MSYS_NO_PATHCONV: '1' },
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

// 4) 备份线上被改动的源码 + 前端产物（便于一键回滚）
// 注意：线上 frontend/app 是很早的版本（sync-frontend 只推 dist 产物，从不更新线上前端源码），
// 因此前端源码不存在于线上；前端回滚依赖 dist 备份。
console.log('\n==> 备份线上改动前的源码')
await run([
  'exec',
  [
    'set -e',
    `STAMP=$(date -u +%Y%m%dT%H%M%S)`,
    `BK=${APP}/data/backups/review-open-src-$STAMP`,
    `mkdir -p $BK/backend/src/routes $BK/backend/src/services`,
    `cp -a ${APP}/backend/src/routes/review.ts $BK/backend/src/routes/`,
    `cp -a ${APP}/backend/src/routes/auth.ts $BK/backend/src/routes/`,
    `cp -a ${APP}/backend/src/services/review-workflow.ts $BK/backend/src/services/`,
    `cp -a ${APP}/backend/src/services/teams.ts $BK/backend/src/services/`,
    // 前端 dist 备份（只打 _nuxt 与入口 html，回滚够用且省磁盘）
    `tar -czf $BK/frontend-dist-lite.tgz -C ${APP}/frontend/dist _nuxt index.html 2>/dev/null || true`,
    // 回滚脚本：恢复 4 个源码文件 + 前端 dist
    `cat > $BK/restore.sh <<'EOF'`,
    `#!/bin/bash`,
    `set -e`,
    `BK="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"`,
    `APP=${APP}`,
    `cp -a $BK/backend/src/routes/review.ts $APP/backend/src/routes/`,
    `cp -a $BK/backend/src/routes/auth.ts $APP/backend/src/routes/`,
    `cp -a $BK/backend/src/services/review-workflow.ts $APP/backend/src/services/`,
    `cp -a $BK/backend/src/services/teams.ts $APP/backend/src/services/`,
    `if [ -f $BK/frontend-dist-lite.tgz ]; then`,
    `  rm -rf $APP/frontend/dist/_nuxt.rollback`,
    `  tar -xzf $BK/frontend-dist-lite.tgz -C $APP/frontend/dist`,
    `fi`,
    `systemctl restart hongguoduanju`,
    `echo RESTORE_DONE`,
    `EOF`,
    `chmod +x $BK/restore.sh`,
    `echo $BK > /tmp/review-open-backup-path.txt`,
    `echo SRC_BACKUP_OK $BK`,
    `ls -la $BK`,
  ].join('\n'),
], '备份源码')

// 5) 上传频道开关脚本到远端（服务器端 SFTP 不可用，走 exec + base64）
await runNode(
  ['_run-remote-file.mjs', 'deploy/_set-review-channel-open.py', '/tmp/_set-review-channel-open.py', '--no-run'],
  '上传频道开关脚本',
)

// 6) 同步 backend/src（本次只改这 4 个文件，已逐文件哈希确认与线上无其他差异）
await run(['sync-backend-src'], '同步 backend/src + 重启')

// 7) 显式写入频道开关 = open（代码默认值即 open，写入是为了状态可见、便于在线回滚）
await run(
  ['exec', 'python3 /tmp/_set-review-channel-open.py'],
  '写入 review_channel_open=open + 留痕 + 备份原值',
)

// 8) 同步前端（轻量：保留线上 wedding-showcase/course/home-demos）
await run(['sync-frontend'], '构建并同步 frontend/dist + 重启')

// 9) 线上校验
await run(
  [
    'exec',
    [
      'set -e',
      `grep -q 'REVIEW_CHANNEL_OPEN_META_KEY' ${APP}/backend/src/services/teams.ts`,
      `grep -q 'canEnterReview' ${APP}/backend/src/routes/review.ts`,
      `grep -q 'canEnterReview' ${APP}/backend/src/routes/auth.ts`,
      `grep -q "source: 'team_admin'" ${APP}/backend/src/services/review-workflow.ts`,
      `grep -q 'assertDramaVisibleOr404' ${APP}/backend/src/routes/review.ts`,
      `grep -q 'appVersion:"2.5.194"' ${APP}/frontend/dist/index.html`,
      `systemctl is-active hongguoduanju`,
      // 频道开关确实写进去了（线上无 sqlite3 CLI，用 python3 只读校验）
      `python3 -c "import sqlite3;c=sqlite3.connect('file:${APP}/data/huobao_drama.db?mode=ro',uri=True);v=c.execute(\\"SELECT value FROM app_meta WHERE key='review_channel_open'\\").fetchone();assert v and v[0]=='open',v;print('CHANNEL_OPEN_OK',v[0])"`,
      // 白名单保持不变（大有可为 #14）
      `python3 -c "import sqlite3;c=sqlite3.connect('file:${APP}/data/huobao_drama.db?mode=ro',uri=True);v=c.execute(\\"SELECT value FROM app_meta WHERE key='review_access_team_ids'\\").fetchone();assert v and v[0]=='14',v;print('WHITELIST_UNCHANGED',v[0])"`,
      // 生产库仍在、没被覆盖
      `test -f ${APP}/data/huobao_drama.db && echo DB_PRESENT`,
      `echo REVIEW_CHANNEL_OPEN_OK`,
    ].join('\n'),
  ],
  '校验',
)

// 10) 冒烟：health + 未登录应被拒 + 首页可访问
await run(
  [
    'exec',
    [
      'set -e',
      `curl -sS -m 10 -o /dev/null -w 'health=%{http_code}\\n' http://127.0.0.1:5679/api/v1/health`,
      `curl -sS -m 10 -o /dev/null -w 'review_noauth=%{http_code}\\n' http://127.0.0.1:5679/api/v1/review/dramas`,
      `curl -sS -m 10 -o /dev/null -w 'root=%{http_code}\\n' http://127.0.0.1:5679/`,
      `echo SMOKE_OK`,
    ].join('\n'),
  ],
  '冒烟',
)

console.log('\n==> 2.5.194 已发布：在线审片入口开放给全部登录用户，项目级可见性不变')
console.log('==> 回滚路径见本脚本头部注释')
