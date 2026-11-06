/**
 * 重出 9136 / 17-2B：祝小萤与红雪人物错，新建任务。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const MODEL = 'jimeng-video-seedance-2.5'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = 62000
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const OLD_ID = 9136
const CODE = '17-2B'
const OUT = path.join(APP, 'data/tmp/cuojia-retry-9136.json')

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
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/') || raw.startsWith('asset://')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickCostume(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('costume missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickScene(location, time) {
  const row = db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL AND (? IS NULL OR time=?) LIMIT 1').get(DRAMA_ID, location, time || null, time || null)
    || db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, location)
  if (!row || !urlOf(row)) throw new Error('scene missing: ' + location)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('voice missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function parseOutfits(raw) {
  if (!raw) return []
  try {
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(j) ? j : []
  } catch { return [] }
}
function sparkRewrite(url) {
  const raw = String(url || '').trim()
  if (!raw || raw.startsWith('asset://')) return raw
  const base = raw.split('/').pop()
  const chars = db.prepare("SELECT reference_images FROM characters WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')").all(DRAMA_ID)
  for (const ch of chars) {
    for (const outfit of parseOutfits(ch.reference_images)) {
      const candidates = [outfit, ...(outfit.candidates || [])]
      for (const c of candidates) {
        const u = String(c.url || c.spark_hub_certified_url || '')
        const aid = c.spark_hub_asset_id || outfit.spark_hub_asset_id
        const st = String(c.spark_hub_asset_status || outfit.spark_hub_asset_status || '').toLowerCase()
        if (!aid || (st && st !== 'active')) continue
        if (u === raw || u.endsWith(base) || raw.endsWith(path.posix.basename(u))) {
          return `asset://${aid}`
        }
      }
    }
  }
  return raw
}

const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=17 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第17集不存在')
const old = db.prepare('SELECT id, status, storyboard_id FROM video_generations WHERE id=?').get(OLD_ID)
console.log('old', old, 'ep', ep.id, 'credits', admin.credits_balance)

const xy = pickCostume('祝小萤·鹅黄徐家日常·三维短剧')
const hx = pickCostume('红雪·定妆·三维短剧')
const sc = pickScene('洞房', '白日')
const vXy = pickVoice('祝小萤的声音')
const vHx = pickVoice('红雪的声音')

const xyUrl = sparkRewrite(xy.url)
const hxUrl = sparkRewrite(hx.url)
console.log('refs', { xy: xyUrl, hx: hxUrl, sc: sc.url, vXy: vXy.url, vHx: vHx.url })

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼。眼睛正常人眼，深棕或黑色瞳孔，只有自然高光。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光，一眼能看出是3D不是真人。
写实人体比例。古装身份、发型、服装跟参考图同一人。
禁止真人实拍，禁止照片级毛孔皮肤，禁止纪录片摄影。
禁止二次元平涂卡通，禁止大眼睛2D动漫，禁止Q版，禁止把人物画成动画片。
配角必须跟主角同一套三维短剧画风，禁止配角变成真人脸。
竖屏9:16、台词驱动、正反打硬切。
禁止横屏，禁止风景空镜，禁止无台词空场景。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。
念白里只说洛子。禁止任何人眼睛闪金光。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。有@音频时音色必须跟着对应@音频。一句一镜，禁止同一镜头里两个人抢着说。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

const header = `@图片1是祝小萤（十八岁女主，心智未开，浅鹅黄交领袄裙，双丫髻或少女发髻，脸必须严格跟@图片1三维短剧立绘同一人；禁止换成红雪脸，禁止换成绿烟脸，禁止换成崔姑娘脸，禁止换成中年妇人，禁止褐衣粗布农妇造型）。@图片2是红雪（徐家丫鬟，豆沙红短袄米灰围裙，脸必须严格跟@图片2三维短剧立绘同一人；禁止换成祝小萤脸，禁止换成绿烟脸）。@图片3是洞房·白日（场景锁定，只用空间陈设）。@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。@音频1是祝小萤的声音，祝小萤每句只用@音频1。@音频2是红雪的声音，红雪每句只用@音频2。`

const prompt = `${header}
[分镜编号]：${CODE}｜骂回去，她就不说了吗？·重出
时长：约 19s｜镜头数：7 个｜画幅：9:16 竖屏｜3D

[场景空间]
白日，徐府洞房。第一句必须祝小萤先开口。第一帧就要有人在说话。
祝小萤：浅鹅黄交领袄裙，少女脸，心智未开认真发呆；禁止褐衣、禁止麻衣、禁止中年脸。
红雪：豆沙红丫鬟装，眼圈可以红，但脸必须是红雪参考图；禁止穿成祝小萤的鹅黄衣。
两人必须是两张不同的脸。禁止真人实拍脸。

[人物、动作与台词]
【镜头1·骂回去，她就不说 / 近景】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
【音效】红雪眼圈红了。
祝小萤（认真地，只用@音频1）：“骂回去，她就不说了吗？”

【镜头2·不知道。 / 近景】
【85mm｜红雪，低声｜常速硬切｜焦点锁红雪】
【音效】环境音。
红雪（低声，只用@音频2）：“不知道。”

【镜头3·小萤也不知道。 / 近景】
【85mm｜祝小萤，点头｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（点头，只用@音频1）：“小萤也不知道。”

【镜头4·夫人，您怎么不骂 / 近景】
【85mm｜红雪，低声｜常速硬切｜焦点锁红雪】
【音效】环境音。
红雪（低声，只用@音频2）：“夫人，您怎么不骂她。”

【镜头5·她说的是真的呀。 / 近景】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（认真地，只用@音频1）：“她说的是真的呀。”

【镜头6·小萤脑子是不太对 / 近景】
【85mm｜祝小萤，补一句｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（补一句，只用@音频1）：“小萤脑子是不太对。”

【镜头7·夫人，您别这么说 / 近景收尾】
【85mm｜红雪，急｜常速硬切｜焦点锁红雪】
【音效】环境音。
红雪（急，只用@音频2）：“夫人，您别这么说。”

[镜头语言]
骂回去，她就不说了吗 → 不知道。 → 小萤也不知道。 → 夫人，您怎么不骂她。 → 她说的是真的呀。 → 小萤脑子是不太对。 → 夫人，您别这么说。

${STYLE}`

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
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

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

async function waitThrottle() {
  const last = db.prepare(`
    SELECT id, created_at FROM video_generations
    WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id DESC LIMIT 1
  `).get(admin.id)
  if (!last?.created_at) return
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T') + (raw.includes('Z') ? '' : 'Z'))
  const wait = Number.isFinite(t) ? t + WAIT_MS - Date.now() + 2000 : WAIT_MS
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after', last.id)
    await sleep(wait)
  }
}

const imgs = [
  { type: 'image', role: 'reference_image', label: '祝小萤·鹅黄徐家日常·三维短剧', url: xyUrl, index: 1 },
  { type: 'image', role: 'reference_image', label: '红雪·定妆·三维短剧', url: hxUrl, index: 2 },
  { type: 'image', role: 'reference_image', label: '洞房·白日', url: sc.url, index: 3 },
]
const body = {
  prompt,
  jimeng: true,
  provider: 'jimeng_web',
  model: MODEL,
  resolution: RESOLUTION,
  duration: 19,
  aspect_ratio: ASPECT,
  drama_id: DRAMA_ID,
  episode_id: ep.id,
  episode_number: 17,
  reference_mode: 'multiple',
  reference_image_urls: imgs.map((r) => r.url),
  content_refs: [
    ...imgs,
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
    { type: 'audio', role: 'reference_audio', label: '祝小萤的声音', url: vXy.url, index: 1 },
    { type: 'audio', role: 'reference_audio', label: '红雪的声音', url: vHx.url, index: 2 },
  ],
  studio_submit_grace: true,
  submit_grace_sec: 8,
}

let row = null
for (let attempt = 1; attempt <= 8; attempt++) {
  await waitThrottle()
  try {
    row = await req('/videos', { method: 'POST', body })
    break
  } catch (err) {
    const msg = String(err?.message || err)
    const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
    if (!retrySec && !msg.includes('过于频繁')) throw err
    const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
    console.log('throttle', attempt, msg, 'wait', wait)
    await sleep(wait)
  }
}
if (!row) throw new Error('submit failed')

fs.mkdirSync(path.dirname(OUT), { recursive: true })
const result = {
  ok: true,
  retry_of: OLD_ID,
  code: CODE,
  id: row.id,
  status: row.status,
  provider: row.provider,
  duration: row.duration,
  prompt_len: prompt.length,
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('SUBMITTED', JSON.stringify(result))
