import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import { createRequire } from 'module'
import { randomUUID } from 'crypto'

const APP = "/opt/hongguoduanju"
const PROMPT = "电影级AI仿真人短剧，超写实，故事信息密度高，禁止空洞空镜堆砌。中近景为主，前景-中景-后景分层。严格保持参考图少年仲景面部与服装；武侯祠山门仅在最后一次转场出现。禁止硬切；唯一时空转场用「转身显影」。无字幕水印，无血腥，无卡通。少航拍、少无人物空镜。\n\n情节必须讲清：巷中见疫 → 搭脉有异 → 立誓救人 → 奔出回身 → 一转身已是武侯祠今日 → 落幅圣地仍在。\n\n【0–6s｜中景】东汉土街，前景破陶，中景少年仲景停步，后景疫雾中有人倒下被搀扶。他冲上前扶起病者手腕，眼神急切。旁白：「南阳郡，病如潮。」\n\n【6–12s｜近景特写】搭脉大特写：指下淡金脉丝一闪，他瞳孔骤缩，咬牙。旁白：「脉象……乱了。」\n\n【12–18s｜中近景】他起身抱药篓，对身后人群拱手立誓，脚步已转向城外。旁白：「无人救，我来救。」\n\n【18–26s｜中近景·转身显影】他缓缓回身望向镜头；身后疫街在一转之间显影为今日武侯祠山门（红墙三券门、石狮、匾额「武侯祠」、古柏蓝天），人物始终实焦，禁止切断。旁白：「一转身——千年。」\n\n【26–30s｜仰角中景】山门压向画面，他（或虚化为今人背影）立于石阶前，定格有力。旁白：「松柏仍在。」\n\n每个镜头段落配乐收束后再接下句；旁白中低男声，庄严有力。超写实皮肤布料质感。"
const REMOTE_FILES = ["/tmp/zhongjing-ep1a-refs/01-01-zhongjing-youth-front.jpg","/tmp/zhongjing-ep1a-refs/02-02-zhongjing-youth-side.jpg","/tmp/zhongjing-ep1a-refs/03-01-shanmen.jpg","/tmp/zhongjing-ep1a-refs/04-06-longgang-songcui.jpg"]
const OUT = '/tmp/zhongjing-ep1a-v2-result.json'

process.chdir(path.join(APP, 'backend'))
const require = createRequire(path.join(APP, 'backend/package.json'))
const Database = require('better-sqlite3')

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

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const { saveUploadedFile } = await import(pathToFileURL(path.join(APP, 'backend/src/utils/storage.ts')).href)

const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
console.log('admin', JSON.stringify({ id: admin.id, username: admin.username, credits: admin.credits_balance }))

const imageUrls = []
for (const src of REMOTE_FILES) {
  if (!fs.existsSync(src)) throw new Error('missing ref ' + src)
  const buf = fs.readFileSync(src)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const saved = await saveUploadedFile(ab, 'uploads', 'zhongjing-' + randomUUID().slice(0, 8) + path.extname(src))
  const url = saved.startsWith('/') ? saved : '/' + saved
  imageUrls.push(url)
  console.log('saved', src, '->', url)
}

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

const body = {
  xyq: true,
  provider: 'xyq_web',
  xyq_auto_session: true,
  model: 'xyq-video-seedance-2.5',
  prompt: PROMPT,
  duration: 30,
  aspect_ratio: '16:9',
  resolution: '720p',
  reference_mode: 'multiple',
  image_url: imageUrls[0],
  reference_image_urls: imageUrls,
  content_refs: imageUrls.map((url, idx) => ({ type: 'image', url, label: '参考图' + (idx + 1) })),
}

console.log('submit xyq', { model: body.model, duration: body.duration, refs: imageUrls.length })
const createResp = await fetch('http://127.0.0.1:5679/api/v1/videos', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  body: JSON.stringify(body),
})
const createJson = await createResp.json().catch(() => ({}))
if (!createResp.ok || !createJson?.data?.id) {
  console.error(JSON.stringify(createJson, null, 2))
  throw new Error('submit failed: ' + (createJson.message || createResp.status))
}
const id = createJson.data.id
console.log('submitted', JSON.stringify({
  id,
  status: createJson.data.status,
  user_id: createJson.data.user_id,
  provider: createJson.data.provider,
  model: createJson.data.model,
  username: admin.username,
}))

let final = createJson.data
for (let i = 1; i <= 80; i++) {
  await new Promise((r) => setTimeout(r, i === 1 ? 5000 : 8000))
  const r = await fetch('http://127.0.0.1:5679/api/v1/videos/' + id, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
  })
  const j = await r.json().catch(() => ({}))
  const row = j.data || {}
  final = row
  const st = row.status || '?'
  const err = row.error_msg || row.errorMsg || ''
  const url = row.video_url || row.local_path || row.oss_url || ''
  console.log('poll ' + i + ': status=' + st + (err ? ' err=' + String(err).slice(0, 160) : '') + (url ? ' url=' + String(url).slice(0, 120) : ''))
  if (st === 'completed' || st === 'failed' || st === 'canceled') break
}

fs.writeFileSync(OUT, JSON.stringify({
  id,
  admin: { id: admin.id, username: admin.username },
  refs: imageUrls,
  result: final,
}, null, 2))
console.log('RESULT_JSON=' + OUT)
if (final.status === 'failed' || final.status === 'canceled') {
  process.exit(2)
}
