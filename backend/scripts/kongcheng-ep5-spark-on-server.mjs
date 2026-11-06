/**
 * 《请别叫醒我》第5集：admin + Seedance 2.0 + 480p + 默认不挂 hei.mp4
 * 对白全覆盖（场9儿童餐/问卷划臂 + 场10创可贴/投诉证据）
 * 线上：npx tsx scripts/kongcheng-ep5-spark-on-server.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const OUT = process.env.KONGCHENG_EP5_OUT || path.join(APP, 'data/tmp/kongcheng-ep5-spark-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
const DRAMA_ID = 45
const EPISODE_ID = 781
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
/** 第5集默认不挂 hei；仅当显式 KONGCHENG_NO_HEI=0 才挂 */
const NO_HEI = !['0', 'false', 'no'].includes(String(process.env.KONGCHENG_NO_HEI ?? '1').toLowerCase())
const ONLY_CODES = new Set(
  String(process.env.KONGCHENG_ONLY_CODES || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)
const FORCE_NEW = ['1', 'true', 'yes'].includes(String(process.env.KONGCHENG_FORCE_NEW || '').toLowerCase())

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

const heiAbs = path.join(APP, 'data', HEI_PATH)
if (!NO_HEI) {
  if (!fs.existsSync(heiAbs)) throw new Error('hei.mp4 missing: ' + heiAbs)
  console.log('hei.mp4 ok', HEI_PATH, fs.statSync(heiAbs).size)
} else {
  console.log('NO_HEI on — 本轮不挂 hei.mp4')
}

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')
console.log('admin', JSON.stringify({ id: admin.id, username: admin.username, credits: admin.credits_balance }))

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/') || raw.startsWith('asset://')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickChar(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('missing char ' + name)
  return { ...row, url: urlOf(row) }
}
function pickScene(location, time = '日') {
  const row = db.prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND time=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, location, time)
  if (!row || !urlOf(row)) throw new Error('missing scene ' + location)
  return { ...row, url: urlOf(row) }
}
function pickProp(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('missing prop ' + name)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const char = db.prepare(`SELECT voice_sample_url FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
  let url = String(char?.voice_sample_url || '').trim()
  if (!url) {
    const asset = db.prepare(`SELECT local_path, url FROM assets WHERE drama_id=? AND type='voice' AND name=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1`).get(DRAMA_ID, `${name}的声音`)
    url = String(asset?.local_path || asset?.url || '').trim()
  }
  if (!url) throw new Error('missing voice ' + name)
  return { name, url: url.replace(/^\/+/, '').startsWith('static/') ? url.replace(/^\/+/, '') : `static/${url.replace(/^\/+/, '').replace(/^static\//, '')}` }
}

const ASSETS = {
  cabin: pickScene('客机客舱', '日'),
  aisle: pickScene('客机客舱过道', '日'),
  suran: pickChar('苏然'),
  zhouxiao: pickChar('周晓'),
  lin: pickChar('林姐'),
  form: pickProp('问卷与笔'),
}
const VOICES = {
  suran: pickVoice('苏然'),
  zhouxiao: pickVoice('周晓'),
}
console.log('assets ok', Object.keys(ASSETS).map((k) => `${k}:${ASSETS[k].url}`).join(' | '))

const LABELS = {
  cabin: '客机客舱', aisle: '客机客舱过道',
  suran: '苏然', zhouxiao: '周晓', lin: '林姐',
  form: '问卷与笔',
}

function imageRefs(...keys) {
  return keys.map((key, i) => ({ type: 'image', role: 'reference_image', label: LABELS[key], url: ASSETS[key].url, index: i + 1 }))
}
function audioRefs(...keys) {
  return keys.map((key, i) => ({ type: 'audio', role: 'reference_audio', label: `${LABELS[key]}的声音`, url: VOICES[key].url, index: i + 1 }))
}
function contentRefs(imageKeys, voiceKeys = [], { noHei = false } = {}) {
  const refs = [...imageRefs(...imageKeys), ...audioRefs(...voiceKeys)]
  if (!NO_HEI && !noHei) {
    refs.push({ type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH })
  }
  return refs
}
function headerOf(imageKeys, voiceKeys = [], { noHei = false } = {}) {
  const imgs = imageKeys.map((key, i) => {
    if (key === 'cabin' || key === 'aisle') {
      return `@图片${i + 1}是${LABELS[key]}（场景跟参考图；不要定妆拼图格子）。`
    }
    if (['suran', 'zhouxiao', 'lin'].includes(key)) {
      return `@图片${i + 1}是${LABELS[key]}（五官发型服装画风跟参考图；数字人质感，禁止真人实拍；禁止三视图拼板入画；禁止把${LABELS[key]}的脸换成别的角色）。`
    }
    return `@图片${i + 1}是${LABELS[key]}（道具跟参考图）。`
  }).join('')
  const auds = voiceKeys.map((key, i) => `@音频${i + 1}是${LABELS[key]}的声音，只有${LABELS[key]}说话时才用@音频${i + 1}；其他角色禁止用此音色。`).join('')
  const heiLine = (!NO_HEI && !noHei) ? '@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。' : ''
  return `${imgs}${auds}${heiLine}`
}

const CABIN_LOCK = `[机舱几何·全剧锁定]
窄体单通道；左 A-B-C | 过道 | 右 D-E-F；第14排。
苏然坐死 14A 面向机头。林姐坐右侧过道附近（约15D/14D一带）全程抱婴儿，面向机头。
周晓：过道推餐车站立服务，禁止与乘客对坐。
全体面向机头。禁止空舱。不越轴：拍苏然左窗右过道。`

const STYLE = `[视觉特效/UI]无字幕无花字无水印无台词条。问卷纸面禁止可读乱码文字。台词只出声。
[风格]竖屏9:16、短剧数字人质感、台词驱动正反打硬切。禁止真人实拍。
谁说话切谁；对白单人近景；硬切；口型对准台词。有@音频则跟音色。禁止空镜拖时长。`

const IDENTITY = `【身份死锁·禁止串脸·本集最高优先级】
- 林姐 = 年轻母亲：唯一允许抱婴儿的人；怀里始终有孩子。禁止把抱娃的人拍成苏然。
- 苏然 = 年轻商务女性：只坐 14A 靠窗；双手空或按伤口/贴创可贴，禁止抱婴儿，禁止出现在抱娃镜头里当持娃人。
- 周晓 = 年轻空乘制服：推餐车/递问卷，脸跟参考图，禁止与苏然/林姐串脸。`

const SHOTS = [
  {
    code: '5-1A',
    duration: 15,
    assets: ['cabin', 'aisle', 'zhouxiao', 'lin', 'suran'],
    voices: ['zhouxiao'],
    title: '儿童餐吵醒·林姐拒收·座位锁v1',
    prompt: `[分镜编号]：5-1A｜儿童餐吵醒·林姐拒收·座位锁v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。原剧本第5集场9开场，对白不得删减。

${IDENTITY}

[场景空间]
日，内景，H航经济舱。周晓推餐车停在林姐旁。林姐怀里孩子刚睡着。禁止空镜。

${CABIN_LOCK}

[人物站位]
林姐坐右侧过道旁抱婴儿；周晓站过道推餐车；苏然远景可在左侧 14A 但本镜对白不切她。

[人物、动作与台词]
【镜头1·儿童餐 / 近景】
【85mm｜只拍周晓｜常速定机｜假笑俯身张嘴｜焦点锁周晓｜无字幕】
周晓（甜）：“宝宝要不要吃点东西呀？”

【镜头2·免费 / 近景】
【85mm｜只拍周晓｜常速硬切｜继续张嘴｜焦点锁周晓｜无字幕】
周晓：“我们有儿童餐，免费的哦。”

【镜头3·娃哭 / 近景】
【50mm｜拍林姐怀中婴儿｜常速硬切｜孩子被吵醒哇地哭｜焦点锁婴儿｜无字幕｜持娃人必须是林姐脸】
（动作，0.4秒切）

【镜头4·刚睡着 / 近景】
【85mm｜只拍林姐｜常速定机｜怀里抱着哭娃轻拍，无奈张嘴｜焦点锁林姐｜无字幕｜禁止换成苏然脸】
林姐（低）：“她刚睡着……不用了，谢谢。”

【镜头5·真的不用 / 近景】
【85mm｜只拍周晓｜常速硬切｜笑着追问张嘴｜焦点锁周晓｜无字幕】
周晓：“真的不用吗？一会儿饿了就没有了。”

【镜头6·刚吃完奶 / 近景】
【85mm｜只拍林姐｜常速定机｜仍抱娃张嘴｜焦点锁林姐｜无字幕】
林姐：“她刚吃完奶。”

【镜头7·放这儿 / 近景】
【85mm｜拍周晓手与餐盒｜常速硬切｜要把儿童餐往小桌板放，张嘴｜焦点锁手｜无字幕】
周晓：“那我放这儿，您随时——”

【镜头8·我说了不用 / 近景收尾】
【85mm｜拍林姐→周晓硬切｜林姐抬眼硬：“我说了不用。”｜周晓直起身笑：“好嘞。”｜焦点锁说话者｜无字幕】
林姐（硬）：“我说了不用。”
周晓（笑）：“好嘞。”

[镜头语言]
儿童餐 → 免费 → 娃哭 → 刚睡着 → 真的不用 → 刚吃完奶 → 放这儿 → 我说了不用 / 好嘞。

${STYLE}`,
  },
  {
    code: '5-1B',
    duration: 15,
    assets: ['cabin', 'aisle', 'suran', 'zhouxiao', 'form'],
    voices: ['zhouxiao'],
    title: '问卷划臂·三句反馈·座位锁v1',
    prompt: `[分镜编号]：5-1B｜问卷划臂·三句反馈·座位锁v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。接 5-1A，原对白全保留。

${IDENTITY}

[场景空间]
同一客舱。周晓推车到苏然 14A 旁，弯腰放纸巾压问卷，边角划小臂。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·推到14A / 近景】
【50mm｜拍过道｜常速定机｜周晓推餐车停在苏然旁，一句话没说弯腰｜焦点锁餐车｜无字幕】
（动作，0.3秒切）

【镜头2·放纸巾问卷 / 近景】
【85mm｜拍手与小桌板｜常速硬切｜纸巾压着打印问卷放到苏然小桌板｜焦点锁问卷｜无字幕】
（动作，0.3秒切）

【镜头3·划臂出血 / 特写】
【100mm｜拍苏然小臂｜常速定机｜问卷锋利边角划过小臂，血珠渗出｜焦点锁划痕｜无字幕】
（动作，0.5秒切）

【镜头4·辛苦填一下 / 近景】
【85mm｜只拍周晓｜常速硬切｜很轻假笑张嘴｜焦点锁周晓｜无字幕】
周晓（很轻）：“不吃的话，辛苦您填一下。”

【镜头5·具体原因 / 近景】
【85mm｜只拍周晓｜常速定机｜继续张嘴｜焦点锁周晓｜无字幕】
周晓：“反馈下具体原因。”

【镜头6·不要选择题 / 近景】
【85mm｜只拍周晓｜常速硬切｜笑着钉一句张嘴｜焦点锁周晓｜无字幕】
周晓：“不要只填选择题。”

【镜头7·压鞋尖 / 近景收尾】
【50mm｜侧低机位｜常速硬切｜周晓推车快走，餐车轮压过苏然鞋尖｜焦点锁轮与鞋｜无字幕】
（动作收束，无台词。）

[镜头语言]
推到14A → 放问卷 → 划臂 → 填一下 → 具体原因 → 不要选择题 → 压鞋尖。

${STYLE}`,
  },
  {
    code: '5-1C',
    duration: 15,
    assets: ['cabin', 'aisle', 'suran', 'lin'],
    voices: ['suran'],
    title: '创可贴越过过道·昨天也划了·身份锁v1',
    prompt: `[分镜编号]：5-1C｜创可贴越过过道·昨天也划了·身份锁v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。原剧本场10，对白不得删减。

${IDENTITY}

[场景空间]
第14排两侧隔过道。苏然按伤口；林姐抱娃递创可贴。禁止空镜。

${CABIN_LOCK}
林姐坐右侧过道附近面向机头，全程怀里抱着抽噎的婴儿；苏然在左侧 14A，两人隔过道，禁止互换座位、禁止互换怀里的孩子。

[人物、动作与台词]
【镜头1·白痕渗红 / 特写】
【100mm｜拍苏然小臂｜常速定机｜一道白痕慢慢沁出一线红，纸巾按住｜焦点锁伤口｜无字幕】
（动作，0.4秒切）

【镜头2·林姐看见 / 近景】
【85mm｜只拍林姐｜常速硬切｜怀里抱娃，眼睛在红痕上停两秒｜焦点锁林姐眼｜无字幕｜必须是林姐抱娃】
（动作，0.3秒切）

【镜头3·翻创可贴 / 近景】
【85mm｜拍林姐｜常速定机｜低头从包里翻出创可贴，孩子换到左臂｜焦点锁创可贴｜无字幕｜仍是林姐】
（动作，0.4秒切）

【镜头4·越过过道递 / 近景】
【50mm｜拍过道｜常速硬切｜林姐右手越过过道把创可贴递过来；苏然空着手接｜焦点锁手｜无字幕｜苏然禁止抱娃】
（动作，0.4秒切）

【镜头5·谢谢 / 近景】
【85mm｜只拍苏然｜常速定机｜仍坐 14A 靠窗，空着手握创可贴，点头张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕｜禁止怀中有婴儿】
苏然（淡）：“谢谢。”

【镜头6·昨天也划 / 近景】
【85mm｜只拍林姐｜常速硬切｜仍抱着婴儿张嘴｜焦点锁林姐｜无字幕｜禁止换成苏然脸】
林姐：“她昨天也划了我一下。”

【镜头7·孩子手背 / 近景收尾】
【85mm｜只拍林姐｜常速定机｜轻抬怀里孩子手背示意张嘴｜焦点锁林姐与娃｜无字幕】
林姐：“我孩子的手背。”

[镜头语言]
渗红 → 林姐看见 → 翻创可贴 → 递过过道 → 谢谢 → 昨天也划 → 孩子手背。

${STYLE}`,
  },
  {
    code: '5-1D',
    duration: 15,
    assets: ['cabin', 'aisle', 'suran', 'lin'],
    voices: ['suran'],
    title: '投诉第四天·留回复·那就不急了·身份锁v1',
    prompt: `[分镜编号]：5-1D｜投诉第四天·留回复·那就不急了·身份锁v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。接 5-1C，原对白全保留。

${IDENTITY}

[场景空间]
同一客舱隔过道正反打。苏然贴创可贴后抬头看舱顶摄像头红点。禁止空镜。

${CABIN_LOCK}
林姐全程抱婴儿；苏然只坐 14A 不抱娃。

[人物、动作与台词]
【镜头1·你投诉了吗 / 近景】
【85mm｜只拍苏然｜常速定机｜抬起头盯对面方向张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕｜禁止抱娃】
苏然：“你投诉了吗？”

【镜头2·投诉了 / 近景】
【85mm｜只拍林姐｜常速硬切｜仍抱娃点头张嘴｜焦点锁林姐｜无字幕】
林姐：“投诉了。”

【镜头3·三天内答复 / 近景】
【85mm｜只拍林姐｜常速定机｜继续张嘴｜焦点锁林姐｜无字幕】
林姐：“客服说，三天内答复。”

【镜头4·今天第四天 / 近景】
【85mm｜只拍林姐｜常速硬切｜苦笑张嘴｜焦点锁林姐｜无字幕】
林姐：“今天第四天。”

【镜头5·你留证据了吗 / 近景】
【85mm｜只拍苏然｜常速定机｜冷静张嘴｜焦点锁苏然｜无字幕】
苏然：“你留证据了吗？”

【镜头6·留了照片 / 近景】
【85mm｜只拍林姐｜常速硬切｜抱娃张嘴｜焦点锁林姐｜无字幕】
林姐：“留了照片。”

【镜头7·不够·要留回复 / 近景】
【85mm｜只拍苏然｜常速定机｜撕开创可贴贴上伤口，同时张嘴｜焦点锁苏然手与嘴｜无字幕】
苏然（钉）：“不够。要留的东西，是他们的回复。”

【镜头8·那就不急了 / 近景收尾】
【85mm｜拍苏然抬头看舱顶｜常速硬切｜抬眼看摄像头红点亮着，淡淡张嘴｜焦点锁眼与红点｜无字幕】
苏然：“那就不急了。”

[镜头语言]
投诉了吗 → 投诉了 → 三天内答复 → 第四天 → 留证据 → 照片 → 不够要留回复 → 那就不急了。

${STYLE}`,
  },
]

const EP5_SCRIPT = `第5集　儿童餐吵醒与问卷划臂

【场景】内. 客机客舱 · 日　出场：苏然、周晓、林姐

周晓拿儿童餐吵醒林姐怀里刚睡的孩子，被拒后推到苏然旁：纸巾下压锋利问卷，划破小臂并逼填「具体原因」。林姐越过过道递创可贴，坦白昨天也被划、投诉第四天仍无答复；苏然点明要留的是客服回复，抬头看向舱顶摄像头——那就不急了。
`

const { assertDialogueCoverage } = await import(pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href)
assertDialogueCoverage(5, SHOTS)

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let json
  try { json = text ? JSON.parse(text) : {} } catch { throw new Error(`非JSON ${res.status}: ${text.slice(0, 200)}`) }
  if (!res.ok || (json.code && json.code >= 400)) throw new Error(json.message || `${res.status} ${pathname}`)
  return json.data ?? json
}

const token = await signUserToken({
  id: admin.id, username: admin.username, displayName: admin.display_name || admin.username, role: 'admin',
})

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_ID || Number(e.episode_number) === 5)
if (!ep) throw new Error('missing episode 5')
console.log('drama', DRAMA_ID, drama.title, 'episode', ep.id, 'ep#', ep.episode_number, 'MODEL', MODEL, 'NO_HEI', NO_HEI)

await req(`/episodes/${ep.id}`, {
  method: 'PUT', token,
  body: { title: '第5集 · 儿童餐吵醒与问卷划臂', content: EP5_SCRIPT, script_content: EP5_SCRIPT },
})
console.log('updated ep5 script', EP5_SCRIPT.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

async function certifySparkHubPortraits() {
  const names = ['苏然', '周晓', '林姐']
  const urlMap = {
    苏然: ASSETS.suran.url, 周晓: ASSETS.zhouxiao.url, 林姐: ASSETS.lin.url,
  }
  for (const name of names) {
    const charRow = db.prepare(`SELECT id FROM characters WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1`).get(DRAMA_ID, name)
    if (!charRow) throw new Error('找不到角色 ' + name)
    try {
      const st0 = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub`, { token })
      if (String(st0.spark_hub_asset_status || st0.status || '').toLowerCase() === 'active') {
        console.log('certify_already', name, st0.spark_hub_asset_id || st0.asset_id)
        continue
      }
    } catch (err) {
      console.log('certify_status_skip', name, String(err?.message || err))
    }
    // urlMap reserved for future force-sync; certify uses stored portrait
    void urlMap
    const result = await req(`/portraits/characters/${charRow.id}/sync-asset`, {
      method: 'POST', token, body: { provider: 'spark_hub', force: false },
    })
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    console.log('certify_result', name, status, result.spark_hub_asset_id || result.asset_id)
    for (let i = 0; i < 45 && (status === 'processing' || status === 'pending'); i++) {
      await sleep(4000)
      const st = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub`, { token })
      status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
      console.log('certify_poll', name, status)
      if (status === 'active' || status === 'failed') break
    }
    if (status !== 'active') throw new Error(`${name} 人像认证未通过：${status}`)
  }
}
await certifySparkHubPortraits()

function existingShotRow(code, title) {
  return db.prepare(`
    SELECT id, status, provider, model FROM video_generations
    WHERE drama_id=? AND user_id=? AND (deleted_at IS NULL OR deleted_at='') AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, admin.id, `%${code}｜${title}%`)
}

async function waitForAdminThrottle() {
  const last = db.prepare(`SELECT id, created_at FROM video_generations WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1`).get(admin.id)
  if (!last?.created_at) return
  const t = Date.parse(String(last.created_at).replace(' ', 'T') + (String(last.created_at).includes('Z') ? '' : 'Z'))
  if (!Number.isFinite(t)) { await sleep(WAIT_MS); return }
  const wait = t + WAIT_MS - Date.now() + 2000
  if (wait > 0) { console.log('wait', Math.ceil(wait / 1000), 's after', last.id); await sleep(wait) }
}

const submitted = []
if (ONLY_CODES.size) console.log('ONLY_CODES', [...ONLY_CODES].join(','))
if (FORCE_NEW) console.log('FORCE_NEW on')

for (const shot of SHOTS) {
  if (ONLY_CODES.size && !ONLY_CODES.has(shot.code)) { console.log('skip', shot.code); continue }
  if (!FORCE_NEW) {
    const existing = existingShotRow(shot.code, shot.title)
    const st = String(existing?.status || '').toLowerCase()
    if (existing && ['pending', 'processing', 'queued', 'completed'].includes(st)) {
      submitted.push({ code: shot.code, id: existing.id, status: existing.status, reused: true })
      console.log('skip', shot.code, 'already', existing.id)
      continue
    }
  }
  const voiceKeys = shot.voices || []
  const noHeiShot = !!(shot.noHei || NO_HEI)
  const refsPayload = contentRefs(shot.assets, voiceKeys, { noHei: noHeiShot })
  const body = {
    prompt: `${headerOf(shot.assets, voiceKeys, { noHei: noHeiShot })}\n${shot.prompt}`,
    spark_hub: true, config_id: configId, model: MODEL, resolution: RESOLUTION,
    duration: shot.duration, aspect_ratio: ASPECT,
    drama_id: DRAMA_ID, episode_id: ep.id, episode_number: 5,
    reference_mode: 'multiple',
    reference_image_urls: refsPayload.filter((r) => r.type === 'image').map((r) => r.url),
    content_refs: refsPayload, studio_submit_grace: true, submit_grace_sec: 8, generate_audio: true,
  }
  let row = null
  for (let attempt = 1; attempt <= 8; attempt++) {
    await waitForAdminThrottle()
    try { row = await req('/videos', { method: 'POST', token, body }); break }
    catch (err) {
      const msg = String(err?.message || err)
      const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
      if (!retrySec && !msg.includes('过于频繁')) throw err
      console.log('throttle', shot.code, attempt, msg)
      await sleep(Math.max((retrySec + 3) * 1000, WAIT_MS))
    }
  }
  if (!row) throw new Error(shot.code + ' submit failed')
  const hasHei = refsPayload.some((r) => r.type === 'video' && String(r.url).includes('jimeng-s25-discount-ref'))
  if (noHeiShot && hasHei) throw new Error(shot.code + ' should NOT carry hei.mp4')
  if (!noHeiShot && !hasHei) throw new Error(shot.code + ' missing hei.mp4')
  if (row.provider !== 'spark_hub') throw new Error('expected spark_hub')
  submitted.push({
    code: shot.code, title: shot.title, id: row.id, status: row.status,
    model: row.model, hei: hasHei, refs: refsPayload.map((r) => r.label),
  })
  console.log('submitted', shot.code, 'id', row.id, 'model', row.model, 'hei', hasHei, 'prompt_len', body.prompt.length)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: noHeiShot ? null : HEI_PATH, submitted }, null, 2))
}

console.log('jobs', JSON.stringify(submitted, null, 2))
const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 50 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    break
  }
}
fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: NO_HEI ? null : HEI_PATH, submitted, finished_at: new Date().toISOString() }, null, 2))
console.log('done', OUT)
