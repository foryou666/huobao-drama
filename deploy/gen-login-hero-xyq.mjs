import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const deployDir = path.join(root, 'deploy')

function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}

const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}

function run(args, timeout = 420000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: deployDir,
      stdio: 'inherit',
      env: process.env,
    })
    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`timeout ${args.join(' ')}`))
    }, timeout)
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(`exit ${code}: ${args.join(' ')}`))
    })
  })
}

const localScript = path.join(root, 'backend/scripts/_login_hero_xyq.mjs')
const remoteScript = '/opt/hongguoduanju/backend/scripts/_login_hero_xyq.mjs'
const ff = '/opt/hongguoduanju/backend/node_modules/ffmpeg-static/ffmpeg'
const remoteMp4 = '/tmp/login-hero.mp4'
const remoteJpg = '/tmp/login-hero.jpg'
const outJson = '/tmp/login-hero-xyq.json'

await run(['remote.mjs', 'upload', localScript, remoteScript], 60000)
await run(['remote.mjs', 'exec', `cd /opt/hongguoduanju/backend && node --import tsx scripts/_login_hero_xyq.mjs`], 420000)

const pack = `
set -e
python3 - <<'PY'
import json, urllib.request
p=json.load(open('${outJson}'))
url=p['videoUrl']
print('download', url[:120])
urllib.request.urlretrieve(url, '/tmp/login-hero-src.mp4')
print('src bytes', __import__('os').path.getsize('/tmp/login-hero-src.mp4'))
PY
${ff} -hide_banner -i /tmp/login-hero-src.mp4 2>&1 | sed -n '1,18p' || true
${ff} -y -i /tmp/login-hero-src.mp4 -an -c:v copy -movflags +faststart ${remoteMp4}
${ff} -y -ss 2 -i ${remoteMp4} -frames:v 1 -q:v 2 ${remoteJpg}
ls -lh ${remoteMp4} ${remoteJpg}
`

await run(['remote.mjs', 'exec', pack], 180000)
await run(['remote.mjs', 'download', remoteMp4, 'frontend/app/assets/login/hero.mp4'], 120000)
await run(['remote.mjs', 'download', remoteJpg, 'frontend/app/assets/login/hero.jpg'], 60000)
console.log('login hero ready')
