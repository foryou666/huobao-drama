/**
 * 仅推送指定角色到线上《请别叫醒我》
 * 用法: KONGCHENG_CHAR_ONLY=乘务同事 node deploy/push-kongcheng-chars-only.mjs
 */
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const OUT_ROOT = process.env.KONGCHENG_OUT || 'Z:\\听不懂人话的空乘'
const TITLE = '请别叫醒我'
const ONLY = new Set(
  String(process.env.KONGCHENG_CHAR_ONLY || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function uuid() {
  return crypto.randomUUID()
}

const dir = path.join(OUT_ROOT, '角色')
const chars = fs.readdirSync(dir)
  .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
  .map((f) => {
    const name = path.basename(f, path.extname(f))
    return { name, abs: path.join(dir, f), rel: `static/images/kongcheng-char-${uuid()}.png` }
  })
  .filter((c) => !ONLY.size || ONLY.has(c.name))

if (!chars.length) throw new Error('no chars matched: ' + [...ONLY].join(','))
console.log('chars', chars.map((c) => c.name).join(', '))

const pack = {
  title: TITLE,
  characters: chars.map((c) => ({
    name: c.name,
    role: 'character',
    description: c.name,
    appearance: c.name,
    image_url: c.rel,
    local_path: c.rel,
  })),
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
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
      stream.on('data', (d) => { stdout += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { stderr += d; process.stderr.write(d) })
    })
  })
}

function getSftp(conn) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => (err ? reject(err) : resolve(sftp)))
  })
}

function fastPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => (err ? reject(err) : resolve()))
  })
}

function uploadText(sftp, remotePath, text) {
  return new Promise((resolve, reject) => {
    const w = sftp.createWriteStream(remotePath)
    w.on('close', resolve)
    w.on('error', reject)
    w.end(Buffer.from(text, 'utf8'))
  })
}

const py = `
import json, sqlite3, datetime
from pathlib import Path
APP = ${JSON.stringify(APP)}
TITLE = ${JSON.stringify(TITLE)}
pack = json.loads(Path("/tmp/kongcheng-chars-only/pack.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
row = cur.execute("SELECT id FROM dramas WHERE title=? AND deleted_at IS NULL", (TITLE,)).fetchone()
if not row: raise SystemExit("drama missing")
DRAMA_ID = row[0]
out = []
for i, c in enumerate(pack.get("characters") or []):
    row = cur.execute("SELECT id FROM characters WHERE drama_id=? AND name=? ORDER BY id DESC LIMIT 1", (DRAMA_ID, c["name"])).fetchone()
    if row:
        cid = row[0]
        cur.execute("""UPDATE characters SET role=?, description=?, appearance=?, image_url=?, local_path=?,
            deleted_at=NULL, updated_at=? WHERE id=?""",
            (c.get("role"), c.get("description"), c.get("appearance"), c.get("image_url"), c.get("local_path"), now, cid))
        action = "update"
    else:
        cur.execute("""INSERT INTO characters (drama_id, name, role, description, appearance, image_url, local_path, sort_order, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, c["name"], c.get("role"), c.get("description"), c.get("appearance"), c.get("image_url"), c.get("local_path"), 100+i, now, now))
        cid = cur.lastrowid
        action = "insert"
    out.append({"id": cid, "name": c["name"], "action": action, "path": c.get("local_path")})
db.commit()
print(json.dumps({"drama_id": DRAMA_ID, "characters": out}, ensure_ascii=False, indent=2))
db.close()
`

const conn = await connect()
try {
  await exec(conn, `mkdir -p /tmp/kongcheng-chars-only ${APP}/data/static/images`)
  const sftp = await getSftp(conn)
  await uploadText(sftp, '/tmp/kongcheng-chars-only/pack.json', JSON.stringify(pack, null, 2))
  await uploadText(sftp, '/tmp/kongcheng-chars-only/apply.py', py)
  for (const c of chars) {
    console.log('upload', c.name, '->', c.rel)
    await fastPut(sftp, c.abs, `${APP}/data/${c.rel}`)
  }
  sftp.end()
  await exec(conn, 'python3 /tmp/kongcheng-chars-only/apply.py')
} finally {
  conn.end()
}
