/**
 * 上线婚礼微电影（仅管理员可测试）。
 * 只替换程序。不上传、不覆盖线上数据库。
 * 重启后由程序自己 CREATE TABLE IF NOT EXISTS，不改已有业务数据。
 */
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}

if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}
process.env.ALLOW_UPLOAD_DB = '0'

function mustInclude(rel, text) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  if (!src.includes(text)) {
    console.error(`${rel} 缺少 ${text}，中止发布`)
    process.exit(1)
  }
}

mustInclude('backend/src/services/wedding-film.ts', 'return !isWeddingFilmKilled()')
mustInclude('backend/src/services/wedding-film.ts', 'SEEDANCE_2_0_FAST')
mustInclude('backend/src/services/wedding-film.ts', 'skill_remake_segments')
mustInclude('backend/src/services/wedding-film.ts', 'planWeddingSkillWindows')
mustInclude('backend/src/data/wedding-film-skills.ts', 'dy-jiaying')
mustInclude('backend/src/data/wedding-film-skills.ts', 'WEDDING_SKILL_TOTAL_MAX_SEC')
mustInclude('frontend/app/pages/wedding-film/index.vue', '已收到，正在扣积分')
mustInclude('frontend/app/pages/wedding-film/index.vue', 'wf-gallery')
mustInclude('backend/src/routes/wedding-film.ts', 'weddingFilmMeta')
mustInclude('backend/src/index.ts', "api.route('/wedding-film', weddingFilm)")
mustInclude('backend/src/db/index.ts', 'CREATE TABLE IF NOT EXISTS wedding_film_orders')
mustInclude('frontend/app/constants/toolbox-items.js', "to: '/wedding-film'")
mustInclude('frontend/app/pages/index.vue', '婚礼微电影')
mustInclude('frontend/app/constants/home-tool-tiles.js', '把你们的故事，拍成一部电影')

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: 'inherit',
      shell: true,
      env: { ...process.env, NUXT_IGNORE_LOCK: '1', ALLOW_UPLOAD_DB: '0' },
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

function put(conn, localAbs, remoteAbs) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(localAbs, remoteAbs, (e) => {
        sftp.end()
        e ? reject(e) : resolve()
      })
    })
  })
}

function exec(conn, command, timeout = 180000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error('timeout'))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve({ stdout, stderr }) : reject(new Error(stderr || stdout || `exit ${code}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

console.log('==> 本地构建 frontend（不连服务器）')
await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))

const stamp = Date.now()
const beTar = path.join(os.tmpdir(), `backend-src-${stamp}.tgz`)
const feTar = path.join(os.tmpdir(), `frontend-dist-${stamp}.tgz`)
await run('tar', ['-czf', beTar, '-C', path.join(root, 'backend'), 'src'], root)
await run('tar', ['-czf', feTar, '-C', path.join(root, 'frontend'), 'dist'], root)

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
console.log('==> 连接服务器，不上传数据库')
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

try {
  console.log('==> 清理 /tmp 旧包，备份改放到磁盘 /var/tmp')
  await exec(conn, `
    set -e
    rm -rf /tmp/hg-bak-* /tmp/backend-src.tgz /tmp/frontend-dist.tgz /tmp/wedding-*.tgz
    mkdir -p /var/tmp/hg-bak-${stamp} /var/tmp/hg-incoming
    tar -czf /var/tmp/hg-bak-${stamp}/backend-src.tgz -C ${APP}/backend src
    echo BACKUP_OK
  `)
  console.log('==> 上传程序包到 /var/tmp')
  await put(conn, beTar, '/var/tmp/hg-incoming/backend-src.tgz')
  await put(conn, feTar, '/var/tmp/hg-incoming/frontend-dist.tgz')
  console.log('==> 解包并重启')
  await exec(conn, `
    set -e
    cd ${APP}/backend && tar -xzf /var/tmp/hg-incoming/backend-src.tgz && rm -f /var/tmp/hg-incoming/backend-src.tgz
    cd ${APP}/frontend && rm -rf dist && tar -xzf /var/tmp/hg-incoming/frontend-dist.tgz && rm -f /var/tmp/hg-incoming/frontend-dist.tgz
    test -f dist/wedding-showcase/dy-jiaying.mp4
    grep -q skill_remake ${APP}/backend/src/services/wedding-film.ts
    systemctl restart hongguoduanju
  `, 300000)
  await exec(conn, `
    set -e
    for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 30; do
      curl -sf http://127.0.0.1:5679/api/v1/health >/dev/null && break
      sleep 1
    done
    systemctl is-active hongguoduanju
    curl -sf http://127.0.0.1:5679/api/v1/health; echo
    echo -n "wedding_meta:"
    curl -sS -o /dev/null -w "%{http_code}" http://127.0.0.1:5679/api/v1/wedding-film/meta; echo
    test -f ${APP}/backend/src/routes/wedding-film.ts
    APP=${APP} python3 -c "import sqlite3,os; p=os.environ['APP']+'/data/huobao_drama.db'; db=sqlite3.connect('file:'+p+'?mode=ro', uri=True); names=[r[0] for r in db.execute(\\"select name from sqlite_master where name like 'wedding_film%'\\")]; print('WEDDING_TABLES', names); assert 'wedding_film_orders' in names and 'wedding_film_shots' in names"
  `, 120000)
} finally {
  conn.end()
  try { fs.unlinkSync(beTar) } catch { /* ignore */ }
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
}

console.log('wedding film live for admins, database not uploaded')
