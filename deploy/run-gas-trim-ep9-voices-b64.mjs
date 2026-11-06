import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'
import { Client } from 'ssh2'
import ffmpegPath from '@ffmpeg-installer/ffmpeg'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}
const tmp = path.join(deployDir, '_tmp_voice_trim_ep9')
fs.mkdirSync(tmp, { recursive: true })

const FILES = [
  { remote: `${APP}/data/static/assets/2a9f0055-0f48-494b-9849-f4e32d43c412.mp3`, outRel: 'static/audio/gas-voice-shenzhou-5s.mp3', local: 'shen.mp3', out: 'shen5.mp3' },
  { remote: `${APP}/data/static/assets/ce96f1fe-c19b-4a9b-821e-6648be691d67.mp3`, outRel: 'static/audio/gas-voice-caiguodong-5s.mp3', local: 'cai.mp3', out: 'cai5.mp3' },
]

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})
function exec(command, timeout = 120000) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      let stdout = Buffer.alloc(0)
      let stderr = ''
      stream.on('data', (d) => { stdout = Buffer.concat([stdout, d]) })
      stream.stderr.on('data', (d) => { stderr += d })
      stream.on('close', (code) => {
        clearTimeout(timer)
        code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout.toString() || `exit ${code}`))
      })
    })
  })
}

for (const f of FILES) {
  console.log('pull', f.local)
  const b64 = (await exec(`base64 -w0 "${f.remote}"`)).toString('utf8').trim()
  const buf = Buffer.from(b64, 'base64')
  const localSrc = path.join(tmp, f.local)
  const localOut = path.join(tmp, f.out)
  fs.writeFileSync(localSrc, buf)
  console.log('got', f.local, buf.length)
  const r = spawnSync(ffmpegPath.path, ['-y', '-i', localSrc, '-t', '4.8', '-ac', '1', '-ar', '24000', '-b:a', '64k', localOut], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error((r.stderr || 'ffmpeg fail').slice(0, 500))
  const outB64 = fs.readFileSync(localOut).toString('base64')
  const remoteOut = `${APP}/data/${f.outRel}`
  // write via python to avoid huge shell args issues for small files (~40k)
  const py = `import pathlib,base64;p=pathlib.Path('${remoteOut}');p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(base64.b64decode('''${outB64}'''));print(p,p.stat().st_size)`
  await exec(`python3 -c "${py.replace(/"/g, '\\"')}"`)
  console.log('uploaded', f.outRel)
}
conn.end()
console.log('DONE_B64_TRIM')
