/**
 * 第74集重出：挂上许家族叔·定妆·三维短剧，Seedance 2.0 / 480p。
 * 替换 9579–9586（族叔每镜变脸）。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const MODEL = 'jimeng-video-seedance-2.0'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = 62000
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const OUT = path.join(APP, 'data/tmp/cuojia-retry-ep74.json')
const SHUSHU = '许家族叔·定妆·三维短剧'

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
        if (u === raw || u.endsWith(base) || raw.endsWith(path.posix.basename(u))) return `asset://${aid}`
      }
    }
  }
  return raw
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光。眼睛正常人眼，深棕或黑色瞳孔，只有自然高光。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光。
禁止真人实拍，禁止二次元卡通，禁止Q版。竖屏9:16、正反打硬切。
禁止横屏，禁止风景空镜。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。

[强制身份·许家族叔]
许家族叔脸必须跟参考图同一人：五十岁略富态，三角眼，薄唇下撇，刻薄霸道，深绛色暗纹长袍冠帽。
禁止每镜换脸。禁止把他画成管家或许非墨或徐风清。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。一句一镜。

[强制音效·不准静]
每镜必须有环境音效。对白时音效让后，但不能消失。`

const ep = db.prepare('SELECT id FROM episodes WHERE drama_id=? AND episode_number=74 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第74集不存在')

const shushu = pickCostume(SHUSHU)
const gj = pickCostume('管家·定妆·三维短剧')
const xy = pickCostume('祝小萤·鹅黄徐家日常·三维短剧')
const hx = pickCostume('红雪·定妆·三维短剧')
const sc = pickScene('徐府门口', '白日') || pickScene('徐府门口', '夜')
const vGj = pickVoice('管家的声音')
const vXy = pickVoice('祝小萤的声音')
const vHx = pickVoice('红雪的声音')

const shushuUrl = sparkRewrite(shushu.url)
const gjUrl = sparkRewrite(gj.url)
const xyUrl = sparkRewrite(xy.url)
const hxUrl = sparkRewrite(hx.url)
if (!String(shushuUrl).startsWith('asset://')) throw new Error('许家族叔未认证: ' + shushuUrl)
console.log('refs', { shushu: shushuUrl, gj: gjUrl, xy: xyUrl, hx: hxUrl, sc: sc?.url })
console.log('credits', admin.credits_balance, 'model', MODEL)

const SHOTS = [
  {
    oldId: 9579, code: '74-1A', title: '徐大人在家吗·族叔锁脸', duration: 19,
    cast: ['shushu', 'gj', 'sc'],
    voices: ['gj'],
    first: '许家族叔',
    body: `【镜头1·徐大人在家吗 / 近景】
【85mm｜许家族叔，抬下巴｜常速硬切｜焦点锁许家族叔】
【音效】马车停门。
许家族叔（抬下巴）：“徐大人在家吗。”

【镜头2·这位老爷是 / 近景】
【85mm｜管家，行礼｜常速硬切｜焦点锁管家】
管家（行礼）：“这位老爷是。”

【镜头3·宿州许家 / 近景】
【85mm｜许家族叔，哼｜常速硬切｜焦点锁许家族叔】
许家族叔（哼）：“宿州许家，许非墨的族叔。”

【镜头4·请里面坐 / 近景】
【85mm｜管家，愣｜常速硬切｜焦点锁管家】
管家（愣）：“许……请里面坐。”

【镜头5·不坐。我来讨人 / 近景】
【85mm｜许家族叔，摆手｜常速硬切｜焦点锁许家族叔】
许家族叔（摆手）：“不坐。我来讨人。”

【镜头6·讨什么人 / 近景】
【85mm｜管家，为难｜常速硬切｜焦点锁管家】
管家（为难）：“讨什么人。”

【镜头7·未过门的媳妇 / 近景收尾】
【85mm｜许家族叔，沉脸｜常速硬切｜焦点锁许家族叔】
许家族叔（沉脸）：“我们许家未过门的媳妇。”`,
  },
  {
    oldId: 9580, code: '74-1B', title: '今日不交人·族叔锁脸', duration: 17,
    cast: ['shushu', 'gj', 'sc'],
    voices: ['gj'],
    first: '许家族叔',
    body: `【镜头1·今日不交人 / 近景】
【85mm｜许家族叔，提高声音｜常速硬切｜焦点锁许家族叔】
许家族叔（提高声音）：“今日不交人，我就去衙门。”

【镜头2·这话从哪说起 / 近景】
【85mm｜管家，急｜常速硬切｜焦点锁管家】
管家（急）：“老爷，这话从哪说起。”

【镜头3·告他夺妻 / 近景】
【85mm｜许家族叔，冷笑｜常速硬切｜焦点锁许家族叔】
许家族叔（冷笑）：“告他徐风清夺妻。”

【镜头4·朝廷命官就能抢人 / 近景收尾】
【85mm｜许家族叔，哼，甩袖｜常速硬切｜焦点锁许家族叔】
许家族叔（哼）：“朝廷命官就能抢人。”`,
  },
  {
    oldId: 9581, code: '74-2A', title: '谁告我夫君·族叔锁脸', duration: 16,
    cast: ['shushu', 'gj', 'xy', 'sc'],
    voices: ['gj', 'xy'],
    first: '祝小萤',
    body: `【镜头1·谁告我夫君 / 近景】
【85mm｜祝小萤，认真地跑出来｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“谁告我夫君。”

【镜头2·你就是 / 近景】
【85mm｜许家族叔，打量她｜常速硬切｜焦点锁许家族叔】
许家族叔（打量她）：“你就是。”

【镜头3·小萤是 / 近景】
【85mm｜祝小萤，点头｜常速硬切｜焦点锁祝小萤】
祝小萤（点头）：“小萤是。”

【镜头4·果然是个傻子 / 近景】
【85mm｜许家族叔，皱眉｜常速硬切｜焦点锁许家族叔】
许家族叔（皱眉）：“果然是个傻子。”

【镜头5·慎言 / 近景】
【85mm｜管家，低声｜常速硬切｜焦点锁管家】
管家（低声）：“老爷，慎言。”

【镜头6·跟我回宿州 / 近景】
【85mm｜许家族叔，不理｜常速硬切｜焦点锁许家族叔】
许家族叔（不理）：“跟我回宿州。”

【镜头7·小萤不去 / 近景收尾】
【85mm｜祝小萤，摇头｜常速硬切｜焦点锁祝小萤】
祝小萤（摇头）：“小萤不去。”`,
  },
  {
    oldId: 9582, code: '74-2B', title: '由不得你·族叔锁脸', duration: 17,
    cast: ['shushu', 'gj', 'xy', 'sc'],
    voices: ['xy'],
    first: '许家族叔',
    body: `【镜头1·由不得你 / 近景】
【85mm｜许家族叔，沉脸｜常速硬切｜焦点锁许家族叔】
许家族叔（沉脸）：“由不得你。”

【镜头2·您是小萤的什么人 / 近景】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“您是小萤的什么人。”

【镜头3·我是许家的长辈 / 近景】
【85mm｜许家族叔，愣｜常速硬切｜焦点锁许家族叔】
许家族叔（愣）：“我是许家的长辈。”

【镜头4·小萤没见过您 / 近景】
【85mm｜祝小萤，想｜常速硬切｜焦点锁祝小萤】
祝小萤（想）：“小萤没见过您。”

【镜头5·你没见过的人多了 / 近景】
【85mm｜许家族叔，急｜常速硬切｜焦点锁许家族叔】
许家族叔（急）：“你没见过的人多了。”

【镜头6·对呀 / 近景】
【85mm｜祝小萤，点头｜常速硬切｜焦点锁祝小萤】
祝小萤（点头）：“对呀。”

【镜头7·你这是不讲理 / 近景收尾】
【85mm｜许家族叔，噎住｜常速硬切｜焦点锁许家族叔】
许家族叔（噎住）：“你这是不讲理。”`,
  },
  {
    oldId: 9583, code: '74-2C', title: '小萤讲理的·族叔锁脸', duration: 8,
    cast: ['shushu', 'xy', 'sc'],
    voices: ['xy'],
    first: '祝小萤',
    body: `【镜头1·小萤讲理的 / 近景】
【85mm｜祝小萤，认真地，身后可见许家族叔｜常速硬切｜焦点锁祝小萤】
【音效】门口对峙。
祝小萤（认真地）：“小萤讲理的。”

【镜头2·族叔脸色 / 近景收尾】
【85mm｜许家族叔沉脸听着｜常速硬切｜焦点锁许家族叔】
【音效】环境音。
禁止这镜说出台词。只看族叔脸色。`,
  },
  {
    oldId: 9584, code: '74-3A', title: '你要告就告小萤·族叔锁脸', duration: 18,
    cast: ['shushu', 'xy', 'hx', 'sc'],
    voices: ['xy'],
    first: '祝小萤',
    body: `【镜头1·你要告，就告小萤 / 近景】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“你要告，就告小萤。”

【镜头2·什么 / 近景】
【85mm｜许家族叔，愣｜常速硬切｜焦点锁许家族叔】
许家族叔（愣）：“什么。”

【镜头3·是小萤自己上轿的 / 近景】
【85mm｜祝小萤，大声｜常速硬切｜焦点锁祝小萤】
祝小萤（大声）：“是小萤自己上轿的。”

【镜头4·你懂什么 / 近景】
【85mm｜许家族叔，皱眉｜常速硬切｜焦点锁许家族叔】
许家族叔（皱眉）：“你懂什么。”

【镜头5·小萤懂 / 近景】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“小萤懂。”

【镜头6·自己爬上去的 / 近景】
【85mm｜祝小萤，补一句｜常速硬切｜焦点锁祝小萤】
祝小萤（补一句）：“没人抬小萤，小萤自己爬上去的。”

【镜头7·诸位评评理 / 近景收尾】
【85mm｜许家族叔转向围观｜常速硬切｜焦点锁许家族叔】
许家族叔（转向围观的人）：“诸位评评理。”`,
  },
  {
    oldId: 9585, code: '74-3B', title: '不许告我夫君·族叔锁脸', duration: 17,
    cast: ['shushu', 'xy', 'hx', 'sc'],
    voices: ['xy', 'hx'],
    first: '许家族叔',
    body: `【镜头1·你这傻子胡说 / 近景】
【85mm｜许家族叔，急｜常速硬切｜焦点锁许家族叔】
许家族叔（急）：“你这傻子胡说。”

【镜头2·小萤不胡说 / 近景】
【85mm｜祝小萤，大声｜常速硬切｜焦点锁祝小萤】
祝小萤（大声）：“小萤不胡说。”

【镜头3·夫人您进去 / 近景】
【85mm｜红雪跑出来拉她｜常速硬切｜焦点锁红雪】
红雪（跑出来拉她）：“夫人，您进去。”

【镜头4·不许告我夫君 / 近景】
【85mm｜祝小萤，不动｜常速硬切｜焦点锁祝小萤】
祝小萤（不动）：“不许告我夫君。”

【镜头5·都散了 / 近景】
【85mm｜红雪挡在前面｜常速硬切｜焦点锁红雪】
红雪（挡在她前面）：“都散了，散了。”

【镜头6·别赶人 / 近景收尾】
【85mm｜祝小萤，认真地｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“红雪，别赶人。”`,
  },
  {
    oldId: 9586, code: '74-3C', title: '他们听听也好·族叔锁脸', duration: 8,
    cast: ['shushu', 'xy', 'hx', 'sc'],
    voices: ['xy'],
    first: '祝小萤',
    body: `【镜头1·他们听听也好 / 近景】
【85mm｜祝小萤补一句｜常速硬切｜焦点锁祝小萤】
祝小萤（补一句）：“他们听听也好。”

【镜头2·拦门框·族叔青白 / 中近景收尾】
【50mm｜祝小萤两手张开拦门框，许家族叔脸色青白｜常速硬切｜焦点先锁小萤再锁族叔】
【音效】门槛鞋跟。
禁止任何人再说台词。钩子定格：谁要告我夫君，先问小萤。`,
  },
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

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

const assetMap = { shushu: { label: SHUSHU, url: shushuUrl }, gj: { label: '管家·定妆·三维短剧', url: gjUrl }, xy: { label: '祝小萤·鹅黄徐家日常·三维短剧', url: xyUrl }, hx: { label: '红雪·定妆·三维短剧', url: hxUrl }, sc: sc ? { label: `${sc.location}·${sc.time || '白日'}`, url: sc.url } : null }
const voiceMap = { gj: vGj, xy: vXy, hx: vHx }

const results = []
for (const shot of SHOTS) {
  const imgs = []
  let idx = 1
  const headerParts = []
  for (const key of shot.cast) {
    const a = assetMap[key]
    if (!a) continue
    imgs.push({ type: 'image', role: 'reference_image', label: a.label, url: a.url, index: idx })
    if (key === 'shushu') headerParts.push(`@图片${idx}是许家族叔（五十岁略富态刻薄乡绅，深绛长袍；脸必须跟@图片${idx}同一人；不是管家不是许非墨不是徐风清）。`)
    else if (key === 'gj') headerParts.push(`@图片${idx}是管家（青灰长袍；脸必须跟@图片${idx}同一人）。`)
    else if (key === 'xy') headerParts.push(`@图片${idx}是祝小萤（鹅黄袄裙；脸必须跟@图片${idx}同一人）。`)
    else if (key === 'hx') headerParts.push(`@图片${idx}是红雪（豆沙红丫鬟装；脸必须跟@图片${idx}同一人）。`)
    else if (key === 'sc') headerParts.push(`@图片${idx}是徐府门口场景（只用空间陈设）。`)
    idx++
  }
  const audios = []
  const voiceBits = []
  let aIdx = 1
  for (const key of shot.voices) {
    const v = voiceMap[key]
    if (!v) continue
    audios.push({ type: 'audio', role: 'reference_audio', label: v.name, url: v.url, index: aIdx })
    if (key === 'gj') voiceBits.push(`@音频${aIdx}是管家的声音，管家每句只用@音频${aIdx}。`)
    if (key === 'xy') voiceBits.push(`@音频${aIdx}是祝小萤的声音，祝小萤每句只用@音频${aIdx}。`)
    if (key === 'hx') voiceBits.push(`@音频${aIdx}是红雪的声音，红雪每句只用@音频${aIdx}。`)
    aIdx++
  }
  // 许家族叔无音色资产：强制男声中年
  headerParts.push('许家族叔必须中年男声，刻薄霸道，禁止女声。')

  const prompt = `${headerParts.join('')}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${voiceBits.join('')}
[分镜编号]：${shot.code}｜${shot.title}
时长：约 ${shot.duration}s｜画幅：9:16 竖屏｜3D｜Seedance2.0

[场景空间]
白日，徐府门口。第一句必须${shot.first}先开口。许家族叔脸全程锁@图片中族叔参考，禁止换脸。禁止空镜。

[人物、动作与台词]
${shot.body}

${STYLE}`

  const body = {
    prompt,
    jimeng: true,
    provider: 'jimeng_web',
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: ep.id,
    episode_number: 74,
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
      console.log('throttle', shot.code, attempt, msg, 'wait', wait)
      await sleep(wait)
    }
  }
  if (!row) throw new Error('submit failed ' + shot.code)
  const item = { oldId: shot.oldId, code: shot.code, id: row.id, status: row.status, duration: row.duration }
  results.push(item)
  console.log('SUBMITTED', JSON.stringify(item))
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, model: MODEL, shushu: shushuUrl, results }, null, 2))
console.log('DONE', results.length, OUT)
