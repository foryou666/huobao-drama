/**
 * 生成「红盖头罩脸」道具图 + 祝小萤罩盖头定妆，挂到 drama 44。
 * 现有替嫁立绘是露脸的，视频里盖头会掉。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = Number(process.env.CUOJIA_DRAMA_ID || 44)
const OUT = process.env.CUOJIA_VEIL_OUT || path.join(APP, 'data/tmp/cuojia-veil-on.json')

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
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

const XY_RED = 'static/characters/db59a835-f64f-441d-be4c-53a9e3bf6b5a.jpg'
const VEIL = 'static/props/b68f9974-0161-4642-9204-9b53ad65db80.jpg'

async function req(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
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

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function pollImage(id) {
  for (let i = 0; i < 90; i++) {
    const row = await req('/images/' + id)
    const status = String(row.status || '').toLowerCase()
    console.log('poll', id, status, i)
    if (status === 'completed') return row
    if (status === 'failed') throw new Error(row.error_msg || row.errorMsg || 'image failed ' + id)
    await sleep(4000)
  }
  throw new Error('image timeout ' + id)
}

const JOBS = [
  {
    key: 'veilOn',
    entity_type: 'prop',
    create_entity: { name: '红盖头罩脸', description: '红盖头从头顶罩住头脸的穿戴形态' },
    group_label: '主图',
    prompt: `白底静物道具图，16:9。画风必须跟参考图里的红盖头完全一致：大红缎、金绣凤凰牡丹、金色流苏穗。
画面左右两件同一块盖头：
左侧：红盖头已经罩在头上的穿戴形态，圆顶，布从额头盖过下巴垂到肩，完全罩住头和脸，看不见五官，不是空壳歪戴，金穗自然下垂。
右侧：同一块盖头叠放。
禁止出现完整人脸，禁止真人照片，禁止西式白头纱，禁止蕾丝，禁止文字水印。只拍盖头本身。`,
    refs: [VEIL],
  },
  {
    key: 'xyVeil',
    entity_type: 'character',
    entity_id: 914,
    group_label: '红盖头罩脸',
    set_as_default: false,
    prompt: `图片1是祝小萤同一人同一套大红金绣嫁衣定妆。图片2是红盖头布料花纹。
画风必须跟图片1一致，同一张十八岁脸同一双丫髻同一套嫁衣。
把图片2的红盖头从头顶完全罩在她头上：盖头下沿过下巴垂到肩，金穗垂着。透过薄纱只能隐约看见嘴和眼睛的位置，禁止掀到脑后，禁止露出整张脸，禁止露额头，禁止露完整五官。
左侧正面半身（胸部以上），盖头罩脸。不要白底四视图格子，不要文字水印。不要二次元大眼。`,
    refs: [XY_RED, VEIL],
  },
]

const result = { drama_id: DRAMA_ID, items: {} }

for (const job of JOBS) {
  console.log('submit', job.key)
  const submitted = await req('/images', {
    method: 'POST',
    body: {
      image_type: 'studio',
      model: 'gpt-image-2',
      aspect_ratio: '16:9',
      resolution: '1k',
      drama_id: DRAMA_ID,
      prompt: job.prompt,
      reference_images: job.refs,
    },
  })
  console.log('  id', submitted.id)
  const done = await pollImage(submitted.id)
  const imgPath = done.local_path || done.image_url
  console.log('  done', job.key, imgPath)

  const attachBody = {
    entity_type: job.entity_type,
    drama_id: DRAMA_ID,
    group_label: job.group_label,
    set_as_default: job.set_as_default === true,
  }
  if (job.entity_id) attachBody.entity_id = job.entity_id
  if (job.create_entity) attachBody.create_entity = job.create_entity
  const attached = await req('/images/' + submitted.id + '/attach', { method: 'POST', body: attachBody })
  console.log('  attached', job.key, JSON.stringify(attached))

  result.items[job.key] = {
    image_id: submitted.id,
    path: imgPath,
    attached,
  }
}

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
const xyPath = result.items.xyVeil?.path
if (xyPath) {
  const name = '祝小萤·红盖头罩脸'
  const existing = db.prepare("SELECT id FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL").get(DRAMA_ID, name)
  if (existing) {
    db.prepare('UPDATE assets SET url=?, local_path=?, updated_at=? WHERE id=?').run(xyPath, xyPath, now, existing.id)
    console.log('updated costume', name, existing.id)
  } else {
    const info = db.prepare(`
      INSERT INTO assets (drama_id, name, description, type, category, url, local_path, created_at, updated_at)
      VALUES (?, ?, ?, 'costume', 'costume', ?, ?, ?, ?)
    `).run(DRAMA_ID, name, '大红嫁衣红盖头罩脸', xyPath, xyPath, now, now)
    console.log('inserted costume', name, info.lastInsertRowid)
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, ...result }, null, 2))
console.log('DONE veil-on', OUT)
