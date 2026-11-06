/** 上传已构建的 frontend/dist（不重新 build） */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const raw = fs.readFileSync(path.join(deployDir, '.env'))
for (const line of raw.toString('latin1').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (!m) continue
  if (process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const distDir = path.join(root, 'frontend', 'dist')
if (!fs.existsSync(path.join(distDir, '_nuxt'))) {
  console.error('缺少 frontend/dist/_nuxt，请先 generate:dist')
  process.exit(1)
}
const page = fs.readFileSync(path.join(root, 'frontend/app/pages/tools/viral-remake.vue'), 'utf8')
if (!page.includes('复刻作品') || !page.includes('openFeedPreview') || page.includes('预计扣除') || page.includes('示例视频')) {
  console.error('页面未就绪（需作品流放大预览、无预计扣除/示例视频）')
  process.exit(1)
}
const distJs = fs.readdirSync(path.join(distDir, '_nuxt')).filter(f => f.endsWith('.js'))
const hasFeed = distJs.some((f) => {
  try {
    const text = fs.readFileSync(path.join(distDir, '_nuxt', f), 'utf8')
    return text.includes('复刻作品') && text.includes('点击放大') && !text.includes('预计扣除')
  } catch {
    return false
  }
})
if (!hasFeed) {
  console.error('frontend/dist 未包含作品流放大预览，请先 npm run generate:dist')
  process.exit(1)
}

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 10000 })
  })
}

function exec(conn, command, { timeout = 300000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout ${timeout}`))
      }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => {
        sftp.end()
        if (e) reject(e)
        else resolve()
      })
    })
  })
}

const tmpTar = path.join(deployDir, `frontend-dist-${Date.now()}.tgz`)
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-czf', tmpTar, '-C', path.join(root, 'frontend'), 'dist'], { stdio: 'inherit' })
  tar.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`tar exit ${code}`))))
})

const conn = await connect()
try {
  console.log('==> 上传 frontend/dist')
  await upload(conn, tmpTar, '/tmp/frontend-dist.tgz')
  await exec(conn, `
    cd ${APP}/frontend && rm -rf dist && tar -xzf /tmp/frontend-dist.tgz && rm -f /tmp/frontend-dist.tgz
    grep -R --include='*.js' -l '积分/秒' ${APP}/frontend/dist/_nuxt | head -2
    systemctl restart hongguoduanju
    for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
      sleep 2
      curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
    done
    curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
    echo CREDITS_HINT_OK
  `)
  console.log('\n==> 扣费文案已改为积分口径')
} finally {
  try { fs.unlinkSync(tmpTar) } catch { /* ignore */ }
  conn.end()
}
