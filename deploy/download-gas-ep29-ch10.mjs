import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'
import https from 'https'
import http from 'http'

const deployDir = path.dirname(fileURLToPath(import.meta.url))
const text = fs.readFileSync(path.join(deployDir, '.env'), 'utf8')
for (const line of text.split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT = process.env.OUT_DIR || 'C:\\lingjing\\重回事故前我停了整个城市的燃气\\视频素材'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}
fs.mkdirSync(OUT, { recursive: true })

const summary = JSON.parse(fs.readFileSync(path.join(deployDir, '_tmp_gas_ep29_ch10_result.json'), 'utf8'))
const items = (summary.results || []).filter((r) => r.status === 'completed' && r.video_id)

function httpGetToFile(url, dest) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http
    const file = fs.createWriteStream(dest)
    const req = mod.get(url, { timeout: 300000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close()
        try { fs.unlinkSync(dest) } catch {}
        return httpGetToFile(res.headers.location, dest).then(resolve, reject)
      }
      if (res.statusCode !== 200) {
        file.close()
        try { fs.unlinkSync(dest) } catch {}
        return reject(new Error('http ' + res.statusCode))
      }
      res.pipe(file)
      file.on('finish', () => { file.close(); resolve() })
    })
    req.on('error', reject)
  })
}

const conn = new Client()
await new Promise((resolve, reject) => {
  conn.on('ready', resolve).on('error', reject).connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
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
function download(remote, local) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastGet(remote, local, (e) => { sftp.end(); e ? reject(e) : resolve() })
    })
  })
}

for (const item of items) {
  const dest = path.join(OUT, `29-${item.video_id}.mp4`)
  if (fs.existsSync(dest) && fs.statSync(dest).size > 100000) {
    console.log('exists', dest)
    continue
  }
  const out = await exec(`cd ${APP}/backend && node -e "const Database=require('better-sqlite3');const db=new Database('${APP}/data/huobao_drama.db');const r=db.prepare('SELECT id,local_path,video_url,status FROM video_generations WHERE id=${item.video_id}').get();console.log(JSON.stringify(r))"`)
  const row = JSON.parse(String(out).trim().split(/\n/).pop())
  console.log('row', row.id, row.status, row.local_path)
  if (row.local_path) {
    const remote = path.posix.join(APP, 'data', row.local_path.replace(/^\/+/, ''))
    try {
      await download(remote, dest)
      console.log('sftp', dest, fs.statSync(dest).size)
      continue
    } catch (e) {
      console.log('sftp fail', e.message)
    }
  }
  const url = row.video_url || item.video_url
  if (url) {
    await httpGetToFile(url, dest)
    console.log('http', dest, fs.statSync(dest).size)
  }
}

// 旧纯文生废片改名备份，避免误用
for (const oldId of [11577, 11578, 11579]) {
  const oldPath = path.join(OUT, `29-${oldId}.mp4`)
  const bak = path.join(OUT, `29-${oldId}-textonly-discard.mp4`)
  if (fs.existsSync(oldPath) && !fs.existsSync(bak)) {
    fs.renameSync(oldPath, bak)
    console.log('renamed_discard', oldPath, '->', bak)
  }
}

conn.end()
console.log('download done')
