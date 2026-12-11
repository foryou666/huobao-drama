/**
 * 上线首页活动。
 * - 不上传、不覆盖线上数据库
 * - 只替换本次相关后端文件和前端静态包
 * - 重启后核对原有表行数不变；home_campaigns 更新为 4 条已发布活动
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
if (process.env.ALLOW_UPLOAD_DB === '1') {
  console.error('本脚本禁止 ALLOW_UPLOAD_DB=1')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = '1'

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const COUNT_TABLES = ['users', 'dramas', 'episodes', 'video_generations', 'image_generations', 'credit_transactions']

function mustInclude(rel, text) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止`)
    process.exit(1)
  }
}
mustInclude('backend/src/index.ts', "api.route('/home-campaigns', homeCampaigns)")
mustInclude('backend/src/db/index.ts', '2026-12-four')
mustInclude('backend/src/services/home-campaigns.ts', 'listHomeCampaigns')
mustInclude('frontend/app/pages/index.vue', '最近上新')
mustInclude('frontend/app/pages/settings.vue', 'home-campaigns')
mustInclude('frontend/app/components/AdminHomeCampaignsPanel.vue', '首页活动')
mustInclude('frontend/app/pages/campaigns/[slug].vue', 'homeCampaignAPI.get')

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
        if (code === 0) resolve(stdout)
        else reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}
const put = (local, remote) => new Promise((resolve, reject) => sftp.fastPut(local, remote, (e) => (e ? reject(e) : resolve())))

const countScript = (label) => `cd ${APP}/backend && node --input-type=module -e "
import Database from 'better-sqlite3';
const db = new Database('${APP}/data/huobao_drama.db', { readonly: true, fileMustExist: true });
const out = {};
for (const t of [${COUNT_TABLES.map((t) => `'${t}'`).join(',')}]) {
  out[t] = db.prepare('SELECT COUNT(*) c FROM ' + t).get().c;
}
try {
  out.home_campaigns = db.prepare('SELECT COUNT(*) c FROM home_campaigns').get().c
  out.titles = db.prepare('SELECT title FROM home_campaigns WHERE published = 1 ORDER BY sort_order ASC, id ASC').all().map(r => r.title)
} catch { out.home_campaigns = 'MISSING'; out.titles = [] }
console.log('${label}' + JSON.stringify(out));
db.close();
"`

const feTar = path.join(os.tmpdir(), `home-campaigns-fe-${Date.now()}.tgz`)
try {
  console.log('==> 构建前端（不读取、不上传数据库）')
  if (process.env.SKIP_FE_BUILD === '1') {
    console.log('跳过构建，使用现有 frontend/dist')
  } else {
    await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))
  }
  const dist = path.join(root, 'frontend', 'dist')
  const nuxtDir = path.join(dist, '_nuxt')
  const chunks = fs.readdirSync(nuxtDir).filter((f) => f.endsWith('.js'))
  const joined = chunks.map((f) => fs.readFileSync(path.join(nuxtDir, f), 'utf8')).join('\n')
  if (!joined.includes('最近上新')) {
    throw new Error('构建产物缺少首页活动区')
  }
  await run('tar', ['-czf', feTar, '-C', dist, '.'], root)

  const before = await exec(countScript('BEFORE '))
  const beforeJson = JSON.parse(before.replace(/^BEFORE /, '').trim())

  const skipBackend = process.env.SKIP_BACKEND === '1'
  const stamp = Date.now()
  const bak = `/var/tmp/hg-bak-home-campaigns-${stamp}`
  console.log(`==> 备份将覆盖的文件到 ${bak}`)
  if (skipBackend) {
    await exec(`set -e
mkdir -p ${bak}/frontend
cp -a ${APP}/frontend/dist ${bak}/frontend/dist`)
    console.log('==> 只换前端静态包，不重启，不写数据库')
  } else {
    await exec(`set -e
mkdir -p ${bak}/backend/src/db ${bak}/backend/src/routes ${bak}/backend/src/services ${bak}/frontend
cp ${APP}/backend/src/index.ts ${bak}/backend/src/index.ts
cp ${APP}/backend/src/db/index.ts ${bak}/backend/src/db/index.ts
cp -a ${APP}/frontend/dist ${bak}/frontend/dist`)

    console.log('==> 上传后端活动文件（不含数据库）')
    const uploads = [
      ['backend/src/index.ts', `${APP}/backend/src/index.ts`],
      ['backend/src/db/index.ts', `${APP}/backend/src/db/index.ts`],
      ['backend/src/routes/home-campaigns.ts', `${APP}/backend/src/routes/home-campaigns.ts`],
      ['backend/src/services/home-campaigns.ts', `${APP}/backend/src/services/home-campaigns.ts`],
    ]
    for (const [local, remote] of uploads) {
      await put(path.join(root, local), remote)
      console.log('  ', local)
    }
  }

  console.log('==> 上传前端静态包')
  await exec('mkdir -p /var/tmp/hg-incoming')
  await put(feTar, '/var/tmp/hg-incoming/home-campaigns-fe.tgz')
  await exec(`set -e
rm -rf ${APP}/frontend/dist
mkdir -p ${APP}/frontend/dist
tar -xzf /var/tmp/hg-incoming/home-campaigns-fe.tgz -C ${APP}/frontend/dist
rm -f /var/tmp/hg-incoming/home-campaigns-fe.tgz
test -f ${APP}/frontend/dist/index.html
grep -R -l '最近上新' ${APP}/frontend/dist/_nuxt >/dev/null`)

  if (!skipBackend) {
    console.log('==> 重启服务')
    await exec('systemctl restart hongguoduanju')
  }
  let after = ''
  let afterJson = null
  for (let i = 0; i < (skipBackend ? 1 : 8); i++) {
    if (!skipBackend) await exec('sleep 3 && systemctl is-active hongguoduanju')
    try {
      after = await exec(countScript('AFTER '))
      afterJson = JSON.parse(after.replace(/^AFTER /, '').trim())
      if (Array.isArray(afterJson.titles) && afterJson.titles.includes('12月导演席')) break
    } catch (err) {
      console.log('等待活动表...', err instanceof Error ? err.message : err)
    }
  }
  if (!afterJson) throw new Error('重启后没有读到数据库')
  for (const table of COUNT_TABLES) {
    if (beforeJson[table] !== afterJson[table]) {
      throw new Error(`表 ${table} 行数变化 ${beforeJson[table]} -> ${afterJson[table]}，请检查备份 ${bak}`)
    }
  }
  const titles = Array.isArray(afterJson.titles) ? afterJson.titles : []
  const expected = ['12月导演席', '入选剧目', '过审补算力', '结果公示']
  for (const title of expected) {
    if (!titles.includes(title)) {
      throw new Error(`首页活动缺少「${title}」，当前 ${JSON.stringify(titles)}。备份 ${bak}`)
    }
  }
  console.log(`==> 原有表行数未变，已发布活动 ${afterJson.home_campaigns} 条`)
  console.log('备份', bak)
} finally {
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
  sftp.end()
  conn.end()
}
