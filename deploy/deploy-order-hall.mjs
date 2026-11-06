/**
 * 上线接单大厅（测试期仅管理员可见）。
 *   1. 只上传接单大厅相关的 7 个后端文件（先备份线上原文件）
 *   2. 构建前端，只替换 index.html / 200.html / 404.html / _nuxt
 *   3. 重启服务；新表 CREATE TABLE IF NOT EXISTS 自动建，不改不删任何已有表和数据
 *   4. 对比重启前后关键表行数，确认已有数据不变
 * 不上传数据库。共享文件若线上已被别人改过（与 deploy/.tmp-order-hall/remote 不一致）则中止。
 */
import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env')).toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = '1'

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const SNAPSHOT = path.join(root, 'deploy', '.tmp-order-hall', 'remote')
const SHARED = [
  'backend/src/db/index.ts',
  'backend/src/db/schema.ts',
  'backend/src/index.ts',
  'backend/src/routes/distribution.ts',
]
const NEW_FILES = [
  'backend/src/routes/order-hall.ts',
  'backend/src/data/order-hall-catalog.ts',
  'backend/src/services/order-hall-ledger.ts',
]
const COUNT_TABLES = [
  'users', 'dramas', 'episodes', 'video_generations', 'image_generations', 'credit_transactions',
  'distribution_titles', 'distribution_revenues', 'distribution_withdrawals',
]

