/**
 * 剧本助手：对话内直接出图/出视频（走本站积分），同步 backend + frontend
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn, execFileSync } from 'child_process'
import { Client } from 'ssh2'
import os from 'os'
import zlib from 'zlib'
import { pipeline } from 'stream/promises'
import { createReadStream, createWriteStream } from 'fs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'

for (const line of fs.readFileSync(path.join(deployDir, '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
  if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
}
if (!process.env.DEPLOY_SSH_PASSWORD) {
  console.error('缺少 DEPLOY_SSH_PASSWORD')
  process.exit(1)
}

const required = [
  'backend/src/services/script-assistant-media.ts',
  'backend/src/services/script-assistant.ts',
  'backend/src/routes/script-assistant.ts',
  'frontend/app/pages/script-assistant/index.vue',
]
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) {
    console.error('缺少', rel)
    process.exit(1)
  }
}
const mediaSrc = fs.readFileSync(path.join(root, 'backend/src/services/script-assistant-media.ts'), 'utf8')
if (!mediaSrc.includes('runScriptAssistantImageGeneration') || !mediaSrc.includes('runScriptAssistantVideoGeneration')) {
  console.error('script-assistant-media 未就绪')
  process.exit(1)
}

console.log('==> build frontend (nuxt build → sync .output/public → dist)')
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const feDir = path.join(root, 'frontend')
execFileSync(npmCmd, ['run', 'build'], {
  cwd: feDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, NUXT_IGNORE_LOCK: '1' },
})
// nuxt build 产物在 .output/public；旧 dist 不会自动更新，必须同步
execFileSync(process.execPath, [path.join(feDir, 'scripts', 'sync-dist.mjs')], {
  cwd: feDir,
  stdio: 'inherit',
})

const stamp = Date.now()
const feTgz = path.join(os.tmpdir(), `sa-fe-${stamp}.tgz`)
const feTar = feTgz.replace(/\.tgz$/, '.tar')
const distDir = path.join(feDir, 'dist')
const marker = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')
if (!fs.existsSync(path.join(feDir, '.output', 'public'))) {
  console.error('缺少 .output/public')
  process.exit(1)
}
await new Promise((resolve, reject) => {
  const tar = spawn('tar', ['-cf', feTar, '-C', distDir, '.'], { stdio: 'inherit' })
  tar.on('exit', (c) => (c === 0 ? resolve() : reject(new Error('tar frontend'))))
})
await pipeline(createReadStream(feTar), zlib.createGzip({ level: 6 }), createWriteStream(feTgz))
fs.unlinkSync(feTar)
console.log('frontend dist marker bytes', marker.length)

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
    conn.connect({ ...cfg, readyTimeout: 120000 })
  })
}

function exec(conn, command, { timeout = 180000 } = {}) {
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

const conn = await connect()
try {
  for (const rel of [
    'backend/src/services/script-assistant-media.ts',
    'backend/src/services/script-assistant.ts',
    'backend/src/routes/script-assistant.ts',
  ]) {
    const base = path.basename(rel)
    const tmp = `/tmp/${base}`
    await upload(conn, path.join(root, rel), tmp)
    await exec(conn, `mkdir -p ${APP}/${path.dirname(rel).replace(/\\/g, '/')} && mv ${tmp} ${APP}/${rel.replace(/\\/g, '/')} && echo UP_${base}`)
  }

  await upload(conn, feTgz, `/tmp/sa-fe-${stamp}.tgz`)
  fs.unlinkSync(feTgz)

  await exec(conn, `
set -e
APP=${APP}
rm -rf $APP/frontend/dist && mkdir -p $APP/frontend/dist
tar -xzf /tmp/sa-fe-${stamp}.tgz -C $APP/frontend/dist
rm -f /tmp/sa-fe-${stamp}.tgz
systemctl restart hongguoduanju
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  sleep 2
  curl -sS -m 5 -o /dev/null http://127.0.0.1:5679/api/v1/health && break
done
systemctl is-active hongguoduanju
grep -q runScriptAssistantImageGeneration $APP/backend/src/services/script-assistant-media.ts && echo BE_IMG_OK
grep -q runScriptAssistantVideoGeneration $APP/backend/src/services/script-assistant-media.ts && echo BE_VID_OK
grep -q runScriptAssistantMusicGeneration $APP/backend/src/services/script-assistant-media.ts && echo BE_MUSIC_OK
grep -q looksLikeGenerateRequest $APP/backend/src/services/script-assistant.ts && echo BE_CHAT_OK
grep -Rql '背景音乐生成中' $APP/frontend/dist && echo FE_MUSIC_OK || true
curl -sS -m 8 -o /dev/null -w 'HEALTH_%{http_code}\\n' http://127.0.0.1:5679/api/v1/health
curl -sS -m 8 -o /dev/null -w 'META_%{http_code}\\n' http://127.0.0.1:5679/api/v1/script-assistant/meta
`)
  console.log('\n==> 剧本助手出图/出视频/配乐已部署')
} finally {
  conn.end()
}
