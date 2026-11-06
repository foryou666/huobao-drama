import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'

const deployDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../deploy')
function loadEnvFile(p) {
  const o = {}
  if (!fs.existsSync(p)) return o
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/)
    if (!m) continue
    o[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
  return o
}
const env = { ...loadEnvFile(path.join(deployDir, '.env')), ...process.env }
for (const [k, v] of Object.entries(env)) {
  if (v != null && process.env[k] == null) process.env[k] = String(v)
}
function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['remote.mjs', ...args], {
      cwd: deployDir, stdio: 'inherit', env: process.env, shell: false,
    })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))))
  })
}

await run([
  'exec',
  `FF=/opt/hongguoduanju/backend/node_modules/ffmpeg-static/ffmpeg
mkdir -p /tmp/8492_frames
for t in 1 4 7 10 13; do
  "$FF" -y -ss $t -i /opt/hongguoduanju/data/static/videos/94cb707b-199d-4d2b-bba3-e340f0f29406.mp4 -frames:v 1 /tmp/8492_frames/t$t.jpg
done
ls -l /tmp/8492_frames`,
])
for (const name of ['t1.jpg', 't4.jpg', 't7.jpg', 't10.jpg', 't13.jpg']) {
  await run(['download', `/tmp/8492_frames/${name}`, `backend/scripts/_8492_frames/${name}`])
}
