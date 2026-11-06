/**
 * 把角色改成「一眼能看出的三维动画」，禁止照片级真人。
 * 生成：祝小萤红盖头三维 / 红雪三维 / 徐风清三维
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = Number(process.env.CUOJIA_DRAMA_ID || 44)
const OUT = path.join(APP, 'data/tmp/cuojia-3d-anim.json')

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
    if (status === 'failed') throw new Error(row.error_msg || row.errorMsg || 'image failed ' + id)
    await sleep(4000)
  }
  throw new Error('image timeout ' + id)
}

const ANIM = `【强制画风·必须一眼看出是三维动画】
输出必须是三维动画电影角色，不是真人，不是照片，不是虚幻写实数字人。
皮肤是光滑的动画CG材质，没有毛孔、没有真人妆面、没有摄影感。头发是三维模型，不是真人发丝。有清晰的三维轮廓光和体块。
画风接近国产三维动画长片角色（哪吒、长安三万里那种CG角色），禁止真人实拍，禁止照片级皮肤，禁止超写实数字人，禁止纪录片景深。
只借用参考图的人物身份、服装和发型，必须换画风。白底，正面半身。不要四视图格子，不要文字水印。`

const XY_RED = 'static/characters/db59a835-f64f-441d-be4c-53a9e3bf6b5a.jpg'
const XY_VEIL = 'static/images/ebb3e708-2114-4707-8b01-918636775c23.png'
const VEIL = 'static/props/b68f9974-0161-4642-9204-9b53ad65db80.jpg'
const HX = 'static/characters/5e30ddb6-3069-4a96-a426-cbcfe36dba9f.jpg'
const XF = 'static/characters/0c8fa6c7-67c9-4012-a544-5b6d7330b299.jpg'

const result = { drama_id: DRAMA_ID, items: {} }

async function gen(job) {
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
    set_as_default: false,
  }
  if (job.entity_id) attachBody.entity_id = job.entity_id
  if (job.create_entity) attachBody.create_entity = job.create_entity
  const attached = await req('/images/' + submitted.id + '/attach', { method: 'POST', body: attachBody })
  console.log('  attached', job.key)
  result.items[job.key] = { image_id: submitted.id, path: imgPath, attached }
  return imgPath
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
      VALUES (?, ?, ?, 'costume', 'costume', ?, ?, ?, ?)
    `).run(DRAMA_ID, name, '三维动画定妆', imgPath, imgPath, now, now)
    console.log('inserted costume', name, info.lastInsertRowid)
  }
}

const xyPath = await gen({
  key: 'xy3d',
  entity_type: 'character',
  entity_id: 914,
  group_label: '红盖头三维动画',
  refs: [XY_RED, XY_VEIL, VEIL],
  prompt: `${ANIM}
图片1是祝小萤身份（十八岁，双丫髻，大红金绣嫁衣）。图片2是盖头罩脸的戴法。图片3是红盖头布料。
把她画成三维动画角色：红盖头必须从头顶罩过下巴垂到肩，透过薄纱只能隐约看见嘴型，禁止掀到脑后，禁止露整张脸。同一人同一套嫁衣。`,
})
upsertCostume('祝小萤·红盖头三维动画', xyPath)

const hxPath = await gen({
  key: 'hx3d',
  entity_type: 'character',
  entity_id: 905,
  group_label: '三维动画',
  refs: [HX, xyPath],
  prompt: `${ANIM}
图片1是红雪身份：十九岁徐家丫鬟，双丫髻粉花钗，豆沙红交领短袄，米灰围裙，深色长裙。图片2是已经转好的三维动画画风，必须跟图片2同一套三维动画，不要把红雪画成真人。
红雪不是祝小萤，不是新娘，不要盖头。正面半身。`,
})
upsertCostume('红雪·三维动画', hxPath)

const xfPath = await gen({
  key: 'xf3d',
  entity_type: 'character',
  entity_id: 910,
  group_label: '三维动画',
  refs: [XF, xyPath],
  prompt: `${ANIM}
图片1是徐风清身份：二十八岁知府，深青织金圆领常服，青玉带，黑靴。图片2是三维动画画风，必须跟图片2同一套三维动画，不要画成真人。
不要换成许非墨。正面半身无表情。`,
})
upsertCostume('徐风清·三维动画', xfPath)

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, ...result }, null, 2))
console.log('DONE 3d-anim', OUT)
