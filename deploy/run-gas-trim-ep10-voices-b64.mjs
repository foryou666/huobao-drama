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
const tmp = path.join(deployDir, '_tmp_voice_trim_ep10')
fs.mkdirSync(tmp, { recursive: true })

const FILES = [
  { remote: `${APP}/data/static/assets/7b118ca6-0314-4d12-9af0-b270a615599c.mp3`, outRel: 'static/audio/gas-voice-qianyongfu-5s.mp3', local: 'qian.mp3' },
  { remote: `${APP}/data/static/assets/042a5190-ae14-4a2d-9a3f-b322d146b0fd.mp3`, outRel: 'static/audio/gas-voice-laopan-5s.mp3', local: 'pan.mp3' },
  { remote: `${APP}/data/static/assets/356cc7b1-2683-486e-9063-96dcd88dd32e.mp3`, outRel: 'static/audio/gas-voice-qiyue-5s.mp3', local: 'qi.mp3' },
  { remote: `${APP}/data/static/assets/0b2dec01-8313-4ead-8ced-acd0be38efc9.mp3`, outRel: 'static/audio/gas-voice-zhengye-5s.mp3', local: 'zheng.mp3' },
  { remote: `${APP}/data/static/assets/bc3c0f6d-6141-46fd-933f-fb65fe3658e2.mp3`, outRel: 'static/audio/gas-voice-cenyu-5s.mp3', local: 'cen.mp3' },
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
  const localOut = path.join(tmp, f.local.replace(/\.mp3$/, '5.mp3'))
  fs.writeFileSync(localSrc, buf)
  const r = spawnSync(ffmpegPath.path, ['-y', '-i', localSrc, '-t', '4.8', '-ac', '1', '-ar', '24000', '-b:a', '64k', localOut], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error((r.stderr || 'ffmpeg fail').slice(0, 400))
  const outB64 = fs.readFileSync(localOut).toString('base64')
  const remoteOut = `${APP}/data/${f.outRel}`
  const py = `import pathlib,base64;p=pathlib.Path(r'${remoteOut}');p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(base64.b64decode('''${outB64}'''));print(p.name,p.stat().st_size)`
  await exec(`python3 -c "${py.replace(/"/g, '\\"')}"`)
  console.log('ok', f.outRel)
}
conn.end()
console.log('DONE_EP10_VOICES')
