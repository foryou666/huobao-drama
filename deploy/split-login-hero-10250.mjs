/**
 * 将 #10250（30s / 5×6s）拆成多段登录背景，写入 frontend/app/assets/login/
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { spawn } from 'child_process'
import { createRequire } from 'module'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(root, 'backend/package.json'))
const ffmpegPath = require('ffmpeg-static')
const ffprobePath = require('ffprobe-static').path

const src = path.join(root, 'data/tmp/login-hero-ch11-30s.mp4')
const outDir = path.join(root, 'frontend/app/assets/login')
const SEGMENTS = 5
const SEG_SEC = 6

if (!fs.existsSync(src)) {
  console.error('缺少源片', src)
  process.exit(1)
}
if (!ffmpegPath) {
  console.error('缺少 ffmpeg-static')
  process.exit(1)
}

fs.mkdirSync(outDir, { recursive: true })

function run(bin, args, label) {
  return new Promise((resolve, reject) => {
    console.log(`\n==> ${label}`)
    const child = spawn(bin, args, { stdio: 'inherit' })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${label} exit ${code}`))))
  })
}

if (ffprobePath) {
  await run(ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', src], 'ffprobe')
}

for (let i = 0; i < SEGMENTS; i++) {
  const start = i * SEG_SEC
  const out = path.join(outDir, `hero-${i + 1}.mp4`)
  await run(
    ffmpegPath,
    [
      '-y',
      '-ss', String(start),
      '-t', String(SEG_SEC),
      '-i', src,
      '-an',
      '-vf', 'scale=1920:1080:flags=lanczos:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '20',
      '-profile:v', 'high',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      out,
    ],
    `segment ${i + 1}/${SEGMENTS} @ ${start}s`,
  )
}

const first = path.join(outDir, 'hero-1.mp4')
const poster = path.join(outDir, 'hero.jpg')
await run(
  ffmpegPath,
  ['-y', '-ss', '0.8', '-i', first, '-frames:v', '1', '-q:v', '2', poster],
  'poster',
)

fs.copyFileSync(first, path.join(outDir, 'hero.mp4'))

const files = fs.readdirSync(outDir).filter((n) => /^hero(-\d+)?\.(mp4|jpg)$/.test(n)).sort()
for (const name of files) {
  const p = path.join(outDir, name)
  console.log(name, fs.statSync(p).size)
}
console.log('done ->', outDir)
console.log('source', pathToFileURL(src).href)
