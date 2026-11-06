/**
 * 仅推送指定道具到线上《请别叫醒我》
 * 用法: KONGCHENG_PROP_ONLY=蒸汽眼罩,充气颈枕 node deploy/push-kongcheng-props-only.mjs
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
  String(process.env.KONGCHENG_PROP_ONLY || '蒸汽眼罩,充气颈枕')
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

const propDir = path.join(OUT_ROOT, '道具')
const props = fs.readdirSync(propDir)
  .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
  .map((f) => {
    const name = path.basename(f, path.extname(f))
    return { name, abs: path.join(propDir, f), rel: `static/images/kongcheng-prop-${uuid()}.png` }
  })
  .filter((p) => ONLY.has(p.name))

if (!props.length) throw new Error('no props matched: ' + [...ONLY].join(','))
console.log('props', props.map((p) => p.name).join(', '))

const pack = {
  title: TITLE,
  props: props.map((p) => ({
    name: p.name,
    type: 'prop',
    description: p.name,
    prompt: p.name,
    image_url: p.rel,
    local_path: p.rel,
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
pack = json.loads(Path("/tmp/kongcheng-props-only/pack.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
row = cur.execute("SELECT id FROM dramas WHERE title=? AND deleted_at IS NULL", (TITLE,)).fetchone()
if not row: raise SystemExit("drama missing")
DRAMA_ID = row[0]
ep = cur.execute("SELECT id FROM episodes WHERE drama_id=? AND deleted_at IS NULL ORDER BY episode_number LIMIT 1", (DRAMA_ID,)).fetchone()
EPISODE_ID = ep[0] if ep else None
out = []
for p in pack.get("props") or []:
    row = cur.execute("SELECT id FROM props WHERE drama_id=? AND name=? ORDER BY id DESC LIMIT 1", (DRAMA_ID, p["name"])).fetchone()
    if row:
        pid = row[0]
        cur.execute("""UPDATE props SET type=?, description=?, prompt=?, image_url=?, local_path=?,
            deleted_at=NULL, updated_at=? WHERE id=?""",
            (p.get("type"), p.get("description"), p.get("prompt"), p.get("image_url"), p.get("local_path"), now, pid))
        action = "update"
    else:
        cur.execute("""INSERT INTO props (drama_id, name, type, description, prompt, image_url, local_path, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, p["name"], p.get("type"), p.get("description"), p.get("prompt"), p.get("image_url"), p.get("local_path"), now, now))
        pid = cur.lastrowid
        action = "insert"
    if EPISODE_ID:
        try:
            link = cur.execute("SELECT 1 FROM episode_props WHERE episode_id=? AND prop_id=?", (EPISODE_ID, pid)).fetchone()
            if not link:
                cur.execute("INSERT INTO episode_props (episode_id, prop_id, created_at) VALUES (?,?,?)", (EPISODE_ID, pid, now))
        except Exception as e:
            print("skip episode_props", e)
    out.append({"id": pid, "name": p["name"], "action": action, "path": p.get("local_path")})
db.commit()
print(json.dumps({"drama_id": DRAMA_ID, "props": out}, ensure_ascii=False, indent=2))
db.close()
`

const conn = await connect()
try {
  await exec(conn, `mkdir -p /tmp/kongcheng-props-only ${APP}/data/static/images`)
  const sftp = await getSftp(conn)
  await uploadText(sftp, '/tmp/kongcheng-props-only/pack.json', JSON.stringify(pack, null, 2))
  await uploadText(sftp, '/tmp/kongcheng-props-only/apply.py', py)
  for (const p of props) {
    console.log('upload', p.name, '->', p.rel)
    await fastPut(sftp, p.abs, `${APP}/data/${p.rel}`)
  }
  sftp.end()
  await exec(conn, 'python3 /tmp/kongcheng-props-only/apply.py')
} finally {
  conn.end()
}
