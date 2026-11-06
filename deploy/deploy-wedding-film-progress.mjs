/**
 * 只更新婚礼微电影页面代码（index.html / 200 / 404 / _nuxt）。
 * 不重启服务，不动线上样片视频，不上传数据库。
 * /tmp 是内存盘，包放 /var/tmp。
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
process.env.ALLOW_UPLOAD_DB = '0'
process.env.NUXT_IGNORE_LOCK = '1'

const page = fs.readFileSync(path.join(root, 'frontend/app/pages/wedding-film/index.vue'), 'utf8')
if (!page.includes('wf-gallery') || !page.includes('html[data-theme="light"]') || !page.includes('music_disclaimer_accepted')) {
  console.error('婚礼页面缺少样片墙、浅色主题或音乐版权声明，中止')
  process.exit(1)
}

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: 'inherit', shell: true, env: process.env })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

await run('npm', ['run', 'generate:dist'], path.join(root, 'frontend'))
const dist = path.join(root, 'frontend', 'dist')
const feTar = path.join(os.tmpdir(), `frontend-code-${Date.now()}.tgz`)
const posters = fs.readdirSync(path.join(dist, 'wedding-showcase'))
  .filter((name) => name.endsWith('.jpg'))
  .map((name) => `wedding-showcase/${name}`)
await run('tar', ['-czf', feTar, '-C', dist, 'index.html', '200.html', '404.html', '_nuxt', ...posters], root)

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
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
  })
})

function put(localAbs, remoteAbs) {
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

function exec(command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      stream.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
      stream.on('data', (d) => process.stdout.write(d))
      stream.stderr.on('data', (d) => process.stderr.write(d))
    })
  })
}

try {
  await exec('mkdir -p /var/tmp/hg-incoming')
  await put(feTar, '/var/tmp/hg-incoming/frontend-code.tgz')
  await exec(`set -e
cd ${APP}/frontend
tar -xzf /var/tmp/hg-incoming/frontend-code.tgz -C dist
rm -f /var/tmp/hg-incoming/frontend-code.tgz
test -f dist/index.html
test -f dist/wedding-showcase/dy-jiaying.mp4
echo DIST_OK`)
} finally {
  conn.end()
  try { fs.unlinkSync(feTar) } catch { /* ignore */ }
}
console.log('frontend code updated, service not restarted')
