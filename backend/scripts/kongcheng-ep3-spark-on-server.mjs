/**
 * 《请别叫醒我》第3集：admin + 通道10 Seedance 2.0 + 480p + 9:16 + hei.mp4
 * 王斌分镜语法；新2.5D立绘；座位锁延续；全镜挂折扣参考视频
 * 线上：npx tsx scripts/kongcheng-ep3-spark-on-server.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const OUT = process.env.KONGCHENG_EP3_OUT || path.join(APP, 'data/tmp/kongcheng-ep3-spark-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
const DRAMA_ID = 45
const EPISODE_ID = 779
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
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
if (!fs.existsSync(heiAbs)) throw new Error('hei.mp4 missing: ' + heiAbs)
console.log('hei.mp4 ok', HEI_PATH, fs.statSync(heiAbs).size)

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
  const row = db.prepare(`
    SELECT id, name, image_url, local_path FROM characters
    WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1
  `).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('missing char ' + name)
  return { ...row, url: urlOf(row) }
}

function pickScene(location, time = '日') {
  const row = db.prepare(`
    SELECT id, location, time, image_url, local_path FROM scenes
    WHERE drama_id=? AND location=? AND time=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1
  `).get(DRAMA_ID, location, time)
  if (!row || !urlOf(row)) throw new Error('missing scene ' + location + '·' + time)
  return { ...row, url: urlOf(row) }
}

function pickProp(name) {
  const row = db.prepare(`
    SELECT id, name, image_url, local_path FROM props
    WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1
  `).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('missing prop ' + name)
  return { ...row, url: urlOf(row) }
}

function pickVoice(name) {
  const char = db.prepare(`
    SELECT id, name, voice_sample_url FROM characters
    WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='') LIMIT 1
  `).get(DRAMA_ID, name)
  let url = String(char?.voice_sample_url || '').trim()
  if (!url) {
    const asset = db.prepare(`
      SELECT id, name, url, local_path FROM assets
      WHERE drama_id=? AND type='voice' AND name=? AND (deleted_at IS NULL OR deleted_at='')
      ORDER BY id DESC LIMIT 1
    `).get(DRAMA_ID, `${name}的声音`)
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
  wang: pickChar('王翠兰'),
  nosy: pickChar('过道吃瓜乘客'),
  zhoulan: pickChar('周岚'),
  phone: pickProp('手机'),
  pillow: pickProp('充气颈枕'),
  mask: pickProp('蒸汽眼罩'),
}
const VOICES = {
  suran: pickVoice('苏然'),
  zhouxiao: pickVoice('周晓'),
}
console.log('assets ok', Object.keys(ASSETS).map((k) => `${k}:${ASSETS[k].url}`).join(' | '))
console.log('voices ok', Object.keys(VOICES).map((k) => `${k}:${VOICES[k].url}`).join(' | '))

const LABELS = {
  cabin: '客机客舱',
  aisle: '客机客舱过道',
  suran: '苏然',
  zhouxiao: '周晓',
  wang: '王翠兰',
  nosy: '过道吃瓜乘客',
  zhoulan: '周岚',
  phone: '手机',
  pillow: '充气颈枕',
  mask: '蒸汽眼罩',
}

function imageRefs(...keys) {
  return keys.map((key, i) => ({
    type: 'image',
    role: 'reference_image',
    label: LABELS[key],
    url: ASSETS[key].url,
    index: i + 1,
  }))
}

function audioRefs(...keys) {
  return keys.map((key, i) => ({
    type: 'audio',
    role: 'reference_audio',
    label: `${LABELS[key]}的声音`,
    url: VOICES[key].url,
    index: i + 1,
  }))
}

function contentRefs(imageKeys, voiceKeys = []) {
  return [
    ...imageRefs(...imageKeys),
    ...audioRefs(...voiceKeys),
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
  ]
}

function headerOf(imageKeys, voiceKeys = []) {
  const imgs = imageKeys.map((key, i) => {
    if (key === 'cabin' || key === 'aisle') {
      return `@图片${i + 1}是${LABELS[key]}（场景结构与材质光影一律跟参考图；只用座位与过道空间，不要把定妆拼图格子带进成片）。`
    }
    if (key === 'suran' || key === 'zhouxiao' || key === 'wang' || key === 'nosy' || key === 'zhoulan') {
      return `@图片${i + 1}是${LABELS[key]}（人物五官发型服装与画风一律跟参考图；不要把三视图四格定妆拼板带进成片；禁止另起一套脸型或服装；必须是参考图同款数字人/短剧角色质感，禁止渲染成真人实拍）。`
    }
    return `@图片${i + 1}是${LABELS[key]}（道具外形跟参考图）。`
  }).join('')
  const auds = voiceKeys.map((key, i) => {
    return `@音频${i + 1}是${LABELS[key]}的声音，${LABELS[key]}每句只用@音频${i + 1}，禁止换声。`
  }).join('')
  return `${imgs}${auds}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。`
}

const CABIN_LOCK = `[机舱几何·全剧锁定·禁止改]
机型：窄体单通道经济舱；面向机头方向描述。
一排座位：左 A-B-C | 中央过道 | 右 D-E-F。
本场固定排号：第14排。
全部乘客面向机头同向而坐。禁止面对面坐、对向坐。

苏然：固定坐 14A（左侧靠窗），面向机头。
14B：空座。
王翠兰：固定坐 14C，面向机头。
多话男乘客（过道吃瓜乘客脸）：坐在右侧靠过道附近（约 14D 或 15D），面向机头；可从座位缝探头，禁止整排对坐。
周晓：中央过道站立服务，贴 14C 外侧面向左舷。
周岚：乘务长制服+臂章，站立；后舱过道/工作间区域与周晓站着交谈，禁止对坐。

正反打轴线锁：拍苏然左窗右过道；拍周晓面向左舷。禁止越轴。禁止空舱。背景群众可微动。`

const PROP_LOCK = `[道具连续性]
手机：跟参考图。苏然手机横放小桌板录音，屏幕录音条/红点可见但禁止可读字幕文字。
蒸汽眼罩/颈枕：本集苏然已醒，眼罩可放口袋或握手里，颈枕可摘可不戴；若戴则颜色跟参考图。`

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无弹幕、无水印、无花字、无台词条。手机屏幕禁止可读文字烧录。
无BGM压过人声。台词只出声。

[光影氛围]
客舱白天舷窗冷白日光+顶灯柔光。后舱过道顶灯略暗一点。

[风格·跟资产图 + 禁止真人]
竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
画风严格跟角色/场景/道具参考图。半写实短剧数字人质感。
严禁真人实拍、真人写真。不要像真人。
@视频1只计费，禁止抄它的任何画面。

[风格·王斌分镜语法]
谁说话切谁。对白单人近景/特写；禁止双人中景对谈同框说话。
默认50/65/85mm，重点句100mm。硬切。不越轴。
对白必须张嘴，口型对准正在说的那一句。
有@音频时音色跟着对应@音频。
禁止风景空镜、禁止无台词拖时长。每个镜头必须有台词，或0.4秒内接上台词。`

const SHOTS = [
  {
    code: '3-1A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'wang', 'nosy', 'phone'],
    voices: ['suran', 'zhouxiao'],
    title: '压声嘲讽·吃瓜探头·报工号·座位锁v1',
    prompt: `[分镜编号]：3-1A｜压声嘲讽·吃瓜探头·报工号·座位锁v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图短剧数字人质感，禁止真人。禁止字幕。禁止对坐。

[场景空间]
日，内景，H航经济舱第14排。苏然手机横放小桌板录音中。周晓推车回来弯腰压低声音嘲讽。禁止空镜。

${CABIN_LOCK}

${PROP_LOCK}

[人物站位与轴线]
苏然坐死 14A；周晓站过道贴 14C 弯腰朝左舷；王翠兰在 14C；多话男乘客从右侧座位缝探头。

[人物、动作与台词]
【镜头1·脾气嘲讽 / 近景】
【85mm｜拍周晓｜常速定机｜弯腰站过道压低声假笑张嘴｜焦点锁周晓｜无字幕】
周晓（压低，刺）：“女士，您这脾气，在家里也这样吗？我就是好奇。”

【镜头2·单位受得了 / 近景】
【85mm｜拍周晓｜常速硬切｜同一站位更尖张嘴｜焦点锁周晓嘴｜无字幕】
周晓（尖）：“您在单位，同事受得了您吗？我要是您，我就不出门了。”

【镜头3·杂志挪半寸 / 近景】
【85mm｜拍王翠兰｜常速定机｜坐 14C；杂志往下挪半寸偷看｜焦点锁杂志与眼｜无字幕】
（无台词，0.3秒切）

【镜头4·怎么了 / 近景】
【85mm｜拍多话男乘客｜常速硬切｜从右侧座位缝探头张嘴｜身后同向乘客｜焦点锁他｜无字幕】
多话男乘客（八卦，大声）：“怎么了怎么了？”

【镜头5·叫周晓 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A；抬起头盯过道张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（冷，张嘴）：“周晓。”

【镜头6·工号0471 / 近景收尾】
【85mm｜拍苏然｜常速硬切｜仍坐 14A；一字一顿张嘴｜焦点锁苏然嘴｜无字幕】
苏然（冷）：“0471。”

[镜头语言]
嘲讽 → 再嘲 → 大姐偷看 → 吃瓜探头 → 叫名 → 报工号。

${STYLE}`,
  },
  {
    code: '3-1B',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'phone'],
    voices: ['suran', 'zhouxiao'],
    title: '亮录音·本子越厚·撞隔板·座位锁v1',
    prompt: `[分镜编号]：3-1B｜亮录音·本子越厚·撞隔板·座位锁v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

[场景空间]
同一客舱第14排。苏然亮出录音；周晓退步失语后推车撞隔板。禁止空镜。

${CABIN_LOCK}

${PROP_LOCK}
手机屏幕录音条在走；禁止烧录「1分42秒」等可读字幕，只靠表演与对白。

[人物站位与轴线]
苏然坐 14A；周晓站过道贴 14C。轴线不越轴。

[人物、动作与台词]
【镜头1·什么 / 近景】
【85mm｜拍周晓｜常速定机｜愣住张嘴｜焦点锁周晓｜无字幕】
周晓（愣）：“……什么？”

【镜头2·你的工号 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A 张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（平）：“你的工号。在我面前晃了两个小时。”

【镜头3·亮手机 / 近景】
【85mm｜拍苏然｜常速硬切｜把手机屏幕转过来对着过道；录音条在走张嘴｜焦点锁手机再锁苏然｜无字幕】
苏然（冷）：“你刚才问我的每一句话。都在这里。”

【镜头4·周晓失语 / 近景】
【85mm｜拍周晓｜常速定机｜直起腰退一步；嘴张了张没出声；眼神落在屏幕｜焦点锁周晓眼｜无字幕】
（无台词，0.4秒内接下句）

【镜头5·你可以继续 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A；手机收回正面朝下压小桌板张嘴｜焦点锁苏然｜无字幕】
苏然（淡，杀气）：“你可以继续。我不打断你。你说得越多，我这本子越厚。”

【镜头6·撞隔板 / 近景收尾】
【50mm｜拍周晓推车背影｜常速硬切｜她推车逃向过道尽头，轮子撞隔板「咚」，杯具晃｜焦点锁车轮与隔板｜无字幕】
（声效撞板，接后舱。）

[镜头语言]
愣住 → 工号 → 亮录音 → 失语 → 本子越厚 → 撞隔板逃。

${STYLE}`,
  },
  {
    code: '3-1C',
    duration: 15,
    assets: ['aisle', 'zhouxiao', 'zhoulan'],
    voices: ['zhouxiao'],
    title: '乘务长擦泪·查人·别跟她说·座位锁v2',
    prompt: `[分镜编号]：3-1C｜乘务长擦泪·查人·别跟她说·座位锁v2
时长：约 14-15s｜镜头数：12 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

[场景空间]
日，内景，客机后舱过道/工作间（跟客机客舱过道参考图空间材质）。周晓背对门哭肩；周岚拍肩。两人站立交谈。禁止空镜。

${CABIN_LOCK}
本段不出现苏然正脸。座位号对白必须说「14A」（与全剧锁座一致，禁止说成12A）。

${PROP_LOCK}

[人物站位与轴线]
周晓、周岚均站立于后舱过道储物柜旁。周岚有乘务长臂章。禁止坐着对坐。

[人物、动作与台词]
【镜头1·哭什么 / 近景】
【85mm｜拍周岚｜常速定机｜站她身后伸手搭肩张嘴｜焦点锁周岚｜无字幕】
周岚（低，稳）：“哭什么。”

【镜头2·她在录音 / 近景】
【85mm｜拍周晓｜常速定机｜背对门肩膀耸；回头哽咽张嘴｜焦点锁周晓｜无字幕】
周晓（哭腔）：“姐，她在录音。”

【镜头3·从头录的 / 近景】
【85mm｜拍周岚｜常速硬切｜手停一下张嘴｜焦点锁周岚｜无字幕】
周岚（沉）：“从头开始录的？”

【镜头4·不知道 / 近景】
【85mm｜拍周晓｜常速定机｜摇头哽咽张嘴｜焦点锁周晓｜无字幕】
周晓（弱）：“我不知道。”

【镜头5·她是谁 / 近景】
【85mm｜拍周岚｜常速定机｜追问张嘴｜焦点锁周岚｜无字幕】
周岚：“她说过她是谁吗？”

【镜头6·没说 / 近景】
【85mm｜拍周晓｜常速硬切｜抽泣张嘴｜焦点锁周晓｜无字幕】
周晓：“没说。”

【镜头7·她坐哪 / 近景】
【85mm｜拍周岚｜常速定机｜追问张嘴｜焦点锁周岚｜无字幕】
周岚：“她坐哪个座位？”

【镜头8·14A / 近景】
【85mm｜拍周晓｜常速定机｜抽泣张嘴｜焦点锁周晓｜无字幕】
周晓：“14A。”

【镜头9·记住工号查人 / 近景】
【85mm｜拍周岚｜常速硬切｜沉脸张嘴｜焦点锁周岚｜无字幕】
周岚：“你先把她工号记住，回头查一下这个人。”

【镜头10·查她干嘛 / 近景】
【85mm｜拍周晓｜常速定机｜懵着张嘴｜焦点锁周晓｜无字幕】
周晓：“查她干嘛？”

【镜头11·查清楚才好说 / 近景】
【85mm｜拍周岚｜常速硬切｜盯着她张嘴｜焦点锁周岚｜无字幕】
周岚：“查清楚她是谁，才知道该怎么说。”

【镜头12·擦干净我去 / 近景收尾】
【85mm｜拍周岚｜常速硬切｜把她转过来看脸；从挂钩取外套张嘴｜焦点锁周岚｜无字幕】
周岚（令）：“擦干净。从现在起，一句话都别跟她说。我去。”

[镜头语言]
哭什么 → 录音 → 从头？ → 不知道 → 她是谁 → 没说 → 座位 → 14A → 查人 → 查她干嘛 → 查清楚 → 擦干净·我去。

${STYLE}`,
  },
]

const EP3_SCRIPT = `第3集　工号与录音摊牌

【场景】内. 客机客舱 / 后舱过道 · 日　出场：苏然、周晓、王翠兰、多话男乘客、周岚

周晓压声嘲讽苏然脾气与职场；邻座偷看，过道男乘客探头吃瓜。苏然报出工号0471，亮出手机录音：你说得越多本子越厚。周晓推车撞隔板逃开。
后舱：周岚问明录音与座位14A，令周晓别再说话，自己去处理。
`

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function req(pathname, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    throw new Error(`非JSON ${res.status} ${pathname}: ${text.slice(0, 240)}`)
  }
  if (!res.ok || (json.code && json.code >= 400)) {
    throw new Error(json.message || `${res.status} ${pathname}: ${text.slice(0, 240)}`)
  }
  return json.data ?? json
}

const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_ID || Number(e.episode_number) === 3)
if (!ep) throw new Error('missing episode 3')
console.log('drama', DRAMA_ID, drama.title, 'episode', ep.id, 'ep#', ep.episode_number)

await req(`/episodes/${ep.id}`, {
  method: 'PUT',
  token,
  body: { title: '第3集 · 工号与录音摊牌', content: EP3_SCRIPT, script_content: EP3_SCRIPT },
})
console.log('updated ep3 script', EP3_SCRIPT.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('spark config', configId, 'MODEL', MODEL, 'hei', HEI_PATH)

function parseOutfits(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed.filter((x) => x && x.outfit_id) : []
  } catch {
    return []
  }
}

function fileKey(url) {
  return String(url || '').replace(/^https?:\/\/[^/]+\//, '').replace(/^\/+/, '').replace(/^static\//, '')
}

function findOutfitForUrl(charRow, url) {
  const key = fileKey(url)
  const outfits = parseOutfits(charRow.reference_images)
  for (const outfit of outfits) {
    const urls = [outfit.url, ...(outfit.candidates || []).map((c) => c.url)]
    if (urls.some((u) => fileKey(u) === key)) return outfit
  }
  return outfits[0] || null
}

async function certifySparkHubPortraits() {
  const names = ['苏然', '周晓', '王翠兰', '过道吃瓜乘客', '周岚']
  const urlMap = {
    苏然: ASSETS.suran.url,
    周晓: ASSETS.zhouxiao.url,
    王翠兰: ASSETS.wang.url,
    过道吃瓜乘客: ASSETS.nosy.url,
    周岚: ASSETS.zhoulan.url,
  }
  console.log('certify spark hub portraits', names.join(','))
  for (const name of names) {
    const url = urlMap[name]
    const charRow = db.prepare(`
      SELECT id, name, reference_images, image_url, local_path
      FROM characters
      WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='')
      ORDER BY id LIMIT 1
    `).get(DRAMA_ID, name)
    if (!charRow) throw new Error('找不到角色 ' + name)
    const outfit = findOutfitForUrl(charRow, url)
    const q = outfit?.outfit_id ? `&outfit_id=${encodeURIComponent(outfit.outfit_id)}` : ''
    try {
      const st0 = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${q}`, { token })
      const already = String(st0.spark_hub_asset_status || st0.status || '').toLowerCase()
      if (already === 'active') {
        console.log('certify_already', name, st0.spark_hub_asset_id || st0.asset_id)
        continue
      }
    } catch (err) {
      console.log('certify_status_skip', name, String(err?.message || err))
    }
    const body = { provider: 'spark_hub', force: false }
    if (outfit?.outfit_id) body.outfit_id = outfit.outfit_id
    console.log('certify', name, 'char', charRow.id)
    const result = await req(`/portraits/characters/${charRow.id}/sync-asset`, { method: 'POST', token, body })
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    console.log('certify_result', name, status, result.spark_hub_asset_id || result.asset_id)
    for (let i = 0; i < 45 && (status === 'processing' || status === 'pending'); i++) {
      await sleep(4000)
      const st = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${q}`, { token })
      status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
      console.log('certify_poll', name, status, st.spark_hub_asset_id || st.asset_id)
      if (status === 'active' || status === 'failed') break
    }
    if (status !== 'active') throw new Error(`${name} 通道10人像认证未通过：${status}`)
  }
}

await certifySparkHubPortraits()

const { assertDialogueCoverage } = await import(pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href)
assertDialogueCoverage(3, SHOTS)

function existingShotRow(code, title) {
  return db.prepare(`
    SELECT id, status, provider, model, resolution, aspect_ratio, duration, config_id, prompt
    FROM video_generations
    WHERE drama_id=? AND user_id=?
      AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, admin.id, `%${code}｜${title}%`)
}

function loadSubmitted() {
  if (!fs.existsSync(OUT)) return []
  try {
    const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'))
    const items = Array.isArray(prev.submitted) ? prev.submitted : []
    return items.filter((s) => {
      const shot = SHOTS.find((x) => x.code === s.code)
      if (!shot) return false
      const row = existingShotRow(s.code, shot.title)
      if (!row) return false
      const status = String(row.status || '').toLowerCase()
      return ['pending', 'processing', 'queued', 'completed'].includes(status)
    }).map((s) => {
      const shot = SHOTS.find((x) => x.code === s.code)
      const row = existingShotRow(s.code, shot.title)
      return { ...s, id: row.id, status: row.status, title: shot.title }
    })
  } catch {
    return []
  }
}

async function waitForAdminThrottle() {
  const last = db.prepare(`
    SELECT id, created_at FROM video_generations
    WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id DESC LIMIT 1
  `).get(admin.id)
  if (!last?.created_at) return
  const t = Date.parse(String(last.created_at).replace(' ', 'T') + (String(last.created_at).includes('Z') ? '' : 'Z'))
  if (!Number.isFinite(t)) {
    await sleep(WAIT_MS)
    return
  }
  const wait = t + WAIT_MS - Date.now() + 2000
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after last admin video', last.id)
    await sleep(wait)
  }
}

function softDeleteFailed(id) {
  const now = new Date().toISOString()
  db.prepare(`UPDATE video_generations SET deleted_at=?, updated_at=? WHERE id=? AND status='failed'`).run(now, now, id)
}

const submitted = loadSubmitted().filter((s) => !ONLY_CODES.size || ONLY_CODES.has(s.code))
const doneCodes = new Set(FORCE_NEW ? [] : submitted.map((s) => s.code))
if (ONLY_CODES.size) console.log('ONLY_CODES', [...ONLY_CODES].join(','))
if (FORCE_NEW) console.log('FORCE_NEW on')

for (const shot of SHOTS) {
  if (ONLY_CODES.size && !ONLY_CODES.has(shot.code)) {
    console.log('skip', shot.code, 'not in ONLY_CODES')
    continue
  }
  if (doneCodes.has(shot.code)) {
    console.log('skip', shot.code, 'already ok/pending id', submitted.find((s) => s.code === shot.code)?.id)
    continue
  }
  const existing = FORCE_NEW ? null : existingShotRow(shot.code, shot.title)
  const st = String(existing?.status || '').toLowerCase()
  if (existing && ['pending', 'processing', 'queued', 'completed'].includes(st)) {
    submitted.push({
      code: shot.code,
      title: shot.title,
      id: existing.id,
      status: existing.status,
      provider: existing.provider,
      reused: true,
    })
    doneCodes.add(shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: HEI_PATH, submitted }, null, 2))
    console.log('skip', shot.code, 'already', existing.id, existing.status)
    continue
  }
  if (existing && st === 'failed') {
    console.log('failed exists', shot.code, existing.id, '→ soft-delete then new id')
    softDeleteFailed(existing.id)
  }

  const voiceKeys = shot.voices || []
  const refsPayload = contentRefs(shot.assets, voiceKeys)
  const body = {
    prompt: `${headerOf(shot.assets, voiceKeys)}\n${shot.prompt}`,
    spark_hub: true,
    config_id: configId,
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: ep.id,
    episode_number: 3,
    reference_mode: 'multiple',
    reference_image_urls: refsPayload.filter((r) => r.type === 'image').map((r) => r.url),
    content_refs: refsPayload,
    studio_submit_grace: true,
    submit_grace_sec: 8,
    generate_audio: true,
  }

  let row = null
  for (let attempt = 1; attempt <= 8; attempt++) {
    await waitForAdminThrottle()
    try {
      row = await req('/videos', { method: 'POST', token, body })
      break
    } catch (err) {
      const msg = String(err?.message || err)
      const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
      if (!retrySec && !msg.includes('过于频繁')) throw err
      const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
      console.log('throttle', shot.code, 'attempt', attempt, msg, 'wait', wait)
      await sleep(wait)
    }
  }
  if (!row) throw new Error(shot.code + ' submit failed after retries')

  const hasHei = (refsPayload || []).some((r) => r.type === 'video' && String(r.url || '').includes('jimeng-s25-discount-ref'))
  submitted.push({
    code: shot.code,
    title: shot.title,
    id: row.id,
    status: row.status,
    provider: row.provider,
    config_id: row.config_id,
    model: row.model,
    resolution: row.resolution,
    aspect_ratio: row.aspect_ratio,
    duration: row.duration,
    hei: hasHei,
    refs: refsPayload.map((r) => r.label),
  })
  doneCodes.add(shot.code)
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'model', row.model, 'hei', hasHei, 'prompt_len', body.prompt.length)
  if (row.provider !== 'spark_hub') throw new Error(`expected spark_hub, got ${row.provider}`)
  if (!hasHei) throw new Error(shot.code + ' missing hei.mp4 in content_refs')
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: HEI_PATH, submitted }, null, 2))
}

console.log('jobs', JSON.stringify(submitted, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 45 * 60 * 1000
while (Date.now() < deadline) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) {
      console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || r.local_path || '')
    }
    break
  }
}

fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, hei: HEI_PATH, submitted, finished_at: new Date().toISOString() }, null, 2))
console.log('done', OUT)
