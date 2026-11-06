/**
 * 《请别叫醒我》第4集：admin + Seedance 2.0 + 480p + hei.mp4
 * 对白全覆盖（场7周岚各退一步 + 场8大姐改口/删照片）
 * 线上：npx tsx scripts/kongcheng-ep4-spark-on-server.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const OUT = process.env.KONGCHENG_EP4_OUT || path.join(APP, 'data/tmp/kongcheng-ep4-spark-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
const DRAMA_ID = 45
const EPISODE_ID = 780
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
/** 1/true 时本轮所有镜头不挂 hei.mp4 */
const NO_HEI = ['1', 'true', 'yes'].includes(String(process.env.KONGCHENG_NO_HEI || '').toLowerCase())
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
  zhoulan: pickChar('周岚'),
  zhouxiao: pickChar('周晓'),
  wang: pickChar('王翠兰'),
  lin: pickChar('林姐'),
  note: pickProp('黄色便利贴'),
  phone: pickProp('手机'),
}
const VOICES = { suran: pickVoice('苏然') }
console.log('assets ok', Object.keys(ASSETS).map((k) => `${k}:${ASSETS[k].url}`).join(' | '))

const LABELS = {
  cabin: '客机客舱', aisle: '客机客舱过道',
  suran: '苏然', zhoulan: '周岚', zhouxiao: '周晓', wang: '王翠兰', lin: '林姐',
  note: '黄色便利贴', phone: '手机',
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
    if (['suran', 'zhoulan', 'zhouxiao', 'wang', 'lin'].includes(key)) {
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
苏然坐死 14A 面向机头。王翠兰坐 14C。林姐坐右侧过道附近（约15D/14D一带）可抱婴儿，面向机头。
周岚：乘务长，站立中央过道贴 14C/14A 外侧服务，面向左舷；禁止与苏然对坐。
周晓：可出现在后舱过道站立递手机，禁止对坐。
全体面向机头。禁止空舱。不越轴：拍苏然左窗右过道。`

const STYLE = `[视觉特效/UI]无字幕无花字无水印无台词条。手机屏禁止可读文字。台词只出声。
[风格]竖屏9:16、短剧数字人质感、台词驱动正反打硬切。禁止真人实拍。@视频1只计费禁止抄画面。
谁说话切谁；对白单人近景；硬切；口型对准台词。有@音频则跟音色。禁止空镜拖时长。`

const SHOTS = [
  {
    code: '4-1A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhoulan', 'note'],
    voices: ['suran'],
    title: '乘务长道歉·年纪小不懂事·座位锁v1',
    prompt: `[分镜编号]：4-1A｜乘务长道歉·年纪小不懂事·座位锁v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。原剧本第4集场7开场，对白不得删减。

[场景空间]
日，内景，H航经济舱第14排。周岚蹲到苏然座位边抽便签看一眼再塞回。禁止空镜。

${CABIN_LOCK}

[人物站位]
苏然坐 14A；周岚站/蹲过道贴 14A-14C，乘务长制服臂章清晰。

[人物、动作与台词]
【镜头1·抽便签 / 近景】
【85mm｜拍手与口袋｜常速硬切｜周岚蹲下抽出黄便签看一眼再塞回｜焦点锁便签｜无字幕】
（动作，0.3秒切）

【镜头2·苏女士 / 近景】
【85mm｜拍周岚｜常速定机｜职业假笑张嘴｜焦点锁周岚｜无字幕】
周岚（稳，甜）：“苏女士。我是本次航班的乘务长，周岚。”

【镜头3·嗯 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A，冷淡张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（淡）：“嗯。”

【镜头4·道歉 / 近景】
【85mm｜拍周岚｜常速硬切｜站过道鞠躬感张嘴｜焦点锁周岚｜无字幕】
周岚（软）：“今天的事，我替我们乘务员向您道个歉。”

【镜头5·年纪小 / 近景】
【85mm｜拍周岚｜常速定机｜继续张嘴｜焦点锁周岚｜无字幕】
周岚：“她年纪小，不懂事。”

【镜头6·公道话 / 近景】
【85mm｜拍周岚｜常速硬切｜笑意仍在，话锋一转张嘴｜焦点锁周岚｜无字幕】
周岚（转硬）：“不过我也得说一句公道话。”

【镜头7·流程发餐 / 近景收尾】
【85mm｜拍周岚｜常速定机｜理直气壮张嘴｜焦点锁周岚｜无字幕】
周岚：“机上服务有流程，我们总不能因为一个客人睡觉，就不发餐了。您说是不是？”

[镜头语言]
抽便签 → 自报家门 → 嗯 → 道歉 → 年纪小 → 公道话 → 发餐流程。

${STYLE}`,
  },
  {
    code: '4-1B',
    duration: 15,
    assets: ['cabin', 'suran', 'zhoulan'],
    voices: ['suran'],
    title: '不要叫醒我·确认两次·座位锁v1',
    prompt: `[分镜编号]：4-1B｜不要叫醒我·确认两次·座位锁v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。接 4-1A，原对白全保留。

[场景空间]
同一客舱第14排。正反打。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·没说不让发餐 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A 张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（冷，清楚）：“我没说不让你们发餐。我说的是，不要叫醒我。”

【镜头2·得确认 / 近景】
【85mm｜拍周岚｜常速定机｜站过道辩解张嘴｜焦点锁周岚｜无字幕】
周岚（笑着硬）：“可我们得确认您不吃啊。”

【镜头3·你没确认 / 近景】
【85mm｜拍苏然｜常速硬切｜盯她张嘴｜焦点锁苏然｜无字幕】
苏然（钉）：“你没确认。”

【镜头4·确认了两次 / 近景】
【85mm｜拍苏然｜常速定机｜一字一顿张嘴｜焦点锁苏然嘴｜无字幕】
苏然：“你确认了两次。”

【镜头5·这样吧 / 近景】
【85mm｜拍周岚｜常速硬切｜笑还在，摆和事佬张嘴｜焦点锁周岚｜无字幕】
周岚（圆滑）：“这样吧。我们各退一步。”

【镜头6·不再提 / 近景收尾】
【85mm｜拍周岚｜常速定机｜压场张嘴｜焦点锁周岚｜无字幕】
周岚：“这件事，我们互相都不再提了。”

[镜头语言]
不要叫醒我 → 得确认 → 你没确认 → 确认两次 → 各退一步 → 不再提。

${STYLE}`,
  },
  {
    code: '4-1C',
    duration: 15,
    assets: ['cabin', 'suran', 'zhoulan', 'phone'],
    voices: ['suran'],
    title: '这件事是哪件·拍脸·慢慢坐·座位锁v1',
    prompt: `[分镜编号]：4-1C｜这件事是哪件·拍脸·慢慢坐·座位锁v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。原对白全保留。

[场景空间]
同一客舱第14排。苏然抬起头追问「这件事」。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·哪件事 / 近景】
【85mm｜拍苏然｜常速定机｜抬起头盯她张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（冷）：“你说的「这件事」，是哪件事？”

【镜头2·叫醒两次 / 近景】
【85mm｜拍苏然｜常速硬切｜继续张嘴｜焦点锁苏然｜无字幕】
苏然：“是叫醒我两次，是当众问我懂不懂中文，还是——”

【镜头3·拍我的脸 / 近景】
【85mm｜拍苏然｜常速定机｜杀气抬一点张嘴｜焦点锁苏然眼与嘴｜无字幕】
苏然：“她拿手机拍我的脸？”

【镜头4·您说拍脸 / 近景】
【85mm｜拍周岚｜常速硬切｜笑淡了一层，愣住张嘴｜焦点锁周岚｜无字幕】
周岚（僵）：“……您说拍脸？”

【镜头5·你去问她 / 近景】
【85mm｜拍苏然｜常速定机｜淡淡张嘴｜焦点锁苏然｜无字幕】
苏然：“你去问她。顺便告诉她，删不删由她。”

【镜头6·我这儿有 / 近景】
【85mm｜拍苏然｜常速硬切｜轻微抬下巴张嘴｜焦点锁苏然｜无字幕】
苏然：“我这儿有。”

【镜头7·慢慢坐 / 近景收尾】
【85mm｜拍周岚｜常速定机｜站起身低头看她两秒，冷下来张嘴｜焦点锁周岚｜无字幕】
周岚（收）：“您这一路，慢慢坐。”

[镜头语言]
哪件事 → 叫醒/懂中文 → 拍脸 → 您说拍脸 → 去问她删不删 → 我这儿有 → 慢慢坐。

${STYLE}`,
  },
  {
    code: '4-1D',
    duration: 15,
    // 参考图顺序：先王翠兰/林姐，降低与苏然串脸；本镜不挂音色，避免大姐台词被苏然声抢走
    assets: ['cabin', 'aisle', 'wang', 'lin', 'suran', 'zhouxiao', 'zhoulan', 'phone'],
    voices: [],
    noHei: true,
    title: '大姐改口·林姐抱娃·删照片·身份锁v2',
    prompt: `[分镜编号]：4-1D｜大姐改口·林姐抱娃·删照片·身份锁v2
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

【身份死锁·禁止串脸·本镜最高优先级】
- 王翠兰 = @图片里「王翠兰」那张中年邻座大姐脸：说「姑娘 / 说得在理 / 没看清楚 / 不像话」的人必须是她。禁止换成苏然脸说话。
- 苏然 = @图片里「苏然」年轻商务女性：只坐 14A 靠窗，只说「谢谢。您现在看清楚了，也不晚。」；双手空，禁止抱婴儿，禁止出现在抱娃镜头里。
- 林姐 = @图片里「林姐」年轻母亲：唯一允许抱婴儿的人；对眼、下巴示意两镜必须是林姐脸+怀里孩子。禁止把抱娃的人拍成苏然，禁止苏然脸出现在婴儿怀中。
- 周晓/周岚：后舱站立递手机与划删，脸跟各自参考图，禁止与苏然/林姐串脸。

[场景空间]
第14排 + 后部过道门口。周岚已离开苏然座位边。禁止空镜。

${CABIN_LOCK}
林姐坐右侧过道附近面向机头，全程怀里抱着睡着的婴儿；苏然在左侧 14A，两人隔过道，禁止互换座位、禁止互换怀里的孩子。

[人物、动作与台词]
【镜头1·姑娘 / 近景】
【85mm｜只拍王翠兰单人近景｜常速定机｜中年大姐合上杂志转头张嘴｜焦点锁王翠兰五官｜无字幕｜画内禁止出现苏然脸】
王翠兰（诚恳，张嘴）：“姑娘。你刚才那句「你确认了两次」，说得在理。”

【镜头2·没看清楚 / 近景】
【85mm｜只拍王翠兰单人近景｜常速硬切｜不好意思张嘴｜焦点锁王翠兰｜无字幕｜禁止苏然脸】
王翠兰（张嘴）：“我就是……一开始没看清楚。这服务，是有点不像话。”

【镜头3·谢谢 / 近景】
【85mm｜只拍苏然单人近景｜常速定机｜仍坐 14A 靠窗，空着手，点头张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕｜禁止怀中有婴儿】
苏然（淡，谢，张嘴）：“谢谢。您现在看清楚了，也不晚。”

【镜头4·大姐点头 / 近景】
【85mm｜只拍王翠兰｜常速硬切｜点头转回去｜焦点锁王翠兰｜无字幕】
（无台词，0.3秒切）

【镜头5·林姐抱娃对眼 / 近景】
【85mm｜只拍林姐单人近景｜常速定机｜林姐怀里明确抱着睡着的婴儿并轻拍；抬头与对面方向对一眼｜焦点锁林姐脸+怀中婴儿｜无字幕｜禁止换成苏然脸，禁止苏然入画】
（无台词，0.3秒切）

【镜头6·林姐下巴示意 / 近景】
【85mm｜只拍林姐｜常速硬切｜仍抱着婴儿，下巴往机舱后部点一下｜焦点锁林姐下巴｜无字幕｜仍是林姐抱娃，不是苏然】
（无台词，0.3秒切）

【镜头7·递手机 / 近景】
【50mm｜拍后舱门口｜常速硬切｜周晓站着把手机递给周岚；周岚接过低头看｜两人站立禁止对坐｜焦点锁手机｜无字幕】
（无台词，0.3秒切）

【镜头8·划掉 / 近景收尾】
【85mm｜拍周岚手与手机｜常速定机｜手指在屏幕上划一下、两下、三下——删掉｜焦点锁手指划屏｜无字幕】
（无台词：删照片收束本集。）

[镜头语言]
王翠兰说理 → 王翠兰认错 → 苏然道谢（不抱娃） → 点头 → 林姐抱娃对眼 → 林姐示意后舱 → 递手机 → 划掉。

${STYLE}`,
  },
]

const EP4_SCRIPT = `第4集　各退一步与删照片

【场景】内. 客机客舱 · 日　出场：苏然、周岚、王翠兰、林姐、周晓

周岚以乘务长身份道歉后甩「公道话」与「各退一步」。苏然追问「这件事」是叫醒、当众羞辱，还是偷拍脸，并声明录音在自己手里。邻座大姐改口认「确认了两次」在理。林姐无声示意后舱：周晓递手机，周岚划掉偷拍照片。
`

const { assertDialogueCoverage } = await import(pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href)
assertDialogueCoverage(4, SHOTS)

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
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_ID || Number(e.episode_number) === 4)
if (!ep) throw new Error('missing episode 4')
console.log('drama', DRAMA_ID, drama.title, 'episode', ep.id, 'ep#', ep.episode_number, 'MODEL', MODEL)

await req(`/episodes/${ep.id}`, {
  method: 'PUT', token,
  body: { title: '第4集 · 各退一步与删照片', content: EP4_SCRIPT, script_content: EP4_SCRIPT },
})
console.log('updated ep4 script', EP4_SCRIPT.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

async function certifySparkHubPortraits() {
  const names = ['苏然', '周岚', '周晓', '王翠兰', '林姐']
  const urlMap = {
    苏然: ASSETS.suran.url, 周岚: ASSETS.zhoulan.url, 周晓: ASSETS.zhouxiao.url,
    王翠兰: ASSETS.wang.url, 林姐: ASSETS.lin.url,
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
    drama_id: DRAMA_ID, episode_id: ep.id, episode_number: 4,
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
fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: HEI_PATH, submitted, finished_at: new Date().toISOString() }, null, 2))
console.log('done', OUT)
