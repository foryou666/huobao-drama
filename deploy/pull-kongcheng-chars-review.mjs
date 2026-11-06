/**
 * 拉取线上 drama45 全部角色立绘到本地审阅
 */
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
const OUT = path.join(root, 'data/tmp/kongcheng-char-review')
fs.mkdirSync(OUT, { recursive: true })

const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = '', stderr = ''
      const timer = setTimeout(() => { stream.close(); reject(new Error('timeout')) }, timeout)
      stream.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve({ stdout, stderr })
        else reject(new Error(`exit ${code}\n${stderr || stdout}`))
      })
      stream.on('data', (d) => { stdout += d })
      stream.stderr.on('data', (d) => { stderr += d })
    })
  })
}

function getSftp(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
  })
}

function fastGet(sftp, remote, local) {
  return new Promise((resolve, reject) => {
    sftp.fastGet(remote, local, (err) => (err ? reject(err) : resolve()))
  })
}

const conn = await connect()
try {
  const { stdout } = await exec(conn, `cd ${APP}/backend && npx --yes tsx -e "import Database from 'better-sqlite3'; const db=new Database('../data/huobao_drama.db',{readonly:true}); const rows=db.prepare(\\"SELECT id,name,image_url,local_path FROM characters WHERE drama_id=45 AND (deleted_at IS NULL OR deleted_at='') ORDER BY id\\").all(); console.log(JSON.stringify(rows)); db.close();"`)
  const rows = JSON.parse(stdout.trim().split('\n').filter(Boolean).pop())
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(rows, null, 2))
  console.log('chars', rows.length)
  const sftp = await getSftp(conn)
  for (const r of rows) {
    const raw = String(r.local_path || r.image_url || '').replace(/^\/+/, '')
    if (!raw) { console.log('skip empty', r.name); continue }
    const remote = raw.startsWith('static/') ? `${APP}/data/${raw}` : `${APP}/data/static/${raw}`
    const safe = String(r.name).replace(/[\\/:*?"<>|]/g, '_')
    const local = path.join(OUT, `${r.id}_${safe}.png`)
    try {
      await fastGet(sftp, remote, local)
      console.log('ok', r.id, r.name, fs.statSync(local).size)
    } catch (err) {
      console.log('FAIL', r.id, r.name, err.message)
    }
  }
  sftp.end()
} finally {
  conn.end()
}
