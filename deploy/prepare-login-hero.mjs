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

function run(args, timeout = 180000) {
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

const ff = '/opt/hongguoduanju/backend/node_modules/ffmpeg-static/ffmpeg'
const src = '/opt/hongguoduanju/data/static/videos/6b3601ad-8115-45a8-919e-6267fbf1b9a1.mp4'
const remoteMp4 = '/tmp/login-hero.mp4'
const remoteJpg = '/tmp/login-hero.jpg'
const localDir = path.join(root, 'frontend/app/assets/login')
fs.mkdirSync(localDir, { recursive: true })

const transcode = `${ff} -y -i ${src} -an -vf "scale=1920:1080:flags=lanczos" -c:v libx264 -preset slow -tune film -crf 16 -profile:v high -pix_fmt yuv420p -movflags +faststart ${remoteMp4} && ${ff} -y -ss 6 -i ${remoteMp4} -frames:v 1 -q:v 2 ${remoteJpg} && ls -lh ${remoteMp4} ${remoteJpg}`

await run(['remote.mjs', 'exec', transcode], 300000)
await run(['remote.mjs', 'download', remoteMp4, 'frontend/app/assets/login/hero.mp4'], 120000)
await run(['remote.mjs', 'download', remoteJpg, 'frontend/app/assets/login/hero.jpg'], 60000)
console.log('ready', path.join(localDir, 'hero.mp4'))
