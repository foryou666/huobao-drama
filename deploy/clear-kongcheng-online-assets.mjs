/**
 * 清空线上《请别叫醒我》资产库（软删除 assets，并清空角色/场景/道具图片，避免再同步回来）
 * 用法: node deploy/clear-kongcheng-online-assets.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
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

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000 })
  })
}

function exec(conn, command, { timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      let stdout = ''
      let stderr = ''
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
      }, timeout)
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

const py = `
import sqlite3, json, os
from datetime import datetime, timezone

APP = ${JSON.stringify(APP)}
db_path = os.path.join(APP, 'data', 'huobao_drama.db')
db = sqlite3.connect(db_path)
db.row_factory = sqlite3.Row
ts = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z'

drama = db.execute(
  "SELECT id, title FROM dramas WHERE deleted_at IS NULL AND (title=? OR title=?) ORDER BY id LIMIT 1",
  ('请别叫醒我', '听不懂人话的空乘'),
).fetchone()
if not drama:
  raise SystemExit('drama not found')

drama_id = drama['id']

def count(sql, args=()):
  return db.execute(sql, args).fetchone()[0]

before = {
  'assets': count("SELECT COUNT(*) FROM assets WHERE drama_id=? AND deleted_at IS NULL", (drama_id,)),
  'assets_with_url': count("SELECT COUNT(*) FROM assets WHERE drama_id=? AND deleted_at IS NULL AND COALESCE(url, local_path, '') != ''", (drama_id,)),
  'characters_with_image': count("SELECT COUNT(*) FROM characters WHERE drama_id=? AND deleted_at IS NULL AND COALESCE(image_url, local_path, '') != ''", (drama_id,)),
  'scenes_with_image': count("SELECT COUNT(*) FROM scenes WHERE drama_id=? AND deleted_at IS NULL AND COALESCE(image_url, local_path, '') != ''", (drama_id,)),
  'props_active': count("SELECT COUNT(*) FROM props WHERE drama_id=? AND deleted_at IS NULL", (drama_id,)),
}

# 1) soft-delete all library assets
cur1 = db.execute(
  "UPDATE assets SET deleted_at=?, updated_at=? WHERE drama_id=? AND deleted_at IS NULL",
  (ts, ts, drama_id),
)

# 2) clear character images / variants so sync won't revive asset covers
cols_c = {r[1] for r in db.execute('PRAGMA table_info(characters)')}
set_c = ["image_url=NULL", "updated_at=?"]
args_c = [ts]
if 'local_path' in cols_c:
  set_c.insert(1, 'local_path=NULL')
if 'reference_images' in cols_c:
  set_c.insert(1, 'reference_images=NULL')
cur2 = db.execute(
  f"UPDATE characters SET {', '.join(set_c)} WHERE drama_id=? AND deleted_at IS NULL",
  (*args_c, drama_id),
)

# 3) clear scene images / angle variants
cols_s = {r[1] for r in db.execute('PRAGMA table_info(scenes)')}
set_s = ["image_url=NULL", "updated_at=?"]
args_s = [ts]
if 'local_path' in cols_s:
  set_s.insert(1, 'local_path=NULL')
if 'reference_images' in cols_s:
  set_s.insert(1, 'reference_images=NULL')
if 'status' in cols_s:
  set_s.insert(1, "status='pending'")
cur3 = db.execute(
  f"UPDATE scenes SET {', '.join(set_s)} WHERE drama_id=? AND deleted_at IS NULL",
  (*args_s, drama_id),
)

# 4) soft-delete props (asset-library props) + clear images
cols_p = {r[1] for r in db.execute('PRAGMA table_info(props)')}
set_p = ["deleted_at=?", "updated_at=?"]
args_p = [ts, ts]
if 'image_url' in cols_p:
  set_p.insert(0, 'image_url=NULL')
if 'local_path' in cols_p:
  set_p.insert(0, 'local_path=NULL')
if 'reference_images' in cols_p:
  set_p.insert(0, 'reference_images=NULL')
cur4 = db.execute(
  f"UPDATE props SET {', '.join(set_p)} WHERE drama_id=? AND deleted_at IS NULL",
  (*args_p, drama_id),
)

db.commit()

after = {
  'assets': count("SELECT COUNT(*) FROM assets WHERE drama_id=? AND deleted_at IS NULL", (drama_id,)),
  'assets_with_url': count("SELECT COUNT(*) FROM assets WHERE drama_id=? AND deleted_at IS NULL AND COALESCE(url, local_path, '') != ''", (drama_id,)),
  'characters_with_image': count("SELECT COUNT(*) FROM characters WHERE drama_id=? AND deleted_at IS NULL AND COALESCE(image_url, local_path, '') != ''", (drama_id,)),
  'scenes_with_image': count("SELECT COUNT(*) FROM scenes WHERE drama_id=? AND deleted_at IS NULL AND COALESCE(image_url, local_path, '') != ''", (drama_id,)),
  'props_active': count("SELECT COUNT(*) FROM props WHERE drama_id=? AND deleted_at IS NULL", (drama_id,)),
  'characters_kept': count("SELECT COUNT(*) FROM characters WHERE drama_id=? AND deleted_at IS NULL", (drama_id,)),
  'scenes_kept': count("SELECT COUNT(*) FROM scenes WHERE drama_id=? AND deleted_at IS NULL", (drama_id,)),
}

print(json.dumps({
  'drama_id': drama_id,
  'title': drama['title'],
  'before': before,
  'updated': {
    'assets_soft_deleted': cur1.rowcount,
    'characters_cleared': cur2.rowcount,
    'scenes_cleared': cur3.rowcount,
    'props_soft_deleted': cur4.rowcount,
  },
  'after': after,
}, ensure_ascii=False, indent=2))
`

const conn = await connect()
console.log('ssh ok', cfg.host)
const { stdout } = await exec(conn, `python3 - <<'PY'\n${py}\nPY`)
console.log(stdout)
conn.end()
