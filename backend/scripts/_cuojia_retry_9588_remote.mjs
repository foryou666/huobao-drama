/**
 * 重出 9588(75-1B)：补挂同心络道具，与 9587/9589 一致。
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
const OLD_ID = 9588
const CODE = '75-1B'
const OUT = path.join(APP, 'data/tmp/cuojia-retry-9588.json')
const LUOZI_REF = 'static/props/490a89fa-1484-4fb4-81c2-740b722831b5.jpg'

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
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) return null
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

const lockAbs = path.join(APP, 'data', LUOZI_REF)
if (!fs.existsSync(lockAbs)) throw new Error('luozi ref missing ' + LUOZI_REF)

const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=75 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第75集不存在')
console.log('old', OLD_ID, 'ep', ep.id, 'credits', admin.credits_balance)

const xy = pickCostume('祝小萤·鹅黄徐家日常·三维短剧')
const lm = pickCostume('绿梅·三维短剧')
const hx = pickCostume('红雪·定妆·三维短剧')
const sc = pickScene('徐府东院', '白日') || pickScene('徐府东院', '夜')
const vXy = pickVoice('祝小萤的声音')
const vLm = pickVoice('绿梅的声音')

const xyUrl = sparkRewrite(xy.url)
const lmUrl = sparkRewrite(lm.url)
const hxUrl = sparkRewrite(hx.url)
console.log('refs', { xy: xyUrl, lm: lmUrl, hx: hxUrl, sc: sc?.url, luozi: LUOZI_REF })

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼。眼睛正常人眼，深棕或黑色瞳孔，只有自然高光。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光，一眼能看出是3D不是真人。
写实人体比例。古装身份、发型、服装跟参考图同一人。
禁止真人实拍，禁止照片级毛孔皮肤，禁止纪录片摄影。
禁止二次元平涂卡通，禁止大眼睛2D动漫，禁止Q版。
竖屏9:16、台词驱动、正反打硬切。
禁止横屏，禁止风景空镜。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。
念白里只说洛子。禁止任何人眼睛闪金光。

[强制道具·同心洛子]
手里/箱中的洛子必须是@图片5那只同心络：手工丝线编成的同心结洛子，外形跟参考图同一件。
必须与上一镜9587/邻镜同一款洛子，禁止换成别的结、绣花球、香囊、现代挂件。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。有@音频时音色必须跟着对应@音频。一句一镜。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

const header = `@图片1是祝小萤（十八岁女主，浅鹅黄交领袄裙；脸必须跟@图片1同一人）。@图片2是绿梅（青绿丫鬟装；脸必须跟@图片2同一人；不是祝小萤）。@图片3是红雪（豆沙红丫鬟装；脸必须跟@图片3同一人）。${sc ? '@图片4是徐府东院场景（只用空间陈设）。' : ''}@图片5是同心络道具（手工丝线同心结洛子；成片必须是这只洛子，禁止换成别的样式）。@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。@音频1是祝小萤的声音，祝小萤每句只用@音频1。@音频2是绿梅的声音，绿梅每句只用@音频2。`

const prompt = `${header}
[分镜编号]：${CODE}｜这一只打的不是这样·洛子重出
时长：约 17s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
白日，徐府东院。第一句必须祝小萤先开口。
眼前有一箱洛子，小萤拿起的那一只必须是@图片5那只同心络外形，与上一镜同一款。
禁止空镜。禁止洛子外形跳戏。

[人物、动作与台词]
【镜头1·这一只，打的不是这样 / 近景】
【85mm｜祝小萤认真地，手里拿着@图片5那只洛子看｜常速硬切｜焦点先锁洛子再锁祝小萤嘴】
【音效】小萤伸手拿起一只洛子；箱盖铜锁轻晃。
祝小萤（认真地，只用@音频1）：“这一只，打的不是这样。”

【镜头2·哪里不一样。 / 近景】
【85mm｜绿梅，抬头｜常速硬切｜焦点锁绿梅】
【音效】环境音。
绿梅（抬头，只用@音频2）：“哪里不一样。”

【镜头3·收针要往里藏。 / 近景】
【85mm｜祝小萤指着手里那只洛子｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（指着，只用@音频1）：“收针要往里藏。”

【镜头4·藏进去，才不会硌手。 / 近景】
【85mm｜祝小萤，补一句，洛子仍入画｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（补一句，只用@音频1）：“藏进去，才不会硌手。”

【镜头5·这箱子，留下吧。 / 近景】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
【音效】环境音。
祝小萤（认真地，只用@音频1）：“这箱子，留下吧。”

【镜头6·大人说，随夫人。 / 近景收尾】
【85mm｜绿梅，顿｜常速硬切｜焦点锁绿梅】
【音效】环境音。
绿梅（顿，只用@音频2）：“大人说，随夫人。”
成片洛子必须跟@图片5同一只同心络。

[镜头语言]
这一只打的不是这样 → 哪里不一样 → 收针要往里藏 → 才不会硌手 → 这箱子留下吧 → 随夫人。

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
  { type: 'image', role: 'reference_image', label: '绿梅·三维短剧', url: lmUrl, index: 2 },
  { type: 'image', role: 'reference_image', label: '红雪·定妆·三维短剧', url: hxUrl, index: 3 },
]
if (sc) imgs.push({ type: 'image', role: 'reference_image', label: `${sc.location}·${sc.time || '白日'}`, url: sc.url, index: 4 })
imgs.push({ type: 'image', role: 'reference_image', label: '同心络', url: LUOZI_REF, index: sc ? 5 : 4 })

const audios = []
if (vXy) audios.push({ type: 'audio', role: 'reference_audio', label: '祝小萤的声音', url: vXy.url, index: audios.length + 1 })
if (vLm) audios.push({ type: 'audio', role: 'reference_audio', label: '绿梅的声音', url: vLm.url, index: audios.length + 1 })

const body = {
  prompt,
  jimeng: true,
  provider: 'jimeng_web',
  model: MODEL,
  resolution: RESOLUTION,
  duration: 17,
  aspect_ratio: ASPECT,
  drama_id: DRAMA_ID,
  episode_id: ep.id,
  episode_number: 75,
  reference_mode: 'multiple',
  reference_image_urls: imgs.map((r) => r.url),
  content_refs: [
    ...imgs,
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
    ...audios,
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
  luozi: LUOZI_REF,
  prompt_len: prompt.length,
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('SUBMITTED', JSON.stringify(result))
