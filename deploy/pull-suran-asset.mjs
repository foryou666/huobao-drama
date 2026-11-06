import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy/.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}
const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const outLocal = path.join(root, 'data/tmp/suran-asset-check.png')
const conn = new Client()
await new Promise((res, rej) => {
  conn.on('ready', res); conn.on('error', rej)
  conn.connect({ host: process.env.DEPLOY_SSH_HOST || '8.160.163.57', port: Number(process.env.DEPLOY_SSH_PORT || 22), username: process.env.DEPLOY_SSH_USER || 'root', password: process.env.DEPLOY_SSH_PASSWORD || '', readyTimeout: 30000 })
})
let remotePath = ''
await new Promise((res, rej) => {
  conn.exec(`cd ${APP}/backend && npx --yes tsx -e "import Database from 'better-sqlite3'; const db=new Database('../data/huobao_drama.db',{readonly:true}); const r=db.prepare(\\"SELECT id,name,image_url,local_path FROM characters WHERE drama_id=45 AND name='苏然' AND (deleted_at IS NULL OR deleted_at='') LIMIT 1\\").get(); console.log(JSON.stringify(r)); db.close();"`, (e, s) => {
    if (e) return rej(e)
    let o = ''
    s.on('data', (d) => { o += d; process.stdout.write(d) })
    s.stderr.on('data', (d) => process.stderr.write(d))
    s.on('close', () => {
      try {
        const r = JSON.parse(o.trim().split('\n').filter(Boolean).pop())
        const raw = String(r.local_path || r.image_url || '').replace(/^\/+/, '')
        remotePath = raw.startsWith('static/') ? `${APP}/data/${raw}` : `${APP}/data/static/${raw}`
        res()
      } catch (err) { rej(err) }
    })
  })
})
console.log('remote', remotePath)
await new Promise((res, rej) => {
  conn.sftp((e, sftp) => {
    if (e) return rej(e)
    fs.mkdirSync(path.dirname(outLocal), { recursive: true })
    sftp.fastGet(remotePath, outLocal, (err) => {
      sftp.end()
      if (err) rej(err)
      else { console.log('saved', outLocal, fs.statSync(outLocal).size); res() }
    })
  })
})
conn.end()
