/**
 * 把本地《错嫁有喜》3D 资产推到线上 drama 44，不重新生成。
 * 用法: node deploy/push-cuojia-assets.mjs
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
const TITLE = '错嫁有喜'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST,
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

const packPath = path.join(root, 'deploy', '_cuojia_assets_pack.json')
const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'))
const files = pack.files || []

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client()
    conn.on('ready', () => resolve(conn))
    conn.on('error', reject)
    conn.connect({ ...cfg, readyTimeout: 60000, keepaliveInterval: 10000, keepaliveCountMax: 8 })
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
TITLE = "错嫁有喜"
pack = json.loads(Path("/tmp/cuojia-assets/pack.json").read_text(encoding="utf-8"))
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
out = {"drama_id": DRAMA_ID, "episode_id": EPISODE_ID, "characters": [], "scenes": [], "props": [], "costumes": []}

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

def existing_costume(name):
    row = cur.execute(
        "SELECT id FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL",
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

costume_ids = {}
for a in pack.get("costumes") or []:
    name = a.get("name") or ""
    url = a.get("url") or a.get("local_path")
    aid = existing_costume(name)
    skipped = bool(aid)
    if aid:
        cur.execute(
            """UPDATE assets SET url=?, local_path=?, description=?, category='costume', source_type='manual', updated_at=?
               WHERE id=?""",
            (url, a.get("local_path") or url, a.get("description"), now, aid),
        )
    else:
        cur.execute(
            """INSERT INTO assets (
                 drama_id, name, description, type, category, url, local_path, source_type, created_at, updated_at
               ) VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, name, a.get("description"), "costume", "costume", url, a.get("local_path") or url, "manual", now, now),
        )
        aid = cur.lastrowid
    costume_ids[name] = aid
    out["costumes"].append({"name": name, "id": aid, "skipped": skipped})

for c in pack.get("characters") or []:
    raw = c.get("reference_images")
    if not raw:
        continue
    try:
        entries = json.loads(raw) if isinstance(raw, str) else raw
    except Exception:
        continue
    changed = False
    for item in entries if isinstance(entries, list) else []:
        if not isinstance(item, dict) or item.get("kind") != "outfit":
            continue
        key = f'{c.get("name")}·{item.get("label")}'
        aid = costume_ids.get(key)
        if aid and item.get("costume_asset_id") != aid:
            item["costume_asset_id"] = aid
            changed = True
    if changed:
        cid = existing_char(c["name"])
        cur.execute(
            "UPDATE characters SET reference_images=?, updated_at=? WHERE id=?",
            (json.dumps(entries, ensure_ascii=False), now, cid),
        )

db.commit()
print(json.dumps(out, ensure_ascii=False))
`

const postTs = `import 'dotenv/config'
import { and, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { syncDramaAssets } from '../src/services/asset-library.ts'
import { trySyncStaticToOss, syncCharacterPrimaryImage, syncScenePrimaryImage } from '../src/utils/oss-entity-sync.ts'
import { ensureThumbnail } from '../src/utils/thumbnail.ts'

const TITLE = ${JSON.stringify(TITLE)}
const drama = db.select().from(schema.dramas).where(and(eq(schema.dramas.title, TITLE), isNull(schema.dramas.deletedAt))).all()[0]
if (!drama) throw new Error('online drama not found')
const dramaId = drama.id
const synced = syncDramaAssets(dramaId)
console.log('library-synced', synced, 'drama', dramaId)

const chars = db.select().from(schema.characters).where(and(eq(schema.characters.dramaId, dramaId), isNull(schema.characters.deletedAt))).all()
const scenes = db.select().from(schema.scenes).where(and(eq(schema.scenes.dramaId, dramaId), isNull(schema.scenes.deletedAt))).all()
const props = db.select().from(schema.props).where(and(eq(schema.props.dramaId, dramaId), isNull(schema.props.deletedAt))).all()
const assets = db.select().from(schema.assets).where(and(eq(schema.assets.dramaId, dramaId), isNull(schema.assets.deletedAt))).all()

function walk(value, paths) {
  if (!value) return
  if (typeof value === 'string') {
    const v = value.trim().replace(/^\\/+/, '')
    if (v.startsWith('static/')) paths.add(v)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) walk(item, paths)
    return
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value)) walk(item, paths)
  }
}

const paths = new Set()
for (const row of [...chars, ...scenes, ...props]) {
  if (row.imageUrl) paths.add(row.imageUrl)
  if (row.localPath) paths.add(row.localPath)
}
for (const c of chars) {
  if (!c.referenceImages) continue
  try { walk(JSON.parse(c.referenceImages), paths) } catch {}
}
for (const a of assets) {
  if (a.type === 'reference') continue
  if (a.url) paths.add(a.url)
  if (a.localPath) paths.add(a.localPath)
}

let i = 0
for (const p of paths) {
  i += 1
  try { await ensureThumbnail(p) } catch (e) { console.log('thumb-fail', p, String(e?.message || e)) }
  const key = await trySyncStaticToOss(p, dramaId)
  console.log('oss', i, '/', paths.size, p, key)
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
  dramaId,
  chars: chars.length,
  scenes: scenes.length,
  props: props.length,
  assets: assets.length,
  files: paths.size,
  assetTypes: counts,
}))
`

const conn = await connect()
try {
  console.log(`files ${files.length}`)
  await exec(conn, `mkdir -p ${APP_DIR}/data/static/characters ${APP_DIR}/data/static/scenes ${APP_DIR}/data/static/props /tmp/cuojia-assets`)
  const sftp = await getSftp(conn)
  try {
    await uploadText(sftp, '/tmp/cuojia-assets/pack.json', JSON.stringify(pack))
    await uploadText(sftp, '/tmp/cuojia-assets/insert.py', insertPy)
  } finally {
    sftp.end()
  }

  await exec(conn, `python3 - <<'PY'
import json, os
from pathlib import Path
pack = json.load(open('/tmp/cuojia-assets/pack.json', encoding='utf-8'))
for f in pack.get('files') or []:
    os.makedirs(str(Path('${APP_DIR}/data') / Path(f['rel']).parent), exist_ok=True)
print('dirs', len(pack.get('files') or []))
PY`)

  const sftp2 = await getSftp(conn)
  try {
    let uploaded = 0
    let skipped = 0
    let i = 0
    for (const f of files) {
      i += 1
      const local = path.join(root, 'data', f.rel.replace(/^\/+/, ''))
      const remote = `${APP_DIR}/data/${f.rel.replace(/^\/+/, '')}`
      const remoteSize = await remoteStatSize(sftp2, remote)
      if (remoteSize === f.size) {
        skipped += 1
        if (i % 20 === 0 || i === files.length) console.log(`[${i}/${files.length}] skip ${f.rel}`)
        continue
      }
      console.log(`[${i}/${files.length}] upload ${f.rel} (${f.size})`)
      await fastPut(sftp2, local, remote)
      uploaded += 1
    }
    console.log(`upload done uploaded=${uploaded} skipped=${skipped}`)
  } finally {
    sftp2.end()
  }

  console.log('\ninsert db')
  await exec(conn, 'python3 /tmp/cuojia-assets/insert.py')

  const sftp3 = await getSftp(conn)
  try {
    await uploadText(sftp3, `${APP_DIR}/backend/scripts/_tmp_cuojia_assets.ts`, postTs)
  } finally {
    sftp3.end()
  }

  console.log('\nsync library + thumbs + oss')
  await exec(conn, `cd ${APP_DIR}/backend && npx tsx scripts/_tmp_cuojia_assets.ts`, { timeout: 1800000 })
  await exec(conn, `rm -f ${APP_DIR}/backend/scripts/_tmp_cuojia_assets.ts`)
  console.log('\ndone')
} finally {
  conn.end()
}
