/**
 * 仅上线接单大厅「示意卡片」前端改动。
 * - 只构建并替换 frontend/dist 的 index.html / 200.html / 404.html / _nuxt
 * - 不上传任何后端文件
 * - 不上传、不改、不删数据库（ALLOW_UPLOAD_DB=0）
 * - 重启前后用只读方式核对关键表行数，确认数据未变少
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
mustInclude('frontend/app/pages/order-hall/index.vue', 'order-hall-demo')
mustInclude('frontend/app/pages/order-hall/index.vue', 'onLockedClick')
mustInclude('frontend/app/utils/order-hall-demo.js', 'ORDER_HALL_DEMO_ITEMS')
mustInclude('frontend/app/middleware/auth.global.ts', "to.path.startsWith('/order-hall/')")
mustInclude('frontend/app/layouts/default.vue', 'v-if="isAdmin" to="/order-hall"')
if (fs.readFileSync(path.join(root, 'frontend/app/constants/home-tool-tiles.js'), 'utf8').includes('order-hall')) {
  console.error('接单大厅不应出现在公开首页卡片里，中止')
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

const feTar = path.join(os.tmpdir(), `order-hall-demo-fe-${Date.now()}.tgz`)
try {
  console.log('==> 构建前端（仅静态，不碰库）')
  await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))
  const dist = path.join(root, 'frontend', 'dist')
  const nuxtDir = path.join(dist, '_nuxt')
  const chunks = fs.readdirSync(nuxtDir).filter((f) => f.endsWith('.js'))
  const joined = chunks.map((f) => fs.readFileSync(path.join(nuxtDir, f), 'utf8')).join('\n')
  for (const needle of ['找到适合你的下一单', '重生之我在…', '示意订单', '暂无权限查看完整详情']) {
    if (!joined.includes(needle)) throw new Error(`构建产物缺少「${needle}」`)
  }
  await run('tar', ['-czf', feTar, '-C', dist, 'index.html', '200.html', '404.html', '_nuxt'], root)

  const before = await exec(countScript('BEFORE '))
  process.stdout.write(before)

  const stamp = Date.now()
  const bak = `/var/tmp/hg-bak-order-hall-demo-fe-${stamp}`
  console.log(`==> 备份线上静态页到 ${bak}`)
  await exec(`set -e
mkdir -p ${bak}
cp ${APP}/frontend/dist/index.html ${APP}/frontend/dist/200.html ${APP}/frontend/dist/404.html ${bak}/ 2>/dev/null || true
cp -a ${APP}/frontend/dist/_nuxt ${bak}/_nuxt 2>/dev/null || true`)

  console.log('==> 上传前端静态包（不上传后端、不上传数据库）')
  await exec('mkdir -p /var/tmp/hg-incoming')
  await put(feTar, '/var/tmp/hg-incoming/order-hall-demo-fe.tgz')
  await exec(`set -e
cd ${APP}/frontend
tar -xzf /var/tmp/hg-incoming/order-hall-demo-fe.tgz -C dist
rm -f /var/tmp/hg-incoming/order-hall-demo-fe.tgz
test -f dist/index.html
grep -R -l "重生之我在" dist/_nuxt | head -n 1`)

  console.log('==> 重启服务（仅加载新静态资源；数据库只读核对）')
  await exec('systemctl restart hongguoduanju', 120000)
  const health = await exec(`
for i in $(seq 1 60); do curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break; sleep 1; done
echo "active: $(systemctl is-active hongguoduanju)"
echo "health: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/health)"
echo "order-hall 未登录: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/order-hall/meta)"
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
  if (shrunk.length) throw new Error(`这些表行数变少了：${shrunk.join(', ')}，请立即用 ${bak} 回滚静态资源`)
  console.log(`\n前端示意单已上线；数据库只读核对通过（行数未减少）。静态备份：${bak}`)
  console.log('提醒：接单大厅仍仅管理员可见，需管理员账号登录后打开 /order-hall')
} finally {
  sftp.end()
  conn.end()
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
}
