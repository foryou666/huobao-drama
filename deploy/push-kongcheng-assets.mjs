/**
 * 把本地「听不懂人话的空乘」资产库推到线上「请别叫醒我」(drama 45)，不重新生成。
 * 用法: node deploy/push-kongcheng-assets.mjs
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envPath = path.join(root, 'deploy', '.env')
for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const DRAMA_ID = 45
const EPISODE_ID = 777
const cfg = {
  host: process.env.DEPLOY_SSH_HOST,
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

const packPath = path.join(root, 'deploy', '_kongcheng_assets_pack.json')
const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'))

const extraRels = new Set()
for (const c of pack.characters || []) {
  const raw = c.reference_images
  if (!raw) continue
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    const walk = (v) => {
      if (!v) return
      if (typeof v === 'string' && v.startsWith('static/')) extraRels.add(v)
      else if (Array.isArray(v)) v.forEach(walk)
      else if (typeof v === 'object') Object.values(v).forEach(walk)
    }
    walk(parsed)
  } catch {}
}

const fileMap = new Map()
for (const f of pack.files || []) fileMap.set(f.rel, f.size)
for (const rel of extraRels) {
  if (fileMap.has(rel)) continue
  const abs = path.join(root, 'data', rel.replace(/^\/+/, ''))
  if (fs.existsSync(abs)) fileMap.set(rel, fs.statSync(abs).size)
}

const files = [...fileMap.entries()].map(([rel, size]) => ({ rel, size }))

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 10000 })
  })
}

function exec(conn, command, { timeout = 600000 } = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    conn.exec(command, (err, stream) => {
      if (err) return reject(err)
      const timer = setTimeout(() => {
        stream.close()
        reject(new Error(`timeout after ${timeout}ms`))
      }, timeout)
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

function uploadText(sftp, remotePath, text) {
  return new Promise((resolve, reject) => {
    const w = sftp.createWriteStream(remotePath)
    w.on('close', resolve)
    w.on('error', reject)
    w.end(text)
  })
}

function remoteStatSize(sftp, remotePath) {
  return new Promise((resolve) => {
    sftp.stat(remotePath, (err, st) => {
      if (err) resolve(null)
      else resolve(Number(st.size))
    })
  })
}

function fastPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => (err ? reject(err) : resolve()))
  })
}

const insertPy = String.raw`
import json, sqlite3, datetime
from pathlib import Path

APP = "/opt/hongguoduanju"
DRAMA_ID = 45
EPISODE_ID = 777
pack = json.loads(Path("/tmp/kongcheng-assets/pack.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
out = {"characters": [], "scenes": [], "props": []}

def existing_char(name):
    row = cur.execute(
        "SELECT id FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL",
        (DRAMA_ID, name),
    ).fetchone()
    return row[0] if row else None

def existing_scene(location, time):
    row = cur.execute(
        "SELECT id FROM scenes WHERE drama_id=? AND location=? AND time=? AND deleted_at IS NULL",
        (DRAMA_ID, location, time or ""),
    ).fetchone()
    return row[0] if row else None

def existing_prop(name):
    row = cur.execute(
        "SELECT id FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL",
        (DRAMA_ID, name),
    ).fetchone()
    return row[0] if row else None

for i, c in enumerate(pack.get("characters") or []):
    cid = existing_char(c["name"])
    skipped = bool(cid)
    if cid:
        cur.execute(
            """UPDATE characters SET role=?, description=?, appearance=?, image_prompt=?, personality=?,
               image_url=?, local_path=?, reference_images=?, sort_order=?, updated_at=?
               WHERE id=?""",
            (
                c.get("role"), c.get("description"), c.get("appearance"), c.get("image_prompt"),
                c.get("personality"), c.get("image_url"), c.get("local_path"), c.get("reference_images"),
                c.get("sort_order") if c.get("sort_order") is not None else i,
                now, cid,
            ),
        )
    else:
        cur.execute(
            """INSERT INTO characters (
                 drama_id, name, role, description, appearance, image_prompt, personality,
                 image_url, local_path, reference_images, sort_order, created_at, updated_at
               ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                DRAMA_ID, c["name"], c.get("role"), c.get("description"), c.get("appearance"),
                c.get("image_prompt"), c.get("personality"), c.get("image_url"), c.get("local_path"),
                c.get("reference_images"), c.get("sort_order") if c.get("sort_order") is not None else i,
                now, now,
            ),
        )
        cid = cur.lastrowid
    link = cur.execute(
        "SELECT 1 FROM episode_characters WHERE episode_id=? AND character_id=?",
        (EPISODE_ID, cid),
    ).fetchone()
    if not link:
        cur.execute(
            "INSERT INTO episode_characters (episode_id, character_id, created_at) VALUES (?,?,?)",
            (EPISODE_ID, cid, now),
        )
    out["characters"].append({"name": c["name"], "id": cid, "skipped": skipped})

for s in pack.get("scenes") or []:
    loc = s.get("location") or ""
    tm = s.get("time") or ""
    sid = existing_scene(loc, tm)
    skipped = bool(sid)
    status = "completed" if s.get("image_url") else "pending"
    if sid:
        cur.execute(
            """UPDATE scenes SET prompt=?, image_url=?, local_path=?, status=?, updated_at=? WHERE id=?""",
            (s.get("prompt") or "", s.get("image_url"), s.get("local_path"), status, now, sid),
        )
    else:
        cur.execute(
            """INSERT INTO scenes (
                 drama_id, episode_id, location, time, prompt, image_url, local_path, status, created_at, updated_at
               ) VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, None, loc, tm, s.get("prompt") or "", s.get("image_url"), s.get("local_path"), status, now, now),
        )
        sid = cur.lastrowid
    link = cur.execute(
        "SELECT 1 FROM episode_scenes WHERE episode_id=? AND scene_id=?",
        (EPISODE_ID, sid),
    ).fetchone()
    if not link:
        cur.execute(
            "INSERT INTO episode_scenes (episode_id, scene_id, created_at) VALUES (?,?,?)",
            (EPISODE_ID, sid, now),
        )
    out["scenes"].append({"location": loc, "time": tm, "id": sid, "skipped": skipped})

for p in pack.get("props") or []:
    pid = existing_prop(p["name"])
    skipped = bool(pid)
    ptype = p.get("type") or "prop"
    if pid:
        cur.execute(
            """UPDATE props SET type=?, description=?, prompt=?, image_url=?, local_path=?, updated_at=? WHERE id=?""",
            (ptype, p.get("description"), p.get("prompt"), p.get("image_url"), p.get("local_path"), now, pid),
        )
    else:
        cur.execute(
            """INSERT INTO props (
                 drama_id, name, type, description, prompt, image_url, local_path, created_at, updated_at
               ) VALUES (?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, p["name"], ptype, p.get("description"), p.get("prompt"), p.get("image_url"), p.get("local_path"), now, now),
        )
        pid = cur.lastrowid
    out["props"].append({"name": p["name"], "id": pid, "skipped": skipped})

db.commit()
print(json.dumps(out, ensure_ascii=False))
`

const postTs = `import 'dotenv/config'
import { and, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { syncDramaAssets } from '../src/services/asset-library.ts'
import { trySyncStaticToOss, syncCharacterPrimaryImage, syncScenePrimaryImage } from '../src/utils/oss-entity-sync.ts'
import { ensureThumbnail } from '../src/utils/thumbnail.ts'

const dramaId = ${DRAMA_ID}
const synced = syncDramaAssets(dramaId)
console.log('library-synced', synced)

const chars = db.select().from(schema.characters).where(and(eq(schema.characters.dramaId, dramaId), isNull(schema.characters.deletedAt))).all()
const scenes = db.select().from(schema.scenes).where(and(eq(schema.scenes.dramaId, dramaId), isNull(schema.scenes.deletedAt))).all()
const props = db.select().from(schema.props).where(and(eq(schema.props.dramaId, dramaId), isNull(schema.props.deletedAt))).all()
const assets = db.select().from(schema.assets).where(and(eq(schema.assets.dramaId, dramaId), isNull(schema.assets.deletedAt))).all()

const paths = new Set()
for (const row of [...chars, ...scenes, ...props]) {
  if (row.imageUrl) paths.add(row.imageUrl)
  if (row.localPath) paths.add(row.localPath)
}
for (const a of assets) {
  if (a.type === 'reference') continue
  if (a.url) paths.add(a.url)
  if (a.localPath) paths.add(a.localPath)
}

for (const p of paths) {
  try { await ensureThumbnail(p) } catch (e) { console.log('thumb-fail', p, String(e?.message || e)) }
  const key = await trySyncStaticToOss(p, dramaId)
  console.log('oss', p, key)
}

for (const c of chars) {
  const p = c.imageUrl || c.localPath
  if (p) {
    const key = await syncCharacterPrimaryImage(c.id, p)
    console.log('char-oss', c.name, key)
  }
}
for (const s of scenes) {
  const p = s.imageUrl || s.localPath
  if (p) {
    const key = await syncScenePrimaryImage(s.id, p)
    console.log('scene-oss', s.location, key)
  }
}

const counts = {}
for (const a of assets) counts[a.type] = (counts[a.type] || 0) + 1
console.log('result', JSON.stringify({
  chars: chars.length,
  scenes: scenes.length,
  props: props.length,
  assets: assets.length,
  assetTypes: counts,
}))
`

const conn = await connect()
try {
  console.log(`files ${files.length}`)
  await exec(conn, `mkdir -p ${APP_DIR}/data/static/images ${APP_DIR}/data/static/assets ${APP_DIR}/data/static/characters /tmp/kongcheng-assets`)
  const sftp = await getSftp(conn)
  try {
    await uploadText(sftp, '/tmp/kongcheng-assets/pack.json', JSON.stringify(pack))
    await uploadText(sftp, '/tmp/kongcheng-assets/insert.py', insertPy)
    let i = 0
    for (const f of files) {
      i += 1
      const local = path.join(root, 'data', f.rel.replace(/^\/+/, ''))
      const remote = `${APP_DIR}/data/${f.rel.replace(/^\/+/, '')}`
      const remoteSize = await remoteStatSize(sftp, remote)
      if (remoteSize === f.size) {
        console.log(`[${i}/${files.length}] skip ${f.rel}`)
        continue
      }
      console.log(`[${i}/${files.length}] upload ${f.rel} (${f.size})`)
      await fastPut(sftp, local, remote)
    }
  } finally {
    sftp.end()
  }

  console.log('\ninsert db')
  await exec(conn, 'python3 /tmp/kongcheng-assets/insert.py')

  const sftp2 = await getSftp(conn)
  try {
    await uploadText(sftp2, `${APP_DIR}/backend/scripts/_tmp_kongcheng_assets.ts`, postTs)
  } finally {
    sftp2.end()
  }

  console.log('\nsync library + thumbs + oss')
  await exec(conn, `cd ${APP_DIR}/backend && npx tsx scripts/_tmp_kongcheng_assets.ts`, { timeout: 600000 })
  await exec(conn, `rm -f ${APP_DIR}/backend/scripts/_tmp_kongcheng_assets.ts`)
  console.log('\ndone')
} finally {
  conn.end()
}
