/**
 * 把补台词剧本补全的 3D 资产追加到线上《错嫁有喜》，不清除已有条目。
 * 用法: node deploy/push-cuojia-fill-online.mjs
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Client } from 'ssh2'
import { FILL_JOBS } from '../backend/scripts/_cuojia_fill_jobs.mjs'
import { FIX_JOBS } from '../backend/scripts/_cuojia_fix_jobs.mjs'
import { FILL2_JOBS } from '../backend/scripts/_cuojia_fill2_jobs.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
for (const line of fs.readFileSync(path.join(root, 'deploy', '.env'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^([^#=]+)=(.*)$/)
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim()
}

const APP_DIR = process.env.DEPLOY_APP_DIR || '/opt/hongguoduanju'
const TITLE = '错嫁有喜'
const SOURCE_ROOT = process.env.CUOJIA_OUT || 'z:\\错嫁有喜\\3d资产'
const cfg = {
  host: process.env.DEPLOY_SSH_HOST,
  port: Number(process.env.DEPLOY_SSH_PORT || 22),
  username: process.env.DEPLOY_SSH_USER || 'root',
  password: process.env.DEPLOY_SSH_PASSWORD || '',
}

function folderFor(job) {
  return job.type === 'character' ? '人物' : job.type === 'scene' ? '场景' : '道具'
}

function packFill() {
  const byFile = new Map()
  const only = new Set(String(process.env.CUOJIA_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean))
  const packJobs = process.env.CUOJIA_PACK === 'all'
    ? [...FILL_JOBS, ...FIX_JOBS, ...FILL2_JOBS]
    : [...FILL2_JOBS]
  for (const job of packJobs) {
    if (only.size && !only.has(job.code)) continue
    byFile.set(job.filename, job)
  }
  const files = []
  const charMap = new Map()
  const scenes = []
  const props = []
  const costumes = []
  for (const job of byFile.values()) {
    const local = path.join(SOURCE_ROOT, folderFor(job), job.filename)
    if (!fs.existsSync(local) || fs.statSync(local).size < 1000) {
      throw new Error('missing ' + local)
    }
    const ext = path.extname(local).toLowerCase() || '.jpg'
    const sub = job.type === 'character' ? 'characters' : job.type === 'scene' ? 'scenes' : 'props'
    const rel = `static/${sub}/${crypto.randomUUID()}${ext}`
    files.push({ rel, local, size: fs.statSync(local).size })
    if (job.type === 'character') {
      if (!charMap.has(job.entity_name)) {
        charMap.set(job.entity_name, { name: job.entity_name, outfits: [], image_url: null, local_path: null })
      }
      const row = charMap.get(job.entity_name)
      row.outfits.push({ label: job.group_label || '定妆', rel })
      if (job.set_default || !row.image_url) {
        row.image_url = rel
        row.local_path = rel
      }
      costumes.push({ name: `${job.entity_name}·${job.group_label || '定妆'}`, rel })
    } else if (job.type === 'scene') {
      scenes.push({ location: job.entity_name, time: job.time || '日', rel })
    } else {
      props.push({ name: job.entity_name, rel })
    }
  }
  return { title: TITLE, characters: [...charMap.values()], scenes, props, costumes, files }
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

const pack = packFill()
console.log(JSON.stringify({
  chars: pack.characters.length,
  scenes: pack.scenes.length,
  props: pack.props.length,
  files: pack.files.length,
  bytes: pack.files.reduce((n, f) => n + f.size, 0),
}, null, 2))

const insertPy = String.raw`
import json, sqlite3, datetime, re
from pathlib import Path

APP = "/opt/hongguoduanju"
TITLE = "错嫁有喜"
pack = json.loads(Path("/tmp/cuojia-fill/pack.json").read_text(encoding="utf-8"))
db = sqlite3.connect(f"{APP}/data/huobao_drama.db")
db.execute("PRAGMA busy_timeout=30000")
cur = db.cursor()
now = datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
row = cur.execute("SELECT id FROM dramas WHERE title=? AND deleted_at IS NULL", (TITLE,)).fetchone()
if not row:
    raise SystemExit("online drama not found")
DRAMA_ID = row[0]
ep = cur.execute(
    "SELECT id FROM episodes WHERE drama_id=? AND deleted_at IS NULL ORDER BY episode_number LIMIT 1",
    (DRAMA_ID,),
).fetchone()
EPISODE_ID = ep[0] if ep else None

def slugify(name):
    s = re.sub(r"\s+", "_", str(name or "item").strip())
    s = re.sub(r"[^\w\u4e00-\u9fff-]", "", s, flags=re.UNICODE)
    return (s[:48] or "item")

def existing_char(name):
    r = cur.execute("SELECT id FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL", (DRAMA_ID, name)).fetchone()
    return r[0] if r else None
def existing_scene(location, time):
    r = cur.execute("SELECT id FROM scenes WHERE drama_id=? AND location=? AND time=? AND deleted_at IS NULL", (DRAMA_ID, location, time or "")).fetchone()
    return r[0] if r else None
def existing_prop(name):
    r = cur.execute("SELECT id FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL", (DRAMA_ID, name)).fetchone()
    return r[0] if r else None
def existing_costume(name):
    r = cur.execute("SELECT id FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL", (DRAMA_ID, name)).fetchone()
    return r[0] if r else None

out = {"drama_id": DRAMA_ID, "characters": [], "scenes": [], "props": [], "costumes": []}
costume_ids = {}
for a in pack.get("costumes") or []:
    name, url = a.get("name") or "", a.get("rel")
    aid = existing_costume(name)
    if aid:
        cur.execute("UPDATE assets SET url=?, local_path=?, updated_at=? WHERE id=?", (url, url, now, aid))
    else:
        cur.execute(
            """INSERT INTO assets (drama_id, name, type, category, url, local_path, source_type, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, name, "costume", "costume", url, url, "manual", now, now),
        )
        aid = cur.lastrowid
    costume_ids[name] = aid
    out["costumes"].append({"name": name, "id": aid})

for i, c in enumerate(pack.get("characters") or []):
    outfits = []
    for o in c.get("outfits") or []:
        label = o.get("label") or "定妆"
        url = o.get("rel")
        outfits.append({
            "kind": "outfit", "outfit_id": slugify(label), "label": label, "url": url,
            "costume_asset_id": costume_ids.get(f'{c["name"]}·{label}'),
            "candidates": [{"id": "v_1", "url": url, "label": "定稿", "created_at": now}],
        })
    ref = json.dumps(outfits, ensure_ascii=False)
    cid = existing_char(c["name"])
    if cid:
        prev = cur.execute("SELECT reference_images FROM characters WHERE id=?", (cid,)).fetchone()
        merged = outfits
        try:
            old = json.loads(prev[0] or "[]") if prev else []
            by_label = {}
            if isinstance(old, list):
                for item in old:
                    if isinstance(item, dict) and item.get("kind") == "outfit":
                        by_label[item.get("label") or item.get("outfit_id")] = item
            for item in outfits:
                by_label[item.get("label")] = item
            merged = list(by_label.values())
        except Exception:
            merged = outfits
        ref = json.dumps(merged, ensure_ascii=False)
        cur.execute(
            "UPDATE characters SET image_url=?, local_path=?, reference_images=?, updated_at=? WHERE id=?",
            (c.get("image_url"), c.get("local_path"), ref, now, cid),
        )
        created = False
    else:
        cur.execute(
            """INSERT INTO characters (drama_id, name, role, description, appearance, image_prompt, personality,
                 image_url, local_path, reference_images, sort_order, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, c["name"], "", "", "", "", "", c.get("image_url"), c.get("local_path"), ref, 100 + i, now, now),
        )
        cid = cur.lastrowid
        created = True
    if EPISODE_ID:
        link = cur.execute("SELECT 1 FROM episode_characters WHERE episode_id=? AND character_id=?", (EPISODE_ID, cid)).fetchone()
        if not link:
            cur.execute("INSERT INTO episode_characters (episode_id, character_id, created_at) VALUES (?,?,?)", (EPISODE_ID, cid, now))
    out["characters"].append({"name": c["name"], "id": cid, "created": created})

for s in pack.get("scenes") or []:
    loc, tm, url = s.get("location") or "", s.get("time") or "日", s.get("rel")
    sid = existing_scene(loc, tm)
    if sid:
        cur.execute("UPDATE scenes SET image_url=?, local_path=?, status='completed', updated_at=? WHERE id=?", (url, url, now, sid))
        created = False
    else:
        cur.execute(
            """INSERT INTO scenes (drama_id, episode_id, location, time, prompt, image_url, local_path, status, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, None, loc, tm, " · ".join([x for x in (loc, s.get("time")) if x]), url, url, "completed", now, now),
        )
        sid = cur.lastrowid
        created = True
    if EPISODE_ID:
        link = cur.execute("SELECT 1 FROM episode_scenes WHERE episode_id=? AND scene_id=?", (EPISODE_ID, sid)).fetchone()
        if not link:
            cur.execute("INSERT INTO episode_scenes (episode_id, scene_id, created_at) VALUES (?,?,?)", (EPISODE_ID, sid, now))
    out["scenes"].append({"location": loc, "time": tm, "id": sid, "created": created})

for p in pack.get("props") or []:
    url = p.get("rel")
    pid = existing_prop(p["name"])
    if pid:
        cur.execute("UPDATE props SET image_url=?, local_path=?, updated_at=? WHERE id=?", (url, url, now, pid))
        created = False
    else:
        cur.execute(
            """INSERT INTO props (drama_id, name, type, description, prompt, image_url, local_path, created_at, updated_at)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (DRAMA_ID, p["name"], "prop", "", p["name"], url, url, now, now),
        )
        pid = cur.lastrowid
        created = True
    out["props"].append({"name": p["name"], "id": pid, "created": created})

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
  if (Array.isArray(value)) { for (const item of value) walk(item, paths); return }
  if (typeof value === 'object') for (const item of Object.values(value)) walk(item, paths)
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
  if (i % 10 === 0 || i === paths.size) console.log('oss', i, '/', paths.size, p, key)
}
for (const c of chars) {
  const p = c.imageUrl || c.localPath
  if (p) await syncCharacterPrimaryImage(c.id, p)
}
for (const s of scenes) {
  const p = s.imageUrl || s.localPath
  if (p) await syncScenePrimaryImage(s.id, p)
}
const counts = {}
for (const a of assets) counts[a.type] = (counts[a.type] || 0) + 1
console.log('result', JSON.stringify({ dramaId, chars: chars.length, scenes: scenes.length, props: props.length, assets: assets.length, files: paths.size, assetTypes: counts }))
`

const conn = await connect()
try {
  console.log(`upload ${pack.files.length} fill files`)
  await exec(conn, `mkdir -p ${APP_DIR}/data/static/characters ${APP_DIR}/data/static/scenes ${APP_DIR}/data/static/props /tmp/cuojia-fill`)
  const sftp = await getSftp(conn)
  try {
    const slim = {
      title: pack.title,
      characters: pack.characters,
      scenes: pack.scenes,
      props: pack.props,
      costumes: pack.costumes,
    }
    await uploadText(sftp, '/tmp/cuojia-fill/pack.json', JSON.stringify(slim))
    await uploadText(sftp, '/tmp/cuojia-fill/insert.py', insertPy)
    let i = 0
    for (const f of pack.files) {
      i += 1
      console.log(`[${i}/${pack.files.length}] ${path.basename(f.local)}`)
      await fastPut(sftp, f.local, `${APP_DIR}/data/${f.rel}`)
    }
  } finally {
    sftp.end()
  }
  console.log('\ninsert db')
  await exec(conn, 'python3 /tmp/cuojia-fill/insert.py')
  const sftp2 = await getSftp(conn)
  try {
    await uploadText(sftp2, `${APP_DIR}/backend/scripts/_tmp_cuojia_fill.ts`, postTs)
  } finally {
    sftp2.end()
  }
  console.log('\nsync library + oss')
  await exec(conn, `cd ${APP_DIR}/backend && npx tsx scripts/_tmp_cuojia_fill.ts`, { timeout: 1800000 })
  await exec(conn, `rm -f ${APP_DIR}/backend/scripts/_tmp_cuojia_fill.ts`)
  console.log('\ndone')
} finally {
  conn.end()
}
