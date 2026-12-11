/**
 * 上线抖音下载频道。
 * 不上传、不覆盖线上数据库。只替换本次后端文件和前端静态包。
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
const FILES = [
  'backend/src/index.ts',
  'backend/src/routes/douyin-download.ts',
  'backend/src/services/douyin-download.ts',
  'backend/src/services/vidtidy-client.ts',
  'backend/src/services/nologo-client.ts',
]

function mustInclude(rel, text) {
  const body = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!body.includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止`)
    process.exit(1)
  }
}
mustInclude('backend/src/index.ts', "api.route('/douyin-download', douyinDownload)")
mustInclude('backend/src/services/vidtidy-client.ts', 'listDouyinDownloadProviders')
mustInclude('frontend/app/pages/index.vue', '下载抖音视频')
mustInclude('frontend/app/pages/settings.vue', '抖音下载')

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
out.home_campaigns = db.prepare('SELECT COUNT(*) c FROM home_campaigns').get().c;
out.published = db.prepare('SELECT COUNT(*) c FROM home_campaigns WHERE published = 1').get().c;
console.log('${label}' + JSON.stringify(out));
db.close();
"`

const feTar = path.join(os.tmpdir(), `douyin-download-fe-${Date.now()}.tgz`)
try {
  console.log('==> 构建前端（不读取、不上传数据库）')
  if (process.env.SKIP_FE_BUILD === '1') console.log('跳过构建，使用现有 frontend/dist')
  else await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))
  const dist = path.join(root, 'frontend', 'dist')
  const nuxtDir = path.join(dist, '_nuxt')
  const chunks = fs.readdirSync(nuxtDir).filter((f) => f.endsWith('.js'))
  const joined = chunks.map((f) => fs.readFileSync(path.join(nuxtDir, f), 'utf8')).join('\n')
  if (!joined.includes('下载抖音视频') || !joined.includes('抖音下载')) {
    throw new Error('构建产物缺少抖音下载入口')
  }
  await run('tar', ['-czf', feTar, '-C', dist, '.'], root)

  const before = await exec(countScript('BEFORE '))
  const beforeJson = JSON.parse(before.replace(/^BEFORE /, '').trim())
  const stamp = Date.now()
  const bak = `/var/tmp/hg-bak-douyin-download-${stamp}`
  console.log(`==> 备份将覆盖的文件到 ${bak}`)
  await exec(`set -e
mkdir -p ${bak}/backend/src/routes ${bak}/backend/src/services ${bak}/frontend
cp ${APP}/backend/src/index.ts ${bak}/backend/src/index.ts
cp ${APP}/backend/src/services/vidtidy-client.ts ${bak}/backend/src/services/vidtidy-client.ts
cp ${APP}/backend/src/services/nologo-client.ts ${bak}/backend/src/services/nologo-client.ts
cp -a ${APP}/frontend/dist ${bak}/frontend/dist`)

  console.log('==> 上传后端文件（不含数据库）')
  for (const rel of FILES) {
    await put(path.join(root, rel), `${APP}/${rel}`)
    console.log('  ', rel)
  }

  console.log('==> 上传前端静态包')
  await exec('mkdir -p /var/tmp/hg-incoming')
  await put(feTar, '/var/tmp/hg-incoming/douyin-download-fe.tgz')
  await exec(`set -e
rm -rf ${APP}/frontend/dist
mkdir -p ${APP}/frontend/dist
tar -xzf /var/tmp/hg-incoming/douyin-download-fe.tgz -C ${APP}/frontend/dist
rm -f /var/tmp/hg-incoming/douyin-download-fe.tgz
test -f ${APP}/frontend/dist/index.html
grep -R -l '下载抖音视频' ${APP}/frontend/dist/_nuxt >/dev/null`)

  console.log('==> 重启服务')
  await exec('systemctl restart hongguoduanju')
  let afterJson = null
  let code = ''
  for (let i = 0; i < 8; i++) {
    await exec('sleep 3 && systemctl is-active hongguoduanju')
    try {
      const after = await exec(countScript('AFTER '))
      afterJson = JSON.parse(after.replace(/^AFTER /, '').trim())
      code = String(await exec("curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5679/api/v1/douyin-download/providers")).trim()
      if (code === '401') break
    } catch (err) {
      console.log('等待服务...', err instanceof Error ? err.message : err)
    }
  }
  if (!afterJson) throw new Error('重启后没有读到数据库')
  for (const table of [...COUNT_TABLES, 'home_campaigns', 'published']) {
    if (beforeJson[table] !== afterJson[table]) {
      throw new Error(`表 ${table} 行数变化 ${beforeJson[table]} -> ${afterJson[table]}，请检查备份 ${bak}`)
    }
  }
  if (code !== '401') throw new Error(`抖音下载接口未就绪，HTTP ${code || '无响应'}。备份 ${bak}`)
  console.log('==> 原有表行数未变，抖音下载接口已要求登录')
  console.log('备份', bak)
} finally {
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
  sftp.end()
  conn.end()
}
