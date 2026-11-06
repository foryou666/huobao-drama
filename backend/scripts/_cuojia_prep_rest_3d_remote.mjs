/**
 * 把后续主创立绘转成红果三维短剧CG，并提交通道10人像认证。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const OUT = path.join(APP, 'data/tmp/cuojia-rest-3dlook.json')

process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    const k = m[1]
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(k in process.env) || !String(process.env[k] || '').trim()) process.env[k] = v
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
    || db.prepare("SELECT url, local_path FROM assets WHERE drama_id=? AND type='costume' AND deleted_at IS NULL AND name LIKE ? LIMIT 1").get(DRAMA_ID, name.split('·')[0] + '%')
  const raw = String(row?.local_path || row?.url || '').trim().replace(/^\/+/, '')
  if (!raw) throw new Error('costume src missing: ' + name)
  return raw.startsWith('static/') ? raw : 'static/' + raw.replace(/^static\//, '')
}

const JOBS = [
  { src: '祝小萤·鹅黄徐家日常', entity_id: 914, extra: '十八岁少女祝小萤，浅鹅黄交领袄裙，双丫髻，心智未开清秀稚气。不是红雪不是绿梅不是崔姑娘。' },
  { src: '祝小萤·九岁', entity_id: 914, extra: '九岁的祝小萤，同一骨相缩小，颈间小银锁，豆绿色或藕粉旧衣。不是十八岁。' },
  { src: '祝小萤·许家藕粉旧衣', entity_id: 914, extra: '十八岁祝小萤，洗旧浅藕粉交领长裙。禁止豆绿色，禁止大红嫁衣。' },
  { src: '祝小萤·青灰披风', entity_id: 914, extra: '祝小萤内穿鹅黄袄裙，外罩青灰男子披风。露出整张脸。' },
  { src: '祝小萤·立春月白', entity_id: 914, extra: '一年后祝小萤，月白色交领长裙，更整齐。同一人。' },
  { src: '祝小萤·替嫁红嫁衣', entity_id: 914, extra: '祝小萤大红金绣喜服，盖头掀到脑后露出整张脸。同一人。禁止蒙脸。' },
  { src: '祝小萤·徐家大婚', entity_id: 914, extra: '祝小萤正娶喜服，大红金绣，盖头掀到脑后露脸。比船上嫁衣更华贵。' },
  { src: '徐风清·知府常服', entity_id: 910, extra: '二十八岁曲州知府徐风清，深青织金常服，温润成熟。不是许非墨。' },
  { src: '徐老夫人·定妆', entity_id: 911, extra: '七十岁徐老夫人，银白发髻金钗，深褐织金袄裙。张嘴就凶心里最软。' },
  { src: '红雪·定妆', entity_id: 905, extra: '十九岁徐家丫鬟红雪，豆沙红短袄米灰围裙。护主。不是祝小萤不是崔姑娘。' },
  { src: '绿烟·定妆', entity_id: 908, extra: '二十岁徐家丫鬟绿烟，圆脸微胖，豆绿色短袄。不是绿梅不是祝小萤。' },
  { src: '许非墨·少年', entity_id: 912, extra: '九到十岁少年许非墨，浅灰蓝竹纹袍。同一人缩小，不是徐风清。' },
  { src: '厨娘·定妆', entity_id: 918, extra: '许家厨娘，中年妇人短袄围裙。三维短剧配角，禁止真人脸。' },
  { src: '崔姑娘·定妆', entity_id: 904, extra: '崔姑娘，顶替逃婚的新娘，大红嫁衣盖头掀后。不是祝小萤。' },
  { src: '洒墨·定妆', entity_id: 909, extra: '徐风清小厮洒墨，蓝灰短褐。瘦高嘴快。禁止真人脸。' },
  { src: '白眉大夫·定妆', entity_id: 902, extra: '六十岁白眉大夫，米白医袍花白须。禁止现代白大褂，禁止真人脸。' },
  { src: '管家·定妆', entity_id: 917, extra: '徐府管家，青灰长袍。配角三维短剧，禁止真人脸。' },
]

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
    if (Array.isArray(j)) return j
    return []
  } catch { return [] }
}

async function certify(entityId, destName, imgPath) {
  const char = db.prepare('SELECT id,name,reference_images FROM characters WHERE id=?').get(entityId)
  const outfits = parseOutfits(char.reference_images)
  const hit = outfits.find((o) => {
    const label = String(o.label || '')
    const url = String(o.url || '') + JSON.stringify(o.candidates || [])
    return label.includes('三维短剧') && (url.includes(imgPath.replace(/^static\//, '').slice(-20)) || label === destName || destName.includes(label))
  }) || outfits.find((o) => String(o.label || '').includes('三维短剧') && String(o.url || '').includes(path.posix.basename(imgPath)))
  if (!hit) {
    console.log('  certify skip, outfit not found yet for', destName)
    return
  }
  const outfitId = hit.outfit_id || hit.id
  const cand = (hit.candidates || []).find((c) => String(c.url || '').includes(path.posix.basename(imgPath))) || (hit.candidates || [])[0]
  console.log('  certify', outfitId, cand?.id)
  const synced = await req(`/portraits/characters/${entityId}/sync-asset`, {
    method: 'POST',
    body: { provider: 'spark_hub', outfit_id: outfitId, candidate_id: cand?.id, force: false },
  })
  const status = String(synced.spark_hub_asset_status || synced.status || '')
  console.log('  cert', status, synced.spark_hub_asset_id || synced.asset_id)
  if (status.toLowerCase() === 'failed') throw new Error('cert failed ' + destName)
}

const result = { items: {} }
for (const job of JOBS) {
  const dest = job.src + '·三维短剧'
  try {
  const exists = db.prepare("SELECT id,url FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL").get(DRAMA_ID, dest)
  if (exists?.url) {
    console.log('skip exists', dest, exists.url)
    result.items[dest] = { skipped: true, path: exists.url }
    try { await certify(job.entity_id, dest, exists.url) } catch (e) { console.log('  recert', e.message) }
    continue
  }
  const refs = [costumeUrl(job.src)]
  console.log('submit', dest, 'ref', refs[0])
  const submitted = await req('/images', {
    method: 'POST',
    body: {
      image_type: 'studio',
      model: 'gpt-image-2',
      aspect_ratio: '16:9',
      resolution: '1k',
      drama_id: DRAMA_ID,
      prompt: `${LOOK}\n${job.extra}`,
      reference_images: refs,
    },
  })
  console.log('  id', submitted.id)
  const done = await pollImage(submitted.id)
  const imgPath = done.local_path || done.image_url
  console.log('  done', imgPath)
  await req('/images/' + submitted.id + '/attach', {
    method: 'POST',
    body: {
      entity_type: 'character',
      entity_id: job.entity_id,
      drama_id: DRAMA_ID,
      group_label: '三维短剧',
      set_as_default: false,
    },
  })
  upsertCostume(dest, imgPath)
  try { await certify(job.entity_id, dest, imgPath) } catch (e) { console.log('  cert err', e.message) }
  result.items[dest] = { image_id: submitted.id, path: imgPath }
  } catch (err) {
    console.log('JOB FAIL', dest, err.message)
    result.items[dest] = { error: String(err.message || err) }
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, ...result }, null, 2))
console.log('DONE 3d', OUT)
