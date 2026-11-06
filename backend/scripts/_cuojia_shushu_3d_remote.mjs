/**
 * 为许家族叔补三维短剧立绘 + spark_hub 认证（第74集变脸根因）。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const OUT = path.join(APP, 'data/tmp/cuojia-shushu-3d.json')
const ENTITY_ID = 920
const SRC = '许家族叔·定妆'
const DEST = '许家族叔·定妆·三维短剧'
const EXTRA = '许家管事族叔，五十岁中国男子，略富态，三角眼，薄唇下撇，刻薄霸道。黑发冠帽。深绛色暗纹长袍，玉带，黑靴。乡绅族长气，不是知府官服，不是管家，不是许非墨。必须同一人。'

process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(m[1] in process.env) || !String(process.env[m[1]] || '').trim()) process.env[m[1]] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
const token = await signUserToken({
  id: admin.id, username: admin.username,
  displayName: admin.display_name || admin.username, role: 'admin',
})

async function req(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body != null ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch { json = { raw: text } }
  if (!res.ok || json?.success === false || (json.code && json.code >= 400)) {
    throw new Error(json.message || json.error || `${res.status} ${text.slice(0, 400)}`)
  }
  return json.data ?? json
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function pollImage(id) {
  for (let i = 0; i < 90; i++) {
    const row = await req('/images/' + id)
    const status = String(row.status || '').toLowerCase()
    console.log('poll', id, status, i)
    if (status === 'completed') return row
    if (status === 'failed') throw new Error(row.error_msg || row.errorMsg || 'failed ' + id)
    await sleep(4000)
  }
  throw new Error('timeout ' + id)
}

const LOOK = `把参考图人物转成红果竖屏三维CG短剧角色定妆。
三维渲染，皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光，一眼能看出是3D。
写实人体比例。必须是同一人同一套古装发型服装。
禁止真人照片级毛孔，禁止实拍演员。
禁止二次元平涂卡通，禁止大眼2D动漫，禁止Q版。
禁止染发，禁止现代服装，禁止T恤项链。
白底正面半身，无表情，不要四视图格子，不要文字水印。`

function costumeUrl(name) {
  const row = db.prepare("SELECT url, local_path FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
    || db.prepare("SELECT url, local_path FROM assets WHERE drama_id=? AND type='character' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name.split('·')[0])
  const raw = String(row?.local_path || row?.url || '').trim().replace(/^\/+/, '')
  if (!raw) throw new Error('costume src missing: ' + name)
  return raw.startsWith('static/') ? raw : 'static/' + raw.replace(/^static\//, '')
}

function upsertCostume(name, imgPath) {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const existing = db.prepare("SELECT id FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL").get(DRAMA_ID, name)
  if (existing) {
    db.prepare('UPDATE assets SET url=?, local_path=?, updated_at=? WHERE id=?').run(imgPath, imgPath, now, existing.id)
    console.log('updated costume', name, existing.id)
  } else {
    const info = db.prepare(`
      INSERT INTO assets (drama_id, name, description, type, category, url, local_path, created_at, updated_at)
      VALUES (?, ?, '三维短剧CG', 'costume', 'costume', ?, ?, ?, ?)
    `).run(DRAMA_ID, name, imgPath, imgPath, now, now)
    console.log('inserted costume', name, info.lastInsertRowid)
  }
}

function parseOutfits(raw) {
  if (!raw) return []
  try {
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(j) ? j : []
  } catch { return [] }
}

async function certify(entityId, destName, imgPath) {
  // refresh from db after attach
  await sleep(1500)
  const char = db.prepare('SELECT id,name,reference_images FROM characters WHERE id=?').get(entityId)
  const outfits = parseOutfits(char.reference_images)
  console.log('outfits after attach', outfits.map((o) => ({ label: o.label || o.name, url: String(o.url || '').slice(-40), aid: o.spark_hub_asset_id, st: o.spark_hub_asset_status })))
  const base = path.posix.basename(imgPath)
  let hit = outfits.find((o) => {
    const blob = JSON.stringify(o)
    return blob.includes(base) || String(o.label || '').includes('三维短剧')
  })
  if (!hit) {
    // prefer last 三维短剧
    hit = [...outfits].reverse().find((o) => String(o.label || o.name || '').includes('三维短剧'))
  }
  if (!hit) throw new Error('outfit not found for certify: ' + destName)
  const outfitId = hit.outfit_id || hit.id
  const cand = (hit.candidates || []).find((c) => String(c.url || '').includes(base)) || (hit.candidates || [])[0]
  console.log('certify', outfitId, cand?.id)
  for (let attempt = 1; attempt <= 6; attempt++) {
    const synced = await req(`/portraits/characters/${entityId}/sync-asset`, {
      method: 'POST',
      body: { provider: 'spark_hub', outfit_id: outfitId, candidate_id: cand?.id, force: attempt > 2 },
    })
    const status = String(synced.spark_hub_asset_status || synced.status || '')
    const aid = synced.spark_hub_asset_id || synced.asset_id
    console.log('  cert attempt', attempt, status, aid)
    if (String(status).toLowerCase() === 'active' && aid) return { status, asset_id: aid }
    if (String(status).toLowerCase() === 'failed') {
      await sleep(3000)
      continue
    }
    await sleep(5000)
  }
  throw new Error('cert not active for ' + destName)
}

const exists = db.prepare("SELECT id,url FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL").get(DRAMA_ID, DEST)
let imgPath = exists?.url
let imageId = null

if (imgPath) {
  console.log('costume exists', DEST, imgPath)
} else {
  const refs = [costumeUrl(SRC)]
  console.log('submit', DEST, 'ref', refs[0])
  const submitted = await req('/images', {
    method: 'POST',
    body: {
      image_type: 'studio',
      model: 'gpt-image-2',
      aspect_ratio: '16:9',
      resolution: '1k',
      drama_id: DRAMA_ID,
      prompt: `${LOOK}\n${EXTRA}`,
      reference_images: refs,
    },
  })
  imageId = submitted.id
  console.log('image id', imageId)
  const done = await pollImage(imageId)
  imgPath = done.local_path || done.image_url
  console.log('done', imgPath)
  await req('/images/' + imageId + '/attach', {
    method: 'POST',
    body: {
      entity_type: 'character',
      entity_id: ENTITY_ID,
      drama_id: DRAMA_ID,
      group_label: '三维短剧',
      set_as_default: false,
    },
  })
  upsertCostume(DEST, imgPath)
}

// ensure costume row
upsertCostume(DEST, imgPath)

let cert
try {
  cert = await certify(ENTITY_ID, DEST, imgPath)
} catch (e) {
  console.log('cert err', e.message)
  // if outfit missing because attach didn't add 三维短剧 label, try attach again
  if (imageId) {
    await req('/images/' + imageId + '/attach', {
      method: 'POST',
      body: {
        entity_type: 'character',
        entity_id: ENTITY_ID,
        drama_id: DRAMA_ID,
        group_label: '三维短剧',
        set_as_default: false,
      },
    })
  }
  cert = await certify(ENTITY_ID, DEST, imgPath)
}

const result = { ok: true, dest: DEST, path: imgPath, image_id: imageId, cert }
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('DONE', JSON.stringify(result))
