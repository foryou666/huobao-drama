/**
 * 重出 9578(73-3B)：补挂小银锁道具参考，禁止生成成真正门锁。
 * 与上一镜 9577 同一把银锁（红绳莲花、边角烧黑）。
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
const OLD_ID = 9578
const CODE = '73-3B'
const OUT = path.join(APP, 'data/tmp/cuojia-retry-9578.json')
// 与 9577 同一张道具图，保证上下镜一致
const LOCK_REF = 'static/props/8cdf9306-6fb9-4464-97b1-80919f4e8c60.jpg'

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
function pickSceneLike(...names) {
  for (const n of names) {
    const row = db.prepare("SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND deleted_at IS NULL AND location LIKE ? LIMIT 1").get(DRAMA_ID, '%' + n + '%')
    if (row && urlOf(row)) return { ...row, url: urlOf(row) }
  }
  return null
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

const lockAbs = path.join(APP, 'data', LOCK_REF)
if (!fs.existsSync(lockAbs)) throw new Error('lock ref missing ' + LOCK_REF)

const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=73 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第73集不存在')
console.log('old', OLD_ID, 'ep', ep.id, 'credits', admin.credits_balance, 'lock', LOCK_REF)

const doc = pickCostume('白眉大夫·定妆·三维短剧')
const xfm = pickCostume('许非墨·三维短剧')
const sc = pickSceneLike('医馆门外', '医馆诊', '医馆')
const vXfm = pickVoice('许非墨的声音')
const vDoc = pickVoice('白眉大夫的声音')

const docUrl = sparkRewrite(doc.url)
const xfmUrl = sparkRewrite(xfm.url)
console.log('refs', { doc: docUrl, xfm: xfmUrl, sc: sc?.url, lock: LOCK_REF, vXfm: vXfm?.url, vDoc: vDoc?.url || 'MISSING' })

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
禁止任何人眼睛闪金光。

[强制道具·小银锁]
案上/手里的锁必须是@图片4那只小银锁：红绳、银质颈饰锁片、莲花纹、边角烧黑一块。
禁止生成成真正的铁门锁、挂锁、铜锁、现代钥匙锁、大锁头。
必须与上一镜同一把银锁外形，只允许这只锁。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。有@音频时音色必须跟着对应@音频。一句一镜。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

const voiceBits = []
if (vDoc) voiceBits.push('@音频1是白眉大夫的声音，白眉大夫每句只用@音频1。')
if (vXfm) voiceBits.push(`@音频${vDoc ? 2 : 1}是许非墨的声音，许非墨每句只用@音频${vDoc ? 2 : 1}。`)

const header = `@图片1是白眉大夫（六十岁白眉医翁，米白医袍花白须，脸必须跟@图片1同一人）。@图片2是许非墨（深黑官常服，冷清；脸必须跟@图片2同一人；不是徐风清）。${sc ? '@图片3是医馆门外场景（只用空间陈设）。' : ''}@图片4是小银锁道具（红绳银锁、莲花纹、边角烧黑一块；成片必须是这只锁，禁止换成真正门锁/挂锁，禁止金色，禁止全新无烧痕）。@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${voiceBits.join('')}`

const aDoc = vDoc ? '@音频1' : ''
const aXfm = vDoc ? (vXfm ? '@音频2' : '') : (vXfm ? '@音频1' : '')

const prompt = `${header}
[分镜编号]：${CODE}｜那就是了·银锁重出
时长：约 19s｜镜头数：7 个｜画幅：9:16 竖屏｜3D

[场景空间]
白日，医馆。第一句必须白眉大夫先开口。
案上始终有@图片4那只小银锁（红绳莲花、边角烧黑），白眉大夫把它推过去，许非墨把它攥住/接过来。
禁止空镜。禁止出现真正铁门锁或挂锁。

[人物、动作与台词]
【镜头1·那就是了。 / 近景】
【85mm｜白眉大夫，点头，案上银锁入画｜常速硬切｜焦点锁白眉大夫】
【音效】许非墨的手在案上撑着；老大夫把银锁推过去。
白眉大夫（点头${aDoc ? '，只用' + aDoc : ''}）：“那就是了。”

【镜头2·这锁，能不能给我 / 近景】
【85mm｜许非墨，低声，看案上银锁｜常速硬切｜焦点锁许非墨嘴】
【音效】环境音。
许非墨（低声${aXfm ? '，只用' + aXfm : ''}）：“这锁，能不能给我。”

【镜头3·本来就是她的东西 / 近景】
【85mm｜白眉大夫，看他｜常速硬切｜焦点锁白眉大夫】
【音效】环境音。
白眉大夫（看他${aDoc ? '，只用' + aDoc : ''}）：“本来就是她的东西。”

【镜头4·她娘留下的。 / 近景】
【85mm｜许非墨，低声｜常速硬切｜焦点锁许非墨】
【音效】环境音。
许非墨（低声${aXfm ? '，只用' + aXfm : ''}）：“她娘留下的。”

【镜头5·所以她不敢丢。 / 近景】
【85mm｜白眉大夫，点头｜常速硬切｜焦点锁白眉大夫】
【音效】环境音。
白眉大夫（点头${aDoc ? '，只用' + aDoc : ''}）：“所以她不敢丢。”

【镜头6·她要是问你，就说 / 近景】
【85mm｜白眉大夫，顿｜常速硬切｜焦点锁白眉大夫】
【音效】环境音。
白眉大夫（顿${aDoc ? '，只用' + aDoc : ''}）：“她要是问你，就说毒从这上头来的。”

【镜头7·多谢。 / 近景收尾】
【85mm｜许非墨接过@图片4那只银锁攥住｜常速硬切｜焦点先锁银锁再锁许非墨】
【音效】银锁轻响。
许非墨（接过来${aXfm ? '，只用' + aXfm : ''}）：“多谢。”
成片银锁必须是红绳莲花银锁、边角烧黑，禁止门锁挂锁。

[镜头语言]
那就是了 → 这锁能不能给我 → 本来就是她的东西 → 她娘留下的 → 所以她不敢丢 → 毒从这上头来的 → 多谢。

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
  { type: 'image', role: 'reference_image', label: '白眉大夫·定妆·三维短剧', url: docUrl, index: 1 },
  { type: 'image', role: 'reference_image', label: '许非墨·三维短剧', url: xfmUrl, index: 2 },
]
if (sc) imgs.push({ type: 'image', role: 'reference_image', label: `${sc.location}·${sc.time || '白日'}`, url: sc.url, index: 3 })
imgs.push({ type: 'image', role: 'reference_image', label: '小银锁（红绳·莲花·边角烧黑）', url: LOCK_REF, index: sc ? 4 : 3 })

const audios = []
if (vDoc) audios.push({ type: 'audio', role: 'reference_audio', label: '白眉大夫的声音', url: vDoc.url, index: audios.length + 1 })
if (vXfm) audios.push({ type: 'audio', role: 'reference_audio', label: '许非墨的声音', url: vXfm.url, index: audios.length + 1 })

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
  episode_number: 73,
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
  lock: LOCK_REF,
  prompt_len: prompt.length,
}
fs.writeFileSync(OUT, JSON.stringify(result, null, 2))
console.log('SUBMITTED', JSON.stringify(result))
