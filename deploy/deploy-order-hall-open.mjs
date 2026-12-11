/**
 * 正式开放接单大厅给登录用户。
 * - 构建并替换前端静态包（含示意卡片）
 * - 仅在线上 backend/.env 写入/更新 ORDER_HALL_OPEN=1（不上传数据库、不改业务代码文件）
 * - 重启前后只读核对关键表行数
 */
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
function mustExclude(rel, text) {
  if (fs.readFileSync(path.join(root, rel), 'utf8').includes(text)) {
    console.error(`${rel} 仍含 ${text}，中止`)
    process.exit(1)
  }
}
mustInclude('frontend/app/pages/order-hall/index.vue', 'order-hall-demo')
mustInclude('frontend/app/utils/order-hall-demo.js', 'ORDER_HALL_DEMO_ITEMS')
mustInclude('frontend/app/middleware/auth.global.ts', "to.path === '/order-hall/admin'")
mustExclude('frontend/app/middleware/auth.global.ts', '测试期仅管理员可进')
mustInclude('frontend/app/layouts/default.vue', 'to="/order-hall"')
mustExclude('frontend/app/layouts/default.vue', 'v-if="isAdmin" to="/order-hall"')
mustInclude('frontend/app/pages/index.vue', "key: 'order-hall'")
if (fs.readFileSync(path.join(root, 'frontend/app/constants/home-tool-tiles.js'), 'utf8').includes('order-hall')) {
  console.error('接单大厅不应写死在公开 HOME_TOOL_TILES 常量里（由首页动态插入），中止')
  process.exit(1)
}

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

const countScript = (label) => `cd ${APP}/backend && node --input-type=module -e "
import Database from 'better-sqlite3';
const db = new Database('${APP}/data/huobao_drama.db', { readonly: true, fileMustExist: true });
const out = {};
for (const t of [${COUNT_TABLES.map((t) => `'${t}'`).join(',')}]) {
  try { out[t] = db.prepare('SELECT COUNT(*) c FROM ' + t).get().c } catch { out[t] = 'n/a' }
}
console.log('${label}' + JSON.stringify(out));
db.close();
"`

const feTar = path.join(os.tmpdir(), `order-hall-open-fe-${Date.now()}.tgz`)
try {
  console.log('==> 构建前端')
  await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))
  const dist = path.join(root, 'frontend', 'dist')
  const nuxtDir = path.join(dist, '_nuxt')
  const chunks = fs.readdirSync(nuxtDir).filter((f) => f.endsWith('.js'))
  const joined = chunks.map((f) => fs.readFileSync(path.join(nuxtDir, f), 'utf8')).join('\n')
  for (const needle of ['找到适合你的下一单', '重生之我在…', '短剧承制与剪辑接单']) {
    if (!joined.includes(needle)) throw new Error(`构建产物缺少「${needle}」`)
  }
  await run('tar', ['-czf', feTar, '-C', dist, 'index.html', '200.html', '404.html', '_nuxt'], root)

  const before = await exec(countScript('BEFORE '))
  process.stdout.write(before)

  const stamp = Date.now()
  const bak = `/var/tmp/hg-bak-order-hall-open-${stamp}`
  console.log(`==> 备份静态页与 .env 到 ${bak}`)
  await exec(`set -e
mkdir -p ${bak}
cp ${APP}/frontend/dist/index.html ${APP}/frontend/dist/200.html ${APP}/frontend/dist/404.html ${bak}/ 2>/dev/null || true
cp -a ${APP}/frontend/dist/_nuxt ${bak}/_nuxt 2>/dev/null || true
cp ${APP}/backend/.env ${bak}/backend.env`)

  console.log('==> 打开 ORDER_HALL_OPEN=1（只改 env 一行，不碰数据库）')
  await exec(`set -e
ENV=${APP}/backend/.env
if grep -q '^ORDER_HALL_OPEN=' "$ENV"; then
  sed -i 's/^ORDER_HALL_OPEN=.*/ORDER_HALL_OPEN=1/' "$ENV"
else
  printf '\\nORDER_HALL_OPEN=1\\n' >> "$ENV"
fi
grep -E '^ORDER_HALL_OPEN=' "$ENV"`)

  console.log('==> 上传前端静态包')
  await exec('mkdir -p /var/tmp/hg-incoming')
  await put(feTar, '/var/tmp/hg-incoming/order-hall-open-fe.tgz')
  await exec(`set -e
cd ${APP}/frontend
tar -xzf /var/tmp/hg-incoming/order-hall-open-fe.tgz -C dist
rm -f /var/tmp/hg-incoming/order-hall-open-fe.tgz
test -f dist/index.html`)

  console.log('==> 重启服务')
  await exec('systemctl restart hongguoduanju', 120000)
  const health = await exec(`
for i in $(seq 1 60); do curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break; sleep 1; done
echo "active: $(systemctl is-active hongguoduanju)"
echo "health: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health)"
echo "order-hall 未登录: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/order-hall/meta)"
echo "ORDER_HALL_OPEN: $(grep -E '^ORDER_HALL_OPEN=' ${APP}/backend/.env)"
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
  console.log(`\n接单大厅已对登录用户开放；数据库行数未减少。备份：${bak}`)
} finally {
  sftp.end()
  conn.end()
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
}
