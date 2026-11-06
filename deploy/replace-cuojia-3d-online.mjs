/**
 * 清空线上《错嫁有喜》现有人物/场景/道具/服装资产，再按
 * C:\lingjing\错嫁有喜\3d资产 重新上传。
 * 用法: node deploy/replace-cuojia-3d-online.mjs
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const TITLE = '错嫁有喜'
const SOURCE_ROOT = process.env.CUOJIA_OUT || 'C:\\lingjing\\错嫁有喜\\3d资产'
const IMAGE_RE = /\.(jpe?g|png|webp)$/i
const TIME_RE = /^(白日|夜|黄昏|傍晚|下午|清晨|雨夜|夜晚)$/
const DEFAULT_OUTFIT = {
  祝小萤: '鹅黄徐家日常',
  许非墨: '青年官员常服',
  徐风清: '知府常服',
}

const cfg = {
  host: process.env.DEPLOY_SSH_HOST,
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function listImages(dir) {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((name) => IMAGE_RE.test(name))
    .map((name) => path.join(dir, name))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

function stem(file) {
  return path.basename(file, path.extname(file))
}

function makeRel(subDir, src) {
  const ext = path.extname(src).toLowerCase() || '.jpg'
  return `static/${subDir}/${crypto.randomUUID()}${ext}`
}

function parseCharacter(file) {
  const name = stem(file).replace(/群像$/, '')
  if (name.includes('·')) {
    const [entity, ...rest] = name.split('·')
    return { entity: entity.trim(), outfit: rest.join('·').trim() || '定妆' }
  }
  return { entity: name.trim(), outfit: '定妆' }
}

function parseScene(file) {
  const name = stem(file).replace(/^\d+集/, '')
  const parts = name.split('·').map((s) => s.trim()).filter(Boolean)
  if (parts.length >= 2 && TIME_RE.test(parts[parts.length - 1])) {
    return { location: parts.slice(0, -1).join('·'), time: parts[parts.length - 1] }
  }
  return { location: name, time: '' }
}

function packFromFolder() {
  const files = []
  const addFile = (local, rel) => {
    files.push({ rel, local, size: fs.statSync(local).size })
    return rel
  }

  const grouped = new Map()
  for (const file of listImages(path.join(SOURCE_ROOT, '人物'))) {
    const { entity, outfit } = parseCharacter(file)
    if (!grouped.has(entity)) grouped.set(entity, [])
    grouped.get(entity).push({ file, outfit })
  }

  const characters = []
  const costumes = []
  for (const [entity, items] of grouped) {
    const preferred = DEFAULT_OUTFIT[entity]
    const ordered = [...items].sort((a, b) => {
      if (preferred && a.outfit === preferred) return -1
      if (preferred && b.outfit === preferred) return 1
      return 0
    })
    const outfits = ordered.map((item) => {
      const rel = addFile(item.file, makeRel('characters', item.file))
      costumes.push({ name: `${entity}·${item.outfit}`, rel })
      return { label: item.outfit, rel }
    })
    const primary = (preferred && outfits.find((o) => o.label === preferred)) || outfits[0]
    characters.push({
      name: entity,
      image_url: primary?.rel || null,
      local_path: primary?.rel || null,
      outfits,
    })
  }

  const scenes = listImages(path.join(SOURCE_ROOT, '场景')).map((file) => {
    const parsed = parseScene(file)
    const rel = addFile(file, makeRel('scenes', file))
    return { ...parsed, rel }
  })

  const props = listImages(path.join(SOURCE_ROOT, '道具')).map((file) => {
    const rel = addFile(file, makeRel('props', file))
    return { name: stem(file), rel }
  })

  return { title: TITLE, characters, scenes, props, costumes, files }
}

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

function fastPut(sftp, localPath, remotePath) {
  return new Promise((resolve, reject) => {
    sftp.fastPut(localPath, remotePath, (err) => (err ? reject(err) : resolve()))
  })
}

const pack = packFromFolder()
console.log(JSON.stringify({
  source: SOURCE_ROOT,
  chars: pack.characters.length,
  outfits: pack.characters.reduce((n, c) => n + c.outfits.length, 0),
  scenes: pack.scenes.length,
  props: pack.props.length,
  costumes: pack.costumes.length,
  files: pack.files.length,
  bytes: pack.files.reduce((n, f) => n + f.size, 0),
  names: pack.characters.map((c) => `${c.name}(${c.outfits.map((o) => o.label).join('/')})`),
}, null, 2))

const insertPy = String.raw`
import json, sqlite3, datetime, re
from pathlib import Path

APP = "/opt/hongguoduanju"
TITLE = "错嫁有喜"
pack = json.loads(Path("/tmp/cuojia-3d-replace/pack.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

row = cur.execute("SELECT id FROM dramas WHERE title=? AND deleted_at IS NULL", (TITLE,)).fetchone()
if not row:
    raise SystemExit("online drama not found: " + TITLE)
DRAMA_ID = row[0]
ep = cur.execute(
    "SELECT id FROM episodes WHERE drama_id=? AND deleted_at IS NULL ORDER BY episode_number LIMIT 1",
    (DRAMA_ID,),
).fetchone()
EPISODE_ID = ep[0] if ep else None

char_ids = [r[0] for r in cur.execute(
    "SELECT id FROM characters WHERE drama_id=? AND deleted_at IS NULL", (DRAMA_ID,)
)]
scene_ids = [r[0] for r in cur.execute(
    "SELECT id FROM scenes WHERE drama_id=? AND deleted_at IS NULL", (DRAMA_ID,)
)]
prop_ids = [r[0] for r in cur.execute(
    "SELECT id FROM props WHERE drama_id=? AND deleted_at IS NULL", (DRAMA_ID,)
)]
for cid in char_ids:
    cur.execute("DELETE FROM episode_characters WHERE character_id=?", (cid,))
for sid in scene_ids:
    cur.execute("DELETE FROM episode_scenes WHERE scene_id=?", (sid,))

cur.execute("UPDATE characters SET deleted_at=?, updated_at=? WHERE drama_id=? AND deleted_at IS NULL", (now, now, DRAMA_ID))
cur.execute("UPDATE scenes SET deleted_at=?, updated_at=? WHERE drama_id=? AND deleted_at IS NULL", (now, now, DRAMA_ID))
cur.execute("UPDATE props SET deleted_at=?, updated_at=? WHERE drama_id=? AND deleted_at IS NULL", (now, now, DRAMA_ID))
cur.execute(
    """UPDATE assets SET deleted_at=?, updated_at=?
       WHERE drama_id=? AND deleted_at IS NULL AND type IN ('character','scene','prop','costume')""",
    (now, now, DRAMA_ID),
)

def slugify(name):
    s = re.sub(r"\s+", "_", str(name or "item").strip())
    s = re.sub(r"[^\w\u4e00-\u9fff-]", "", s, flags=re.UNICODE)
    return (s[:48] or "item")

out = {"drama_id": DRAMA_ID, "cleared": {
    "characters": len(char_ids), "scenes": len(scene_ids), "props": len(prop_ids),
}, "characters": [], "scenes": [], "props": [], "costumes": []}

costume_ids = {}
for a in pack.get("costumes") or []:
    name = a.get("name") or ""
    url = a.get("rel")
    cur.execute(
        """INSERT INTO assets (
             drama_id, name, type, category, url, local_path, source_type, created_at, updated_at
           ) VALUES (?,?,?,?,?,?,?,?,?)""",
        (DRAMA_ID, name, "costume", "costume", url, url, "manual", now, now),
    )
    costume_ids[name] = cur.lastrowid
    out["costumes"].append({"name": name, "id": costume_ids[name]})

for i, c in enumerate(pack.get("characters") or []):
    outfits = []
    for o in c.get("outfits") or []:
        label = o.get("label") or "定妆"
        url = o.get("rel")
        key = f'{c["name"]}·{label}'
        outfits.append({
            "kind": "outfit",
            "outfit_id": slugify(label),
            "label": label,
            "url": url,
            "costume_asset_id": costume_ids.get(key),
            "candidates": [{"id": "v_1", "url": url, "label": "定稿", "created_at": now}],
        })
    ref = json.dumps(outfits, ensure_ascii=False)
    cur.execute(
        """INSERT INTO characters (
             drama_id, name, role, description, appearance, image_prompt, personality,
             image_url, local_path, reference_images, sort_order, created_at, updated_at
           ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            DRAMA_ID, c["name"], "", "", "", "", "",
            c.get("image_url"), c.get("local_path"), ref, i, now, now,
        ),
    )
    cid = cur.lastrowid
    if EPISODE_ID:
        cur.execute(
            "INSERT INTO episode_characters (episode_id, character_id, created_at) VALUES (?,?,?)",
            (EPISODE_ID, cid, now),
        )
    out["characters"].append({"name": c["name"], "id": cid, "outfits": len(outfits)})

for s in pack.get("scenes") or []:
    loc = s.get("location") or ""
    tm = s.get("time") or "日"
    url = s.get("rel")
    cur.execute(
        """INSERT INTO scenes (
             drama_id, episode_id, location, time, prompt, image_url, local_path, status, created_at, updated_at
           ) VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (DRAMA_ID, None, loc, tm, " · ".join([x for x in (loc, s.get("time")) if x]), url, url, "completed", now, now),
    )
    sid = cur.lastrowid
    if EPISODE_ID:
        cur.execute(
            "INSERT INTO episode_scenes (episode_id, scene_id, created_at) VALUES (?,?,?)",
            (EPISODE_ID, sid, now),
        )
    out["scenes"].append({"location": loc, "time": tm, "id": sid})

for p in pack.get("props") or []:
    url = p.get("rel")
    cur.execute(
        """INSERT INTO props (
             drama_id, name, type, description, prompt, image_url, local_path, created_at, updated_at
           ) VALUES (?,?,?,?,?,?,?,?,?)""",
        (DRAMA_ID, p["name"], "prop", "", p["name"], url, url, now, now),
    )
    pid = cur.lastrowid
    out["props"].append({"name": p["name"], "id": pid})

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
  if (a.type === 'reference' || a.type === 'voice') continue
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
  files: paths.size,
  assetTypes: counts,
}))
`

const conn = await connect()
try {
  console.log(`\nupload ${pack.files.length} files from 3d资产`)
  await exec(conn, `mkdir -p ${APP_DIR}/data/static/characters ${APP_DIR}/data/static/scenes ${APP_DIR}/data/static/props /tmp/cuojia-3d-replace`)
  const sftp = await getSftp(conn)
  try {
    const slim = {
      title: pack.title,
      characters: pack.characters,
      scenes: pack.scenes,
      props: pack.props,
      costumes: pack.costumes,
    }
    await uploadText(sftp, '/tmp/cuojia-3d-replace/pack.json', JSON.stringify(slim))
    await uploadText(sftp, '/tmp/cuojia-3d-replace/insert.py', insertPy)
    let i = 0
    for (const f of pack.files) {
      i += 1
      const remote = `${APP_DIR}/data/${f.rel}`
      console.log(`[${i}/${pack.files.length}] ${path.basename(f.local)} -> ${f.rel}`)
      await fastPut(sftp, f.local, remote)
    }
  } finally {
    sftp.end()
  }

  console.log('\nclear + insert db')
  await exec(conn, 'python3 /tmp/cuojia-3d-replace/insert.py')

  const sftp2 = await getSftp(conn)
  try {
    await uploadText(sftp2, `${APP_DIR}/backend/scripts/_tmp_cuojia_3d_replace.ts`, postTs)
  } finally {
    sftp2.end()
  }

  console.log('\nsync library + thumbs + oss')
  await exec(conn, `cd ${APP_DIR}/backend && npx tsx scripts/_tmp_cuojia_3d_replace.ts`, { timeout: 1800000 })
  await exec(conn, `rm -f ${APP_DIR}/backend/scripts/_tmp_cuojia_3d_replace.ts`)
  console.log('\ndone')
} finally {
  conn.end()
}
