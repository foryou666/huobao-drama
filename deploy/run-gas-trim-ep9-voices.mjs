import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawnSync, execFileSync } from 'child_process'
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

/** 三音轨合计≤15s → 每人≤4.8s */
const FILES = [
  { remote: `${APP}/data/static/audio/13950299-7e92-412d-b109-3c3b380723b4.wav`, outRel: 'static/audio/gas-voice-yuanxiao-5s.wav', max: 4.8, fmt: 'wav' },
  { remote: `${APP}/data/static/assets/2a9f0055-0f48-494b-9849-f4e32d43c412.mp3`, outRel: 'static/audio/gas-voice-shenzhou-5s.mp3', max: 4.8, fmt: 'mp3' },
  { remote: `${APP}/data/static/assets/ce96f1fe-c19b-4a9b-821e-6648be691d67.mp3`, outRel: 'static/audio/gas-voice-caiguodong-5s.mp3', max: 4.8, fmt: 'mp3' },
]

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})
const s = await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
})

for (const f of FILES) {
  const localSrc = path.join(tmp, path.basename(f.remote))
  const localOut = path.join(tmp, path.basename(f.outRel))
  await new Promise((resolve, reject) => {
    s.fastGet(f.remote, localSrc, (e) => (e ? reject(e) : resolve()))
  })
  const args = f.fmt === 'wav'
    ? ['-y', '-i', localSrc, '-t', String(f.max), '-ac', '1', '-ar', '24000', localOut]
    : ['-y', '-i', localSrc, '-t', String(f.max), '-ac', '1', '-ar', '24000', '-b:a', '64k', localOut]
  const r = spawnSync(ffmpegPath.path, args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error((r.stderr || 'ffmpeg fail').slice(0, 400))
  const remoteOut = `${APP}/data/${f.outRel}`
  await new Promise((resolve, reject) => {
    conn.exec(`mkdir -p $(dirname ${remoteOut})`, (err, stream) => {
      if (err) return reject(err)
      stream.on('close', () => resolve())
    })
  })
  await new Promise((resolve, reject) => {
    s.fastPut(localOut, remoteOut, (e) => (e ? reject(e) : resolve()))
  })
  console.log('ok', f.outRel, fs.statSync(localOut).size)
}
s.end()
conn.end()
console.log('DONE ep9 voices')
