/**
 * 把 Z:\听不懂人话的空乘\{角色,场景,道具} 推到线上《请别叫醒我》资产库。
 * 用法: node deploy/push-kongcheng-z-assets.mjs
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
const cfg = {
  host: process.env.DEPLOY_SSH_HOST || '8.160.163.57',
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function uuid() {
  return crypto.randomUUID()
}

function stem(filename) {
  return path.basename(filename, path.extname(filename))
}

function parseSceneName(name) {
  const m = String(name).match(/^(.+)[·•](.+)$/)
  if (m) return { location: m[1].trim(), time: m[2].trim() }
  return { location: name.trim(), time: '日' }
}

function listDir(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    .map((f) => path.join(dir, f))
}

const characters = listDir(path.join(OUT_ROOT, '角色')).map((abs) => {
  const name = stem(abs)
  const rel = `static/images/kongcheng-char-${uuid()}.png`
  return { name, role: 'character', appearance: name, description: name, abs, rel }
})

const scenes = listDir(path.join(OUT_ROOT, '场景')).map((abs) => {
  const { location, time } = parseSceneName(stem(abs))
  const rel = `static/images/kongcheng-scene-${uuid()}.png`
  return { location, time, prompt: `${location}·${time}`, abs, rel }
})

const props = listDir(path.join(OUT_ROOT, '道具')).map((abs) => {
  const name = stem(abs)
  const rel = `static/images/kongcheng-prop-${uuid()}.png`
  return { name, type: 'prop', description: name, prompt: name, abs, rel }
})

const pack = {
  title: TITLE,
  characters: characters.map((c) => ({
    name: c.name,
    role: c.role,
    description: c.description,
    appearance: c.appearance,
    image_url: c.rel,
    local_path: c.rel,
  })),
  scenes: scenes.map((s) => ({
    location: s.location,
    time: s.time,
    prompt: s.prompt,
    image_url: s.rel,
    local_path: s.rel,
  })),
  props: props.map((p) => ({
    name: p.name,
    type: p.type,
    description: p.description,
    prompt: p.prompt,
    image_url: p.rel,
    local_path: p.rel,
  })),
}

const files = [...characters, ...scenes, ...props]
console.log(`pack chars=${characters.length} scenes=${scenes.length} props=${props.length} files=${files.length}`)

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 15000 })
  })
}

function exec(conn, command, { timeout = 600000 } = {}) {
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
    w.end(Buffer.from(text, 'utf8'))
  })
}

function fastPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => (err ? reject(err) : resolve()))
  })
}

const insertPy = `
import json, sqlite3, datetime
from pathlib import Path

APP = ${JSON.stringify(APP)}
TITLE = ${JSON.stringify(TITLE)}
pack = json.loads(Path("/tmp/kongcheng-z-assets/pack.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

row = cur.execute(
    "SELECT id FROM dramas WHERE title=? AND deleted_at IS NULL",
    (TITLE,),
).fetchone()
if not row:
    raise SystemExit("online drama not found: " + TITLE)
DRAMA_ID = row[0]
ep = cur.execute(
    "SELECT id FROM episodes WHERE drama_id=? AND deleted_at IS NULL ORDER BY episode_number LIMIT 1",
    (DRAMA_ID,),
).fetchone()
EPISODE_ID = ep[0] if ep else None
out = {"drama_id": DRAMA_ID, "episode_id": EPISODE_ID, "characters": [], "scenes": [], "props": []}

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

# revive soft-deleted prop with same name if present
def revive_or_create_prop(p):
    row = cur.execute(
        "SELECT id FROM props WHERE drama_id=? AND name=? ORDER BY id DESC LIMIT 1",
        (DRAMA_ID, p["name"]),
    ).fetchone()
    return row[0] if row else None

for i, c in enumerate(pack.get("characters") or []):
    cid = existing_char(c["name"])
    skipped = bool(cid)
    if cid:
        cur.execute(
            """UPDATE characters SET role=?, description=?, appearance=?,
               image_url=?, local_path=?, sort_order=?, updated_at=? WHERE id=?""",
            (c.get("role"), c.get("description"), c.get("appearance"),
             c.get("image_url"), c.get("local_path"), i, now, cid),
        )
    else:
        cur.execute(
            """INSERT INTO characters (
                 drama_id, name, role, description, appearance,
                 image_url, local_path, sort_order, created_at, updated_at
               ) VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, c["name"], c.get("role"), c.get("description"), c.get("appearance"),
             c.get("image_url"), c.get("local_path"), i, now, now),
        )
        cid = cur.lastrowid
    if EPISODE_ID:
        link = cur.execute(
            "SELECT 1 FROM episode_characters WHERE episode_id=? AND character_id=?",
            (EPISODE_ID, cid),
        ).fetchone()
        if not link:
            cur.execute(
                "INSERT INTO episode_characters (episode_id, character_id, created_at) VALUES (?,?,?)",
                (EPISODE_ID, cid, now),
            )
    out["characters"].append({"name": c["name"], "id": cid, "updated": skipped})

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
    if EPISODE_ID:
        link = cur.execute(
            "SELECT 1 FROM episode_scenes WHERE episode_id=? AND scene_id=?",
            (EPISODE_ID, sid),
        ).fetchone()
        if not link:
            cur.execute(
                "INSERT INTO episode_scenes (episode_id, scene_id, created_at) VALUES (?,?,?)",
                (EPISODE_ID, sid, now),
            )
    out["scenes"].append({"location": loc, "time": tm, "id": sid, "updated": skipped})

for p in pack.get("props") or []:
    pid = existing_prop(p["name"]) or revive_or_create_prop(p)
    skipped = bool(pid)
    ptype = p.get("type") or "prop"
    if pid:
        cur.execute(
            """UPDATE props SET type=?, description=?, prompt=?, image_url=?, local_path=?,
               deleted_at=NULL, updated_at=? WHERE id=?""",
            (ptype, p.get("description"), p.get("prompt"), p.get("image_url"), p.get("local_path"), now, pid),
        )
    else:
        cur.execute(
            """INSERT INTO props (
                 drama_id, name, type, description, prompt, image_url, local_path, created_at, updated_at
               ) VALUES (?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, p["name"], ptype, p.get("description"), p.get("prompt"),
             p.get("image_url"), p.get("local_path"), now, now),
        )
        pid = cur.lastrowid
    out["props"].append({"name": p["name"], "id": pid, "updated": skipped})

db.commit()
print(json.dumps(out, ensure_ascii=False))
`

const postTs = `import 'dotenv/config'
import { and, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { syncDramaAssets } from '../src/services/asset-library.ts'
import { trySyncStaticToOss, syncCharacterPrimaryImage, syncScenePrimaryImage } from '../src/utils/oss-entity-sync.ts'
import { ensureThumbnail } from '../src/utils/thumbnail.ts'

const title = ${JSON.stringify(TITLE)}
const drama = db.select().from(schema.dramas).where(and(eq(schema.dramas.title, title), isNull(schema.dramas.deletedAt))).all()[0]
if (!drama) throw new Error('drama not found: ' + title)
const dramaId = drama.id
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
  if (p) console.log('char-oss', c.name, await syncCharacterPrimaryImage(c.id, p))
}
for (const s of scenes) {
  const p = s.imageUrl || s.localPath
  if (p) console.log('scene-oss', s.location, await syncScenePrimaryImage(s.id, p))
}

const counts = {}
for (const a of assets) counts[a.type] = (counts[a.type] || 0) + 1
console.log('result', JSON.stringify({
  dramaId,
  chars: chars.length,
  scenes: scenes.length,
  props: props.length,
  assets: assets.length,
  assetTypes: counts,
}))
`

const conn = await connect()
try {
  console.log('ssh ok', cfg.host)
  await exec(conn, `mkdir -p ${APP}/data/static/images /tmp/kongcheng-z-assets`)
  const sftp = await getSftp(conn)
  try {
    await uploadText(sftp, '/tmp/kongcheng-z-assets/pack.json', JSON.stringify(pack, null, 2))
    await uploadText(sftp, '/tmp/kongcheng-z-assets/insert.py', insertPy)
    let i = 0
    for (const f of files) {
      i += 1
      const remote = `${APP}/data/${f.rel}`
      console.log(`[${i}/${files.length}] upload ${stem(f.abs)} -> ${f.rel}`)
      await fastPut(sftp, f.abs, remote)
    }
  } finally {
    sftp.end()
  }

  console.log('\\ninsert db')
  await exec(conn, 'python3 /tmp/kongcheng-z-assets/insert.py')

  const sftp2 = await getSftp(conn)
  try {
    await uploadText(sftp2, `${APP}/backend/scripts/_tmp_kongcheng_z_assets.ts`, postTs)
  } finally {
    sftp2.end()
  }

  console.log('\\nsync library + thumbs + oss')
  await exec(conn, `cd ${APP}/backend && npx tsx scripts/_tmp_kongcheng_z_assets.ts`, { timeout: 900000 })
  await exec(conn, `rm -f ${APP}/backend/scripts/_tmp_kongcheng_z_assets.ts`)
  console.log('\\ndone')
} finally {
  conn.end()
}