function mustInclude(rel, text) {
  if (!fs.readFileSync(path.join(root, rel), 'utf8').includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止`)
    process.exit(1)
  }
}
mustInclude('backend/src/routes/order-hall.ts', "process.env.ORDER_HALL_OPEN !== '1'")
mustInclude('backend/src/index.ts', "api.route('/order-hall', orderHall)")
mustInclude('backend/src/db/index.ts', 'CREATE TABLE IF NOT EXISTS order_settlements')
mustInclude('frontend/app/middleware/auth.global.ts', "to.path.startsWith('/order-hall/')")
mustInclude('frontend/app/layouts/default.vue', 'v-if="isAdmin" to="/order-hall"')
if (fs.readFileSync(path.join(root, 'frontend/app/constants/home-tool-tiles.js'), 'utf8').includes('order-hall')) {
  console.error('接单大厅不应出现在公开首页卡片里，中止')
  process.exit(1)
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: 'inherit', shell: true, env: process.env })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

const conn = await new Promise((resolve, reject) => {
  const c = new Client()
  c.on('ready', () => resolve(c))
  c.on('error', reject)
  c.connect({
    host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
    port: Number(process.env.DEPLOY_SSH_PORT || 22),
    username: process.env.DEPLOY_SSH_USER || 'root',
    password: process.env.DEPLOY_SSH_PASSWORD,
    readyTimeout: 60000,
    keepaliveInterval: 10000,
  })
})
const sftp = await new Promise((resolve, reject) => conn.sftp((e, s) => (e ? reject(e) : resolve(s))))

function exec(command, timeout = 180000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}
const put = (local, remote) => new Promise((resolve, reject) => sftp.fastPut(local, remote, (e) => (e ? reject(e) : resolve())))
const readRemote = (remote) => new Promise((resolve, reject) => sftp.readFile(remote, (e, buf) => (e ? reject(e) : resolve(buf))))

const countScript = (label) => `cd ${APP}/backend && node --input-type=module -e "
import Database from 'better-sqlite3';
const db = new Database('${APP}/data/huobao_drama.db', { readonly: true, fileMustExist: true });
const out = {};
for (const t of [${COUNT_TABLES.map((t) => `'${t}'`).join(',')}]) {
  try { out[t] = db.prepare('SELECT COUNT(*) c FROM ' + t).get().c } catch { out[t] = 'n/a' }
}
out.order_tables = db.prepare(\\"SELECT COUNT(*) c FROM sqlite_master WHERE type='table' AND name LIKE 'order_%'\\").get().c;
console.log('${label}' + JSON.stringify(out));
db.close();
"`

const feTar = path.join(os.tmpdir(), `order-hall-fe-${Date.now()}.tgz`)
try {
  console.log('==> 校验线上共享文件未被他人改动')
  for (const rel of SHARED) {
    const live = await readRemote(`${APP}/${rel}`)
    const snap = fs.readFileSync(path.join(SNAPSHOT, rel))
    if (sha(live) !== sha(snap)) throw new Error(`线上 ${rel} 在比对后被改过，中止，请重新比对`)
  }
  console.log('  共享文件与比对时一致')

  console.log('==> 构建前端')
  await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))
  const dist = path.join(root, 'frontend', 'dist')
  const chunks = fs.readdirSync(path.join(dist, '_nuxt')).filter((f) => f.endsWith('.js'))
  if (!chunks.some((f) => fs.readFileSync(path.join(dist, '_nuxt', f), 'utf8').includes('找到适合你的下一单'))) {
    throw new Error('构建产物里没有接单大厅页面')
  }
  await run('tar', ['-czf', feTar, '-C', dist, 'index.html', '200.html', '404.html', '_nuxt'], root)

  const before = await exec(countScript('BEFORE '))
  process.stdout.write(before)

  const stamp = Date.now()
  const bak = `/var/tmp/hg-bak-order-hall-${stamp}`
  console.log(`==> 备份线上文件到 ${bak}`)
  await exec(`set -e
mkdir -p ${bak}/dist
${SHARED.map((f) => `cp ${APP}/${f} ${bak}/${path.posix.basename(f)}`).join('\n')}
cp ${APP}/frontend/dist/index.html ${APP}/frontend/dist/200.html ${APP}/frontend/dist/404.html ${bak}/dist/ 2>/dev/null || true`)

  console.log('==> 上传后端文件')
  for (const rel of [...SHARED, ...NEW_FILES]) {
    await exec(`mkdir -p ${path.posix.dirname(`${APP}/${rel}`)}`)
    await put(path.join(root, rel), `${APP}/${rel}.part`)
    await exec(`mv -f ${APP}/${rel}.part ${APP}/${rel}`)
    console.log(`  ${rel}`)
  }

  console.log('==> 上传前端')
  await exec('mkdir -p /var/tmp/hg-incoming')
  await put(feTar, '/var/tmp/hg-incoming/order-hall-fe.tgz')
  await exec(`set -e
cd ${APP}/frontend
tar -xzf /var/tmp/hg-incoming/order-hall-fe.tgz -C dist
rm -f /var/tmp/hg-incoming/order-hall-fe.tgz
test -f dist/index.html`)

  console.log('==> 重启服务')
  await exec('systemctl restart hongguoduanju', 120000)
  const health = await exec(`
for i in $(seq 1 60); do curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break; sleep 1; done
echo "active: $(systemctl is-active hongguoduanju)"
echo "health: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health)"
echo "order-hall 未登录: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/order-hall/meta)"
echo "distribution 未登录: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/distribution/meta)"
echo "首页: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/)"
journalctl -u hongguoduanju --since "-2min" --no-pager | grep -iE "error|exception" | grep -viE "upstream|provider" | tail -n 8 || true
`, 150000)
  process.stdout.write(health)

  const after = await exec(countScript('AFTER  '))
  process.stdout.write(after)
  const parse = (s) => JSON.parse(s.slice(s.indexOf('{')))
  const b = parse(before)
  const a = parse(after)
  const shrunk = COUNT_TABLES.filter((t) => typeof b[t] === 'number' && a[t] < b[t])
  if (shrunk.length) throw new Error(`这些表行数变少了：${shrunk.join(', ')}，请立即用 ${bak} 回滚`)
  if (a.order_tables !== 5) throw new Error(`接单大厅新表应为 5 张，实际 ${a.order_tables}`)
  console.log(`\n已有数据行数无减少；接单大厅 5 张新表已建好。回滚备份：${bak}`)
} finally {
  sftp.end()
  conn.end()
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
}
