import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT = process.env.OUT_DIR || 'C:\\lingjing\\重回事故前我停了整个城市的燃气\\视频素材'
const ID = Number(process.env.VIDEO_ID || 11337)
const EP = process.env.EP || '8'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}
fs.mkdirSync(OUT, { recursive: true })
const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000 })
})
function exec(command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = '', stderr = ''
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
      stream.on('close', (code) => code === 0 ? resolve(stdout) : reject(new Error(stderr || stdout || String(code))))
    })
  })
}
const out = await exec(`cd ${APP}/backend && node -e "const Database=require('better-sqlite3');const db=new Database('${APP}/data/huobao_drama.db');const r=db.prepare('SELECT id,local_path,video_url,status FROM video_generations WHERE id=${ID}').get();console.log(JSON.stringify(r))"`)
const row = JSON.parse(out.trim().split(/\n/).filter(Boolean).pop())
console.log('row', row)
if (row.status !== 'completed' || !row.local_path) throw new Error('not ready')
const dest = path.join(OUT, `${EP}-${ID}.mp4`)
const remote = `${APP}/data/${String(row.local_path).replace(/^\/+/, '')}`
await new Promise((resolve, reject) => {
  conn.sftp((err, sftp) => {
    if (err) return reject(err)
    sftp.fastGet(remote, dest, (e) => { sftp.end(); e ? reject(e) : resolve() })
  })
})
console.log('saved', dest, fs.statSync(dest).size)
conn.end()
