/**
 * 按红果三维短剧CG重出许非墨/绿梅/随从立绘：光滑CG脸，不是真人，不是卡通。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const OUT = path.join(APP, 'data/tmp/cuojia-ep9-3dlook.json')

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

const JOBS = [
  {
    key: 'xfm', name: '许非墨·三维短剧', entity_id: 912, group_label: '三维短剧',
    refs: ['static/characters/5a2a92d6-5d38-4925-af13-c60764838516.jpg'],
    extra: '青年官员，深黑圆领官常服，冷清俊美，不是徐风清。',
  },
  {
    key: 'lvmei', name: '绿梅·三维短剧', entity_id: 907, group_label: '三维短剧',
    refs: ['static/characters/10a2ca05-cd00-4282-a3f3-58b8e205ebfb.jpg'],
    extra: '许家丫鬟，青绿短袄米白围腰，瘦削清秀，不是祝小萤。',
  },
  {
    key: 'sui', name: '随从·三维短剧', entity_id: 916, group_label: '三维短剧',
    refs: ['static/characters/ab980e4a-a201-4a1e-9974-75116ff52585.jpg'],
    extra: '贴身随从，青灰长随袍束腰，精干清瘦，不是官老爷。',
  },
]

const result = { items: {} }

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
      prompt: `${LOOK}\n${job.extra}`,
      reference_images: job.refs,
    },
  })
  console.log('  id', submitted.id)
  const done = await pollImage(submitted.id)
  const imgPath = done.local_path || done.image_url
  console.log('  done', job.key, imgPath)
  await req('/images/' + submitted.id + '/attach', {
    method: 'POST',
    body: {
      entity_type: 'character',
      entity_id: job.entity_id,
      drama_id: DRAMA_ID,
      group_label: job.group_label,
      set_as_default: false,
    },
  })
  upsertCostume(job.name, imgPath)
  result.items[job.key] = { image_id: submitted.id, path: imgPath }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, ...result }, null, 2))
console.log('DONE', OUT)
