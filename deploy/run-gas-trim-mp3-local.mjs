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
const tmp = path.join(deployDir, '_tmp_voice_trim')
fs.mkdirSync(tmp, { recursive: true })

const FILES = [
  { remote: `${APP}/data/static/assets/356cc7b1-2683-486e-9063-96dcd88dd32e.mp3`, outRel: 'static/audio/gas-voice-qiyue-5s.mp3', max: 4.8 },
  { remote: `${APP}/data/static/assets/0b2dec01-8313-4ead-8ced-acd0be38efc9.mp3`, outRel: 'static/audio/gas-voice-zhengye-5s.mp3', max: 4.8 },
]

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})

function sftp() {
  return new Promise((resolve, reject) => {
    conn.sftp((err, s) => (err ? reject(err) : resolve(s)))
  })
}

const s = await sftp()
for (const f of FILES) {
  const localSrc = path.join(tmp, path.basename(f.remote))
  const localOut = path.join(tmp, path.basename(f.outRel))
  await new Promise((resolve, reject) => {
    s.fastGet(f.remote, localSrc, (e) => (e ? reject(e) : resolve()))
  })
  const r = spawnSync(ffmpegPath.path, ['-y', '-i', localSrc, '-t', String(f.max), '-ac', '1', '-ar', '24000', '-b:a', '64k', localOut], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr || 'ffmpeg fail')
  const remoteOut = `${APP}/data/${f.outRel}`
  // ensure dir
  await new Promise((resolve, reject) => {
    conn.exec(`mkdir -p $(dirname ${remoteOut})`, (err, stream) => {
      if (err) return reject(err)
      stream.on('close', () => resolve())
    })
  })
  await new Promise((resolve, reject) => {
    s.fastPut(localOut, remoteOut, (e) => (e ? reject(e) : resolve()))
  })
  console.log('uploaded', f.outRel, 'bytes', fs.statSync(localOut).size)
}
s.end()
conn.end()
console.log('DONE mp3 trim upload')
