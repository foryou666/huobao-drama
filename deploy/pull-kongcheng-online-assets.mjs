/**
 * 从线上资产库下载《请别叫醒我》全部资产到本地
 * 用法: node deploy/pull-kongcheng-online-assets.mjs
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
const OUT_ROOT = process.env.KONGCHENG_ONLINE_OUT || 'Z:\\听不懂人话的空乘\\线上已有'
const TITLE_KEYS = ['请别叫醒我', '听不懂人话的空乘']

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

function exec(conn, command, { timeout = 180000 } = {}) {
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

function sftpDownload(sftp, remotePath, localPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(localPath), { recursive: true })
    sftp.fastGet(remotePath, localPath, (e) => (e ? reject(e) : resolve()))
  })
}

function typeFolder(type) {
  const t = String(type || '').toLowerCase()
  if (t === 'character' || t === '人物' || t === '角色') return '角色'
  if (t === 'scene' || t === '场景') return '场景'
  if (t === 'prop' || t === '道具') return '道具'
  if (t === 'voice' || t === '音色' || t === 'audio') return '音色'
  if (t === 'video' || t === '视频') return '视频'
  if (t === 'image' || t === '图片') return '图片'
  return type || '其他'
}

function safeName(name, id, ext) {
  const base = String(name || `asset_${id}`)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || `asset_${id}`
  return `${base}__${id}${ext}`
}

function resolveExt(localPath, url, mime) {
  const fromPath = path.extname(String(localPath || url || ''))
  if (fromPath && fromPath.length <= 8) return fromPath
  if (mime?.includes('png')) return '.png'
  if (mime?.includes('jpeg') || mime?.includes('jpg')) return '.jpg'
  if (mime?.includes('webp')) return '.webp'
  if (mime?.includes('mp3')) return '.mp3'
  if (mime?.includes('wav')) return '.wav'
  if (mime?.includes('mp4')) return '.mp4'
  return '.bin'
}

function remoteDataPath(rel) {
  const clean = String(rel || '').replace(/^\/+/, '').replace(/\\/g, '/')
  if (!clean) return null
  if (clean.startsWith('http://') || clean.startsWith('https://')) return { kind: 'url', value: clean }
  if (clean.startsWith('/opt/') || clean.startsWith('/tmp/')) return { kind: 'abs', value: clean }
  return { kind: 'rel', value: path.posix.join(APP, 'data', clean) }
}

async function downloadHttp(url, localPath) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`)
  const buf = Buffer.from(await res.arrayBuffer())
  fs.mkdirSync(path.dirname(localPath), { recursive: true })
  fs.writeFileSync(localPath, buf)
}

const listPy = `
import sqlite3, json, os
APP = ${JSON.stringify(APP)}
keys = ${JSON.stringify(TITLE_KEYS)}
db = sqlite3.connect(os.path.join(APP, 'data', 'huobao_drama.db'))
db.row_factory = sqlite3.Row
q = " OR ".join(["title LIKE ?" for _ in keys])
params = ["%" + k + "%" for k in keys]
dramas = [dict(r) for r in db.execute(f"SELECT id,title,style FROM dramas WHERE deleted_at IS NULL AND ({q}) ORDER BY id", params)]
out = []
for d in dramas:
  assets = []
  for a in db.execute("""
    SELECT id, type, name, description, url, local_path, mime_type, source_type, source_id, deleted_at
    FROM assets WHERE drama_id=? ORDER BY type, id
  """, (d['id'],)):
    row = dict(a)
    if row.get('deleted_at'):
      continue
    assets.append(row)
  # also pull character/scene/prop entity images that may not be in assets yet
  chars = [dict(r) for r in db.execute("""
    SELECT id, name, image_url, local_path FROM characters
    WHERE drama_id=? AND deleted_at IS NULL ORDER BY id
  """, (d['id'],))]
  scenes = [dict(r) for r in db.execute("""
    SELECT id, location, time, image_url, local_path FROM scenes
    WHERE drama_id=? AND deleted_at IS NULL ORDER BY id
  """, (d['id'],))]
  out.append({"drama": d, "assets": assets, "characters": chars, "scenes": scenes})
print(json.dumps(out, ensure_ascii=False))
`

const conn = await connect()
console.log('ssh ok', cfg.host)
const { stdout } = await exec(conn, `python3 - <<'PY'\n${listPy}\nPY`)
const bundles = JSON.parse(stdout.trim().split(/\n/).filter(Boolean).pop())
if (!bundles.length) {
  conn.end()
  throw new Error('线上未找到《请别叫醒我》相关项目')
}

for (const b of bundles) {
  console.log('drama', b.drama.id, b.drama.title, 'assets', b.assets.length, 'chars', b.characters.length, 'scenes', b.scenes.length)
}

const items = []
for (const b of bundles) {
  const dramaTag = `${b.drama.title || 'drama'}_${b.drama.id}`
  for (const a of b.assets) {
    items.push({
      dramaTag,
      folder: typeFolder(a.type),
      name: a.name || `${a.type}_${a.id}`,
      id: a.id,
      local_path: a.local_path,
      url: a.url,
      mime: a.mime_type,
      kind: 'asset',
    })
  }
  // entity images as fallback extras under 实体图
  for (const c of b.characters) {
    if (!c.image_url && !c.local_path) continue
    items.push({
      dramaTag,
      folder: '实体图_角色',
      name: c.name,
      id: `char_${c.id}`,
      local_path: c.local_path || c.image_url,
      url: c.image_url,
      mime: null,
      kind: 'character',
    })
  }
  for (const s of b.scenes) {
    if (!s.image_url && !s.local_path) continue
    items.push({
      dramaTag,
      folder: '实体图_场景',
      name: `${s.location || 'scene'}${s.time ? '·' + s.time : ''}`,
      id: `scene_${s.id}`,
      local_path: s.local_path || s.image_url,
      url: s.image_url,
      mime: null,
      kind: 'scene',
    })
  }
}

fs.mkdirSync(OUT_ROOT, { recursive: true })
const manifest = []
let ok = 0
let skip = 0
let fail = 0

await new Promise((resolve, reject) => {
  conn.sftp(async (err, sftp) => {
    if (err) return reject(err)
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        const srcHint = it.local_path || it.url
        const resolved = remoteDataPath(srcHint)
        const ext = resolveExt(it.local_path, it.url, it.mime)
        const dest = path.join(OUT_ROOT, it.dramaTag, it.folder, safeName(it.name, it.id, ext))
        if (fs.existsSync(dest) && fs.statSync(dest).size > 500) {
          skip++
          manifest.push({ ...it, dest, status: 'skip_exists' })
          console.log(`[${i + 1}/${items.length}] skip`, it.folder, it.name)
          continue
        }
        try {
          if (!resolved) throw new Error('empty path')
          if (resolved.kind === 'url') {
            await downloadHttp(resolved.value, dest)
          } else {
            await sftpDownload(sftp, resolved.value, dest)
          }
          ok++
          manifest.push({ ...it, dest, remote: resolved.value, status: 'ok', size: fs.statSync(dest).size })
          console.log(`[${i + 1}/${items.length}] ok`, it.folder, it.name, fs.statSync(dest).size)
        } catch (e) {
          // try alternate: if local_path failed, try url
          try {
            if (it.url && resolved?.kind !== 'url') {
              const alt = remoteDataPath(it.url)
              if (alt?.kind === 'url') await downloadHttp(alt.value, dest)
              else if (alt) await sftpDownload(sftp, alt.value, dest)
              else throw e
              ok++
              manifest.push({ ...it, dest, remote: alt.value, status: 'ok_alt', size: fs.statSync(dest).size })
              console.log(`[${i + 1}/${items.length}] ok_alt`, it.folder, it.name)
              continue
            }
            throw e
          } catch (e2) {
            fail++
            manifest.push({ ...it, status: 'fail', error: String(e2.message || e2) })
            console.error(`[${i + 1}/${items.length}] FAIL`, it.folder, it.name, e2.message || e2)
          }
        }
      }
      sftp.end()
      resolve()
    } catch (e) {
      try { sftp.end() } catch {}
      reject(e)
    }
  })
})

conn.end()
const manifestPath = path.join(OUT_ROOT, 'manifest.json')
fs.writeFileSync(manifestPath, JSON.stringify({ generated_at: new Date().toISOString(), ok, skip, fail, items: manifest }, null, 2), 'utf8')
console.log('done ok', ok, 'skip', skip, 'fail', fail, 'out', OUT_ROOT)
