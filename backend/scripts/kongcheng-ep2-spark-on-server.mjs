/**
 * 《请别叫醒我》第2集：admin + 通道10 Seedance 2.0 + 480p + 9:16
 * 王斌分镜语法；新2.5D立绘；座位锁延续第1集
 * 线上：npx tsx scripts/kongcheng-ep2-spark-on-server.mjs
 * 只跑：KONGCHENG_ONLY_CODES=2-1A
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const OUT = process.env.KONGCHENG_EP2_OUT || path.join(APP, 'data/tmp/kongcheng-ep2-spark-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
const DRAMA_ID = 45
const EPISODE_ID = 778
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
  suran: pickChar('苏然'),
  zhouxiao: pickChar('周晓'),
  wang: pickChar('王翠兰'),
  coworker: pickChar('乘务同事'),
  phone: pickProp('手机'),
  kettle: pickProp('航空咖啡壶'),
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
  suran: '苏然',
  zhouxiao: '周晓',
  wang: '王翠兰',
  coworker: '乘务同事',
  phone: '手机',
  kettle: '航空咖啡壶',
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
    if (key === 'cabin') {
      return `@图片${i + 1}是客机客舱（场景结构与材质光影一律跟参考图；只用座位与过道空间，不要把定妆拼图格子带进成片）。`
    }
    if (key === 'suran' || key === 'zhouxiao' || key === 'wang' || key === 'coworker') {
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
A/F=靠窗，C/D=靠过道，B/E=中间。禁止改成双过道，禁止改成2+2。
本场固定排号：第14排（主角排号镜头间不得变）。

【座位朝向·严禁穿帮】
全部座椅与全部乘客一律面向机头同向而坐。禁止面对面坐、对向坐、转过身对视坐。

苏然：固定坐 14A（左侧靠窗）。面向机头；左肩贴舷窗，右肩朝过道；不换座。
14B：空座。
王翠兰（邻座大姐）：固定坐 14C（左侧靠过道），面向机头；中年女性，气质跟参考图一致。
右侧 14D、14E、14F：全程坐满成年乘客，全部面向机头。
13排与15排左右两侧座位：全程坐满成年乘客，全部面向机头。
周晓：空乘站立于中央过道；服务14排时贴 14C 外侧面向左舷；推车时可沿过道前后移动，但禁止坐到对面座位。
乘务同事：后舱储物柜旁站立空乘，面向过道/周晓，禁止对坐。

正反打轴线锁：
- 拍苏然：画面左侧=舷窗，画面右侧=过道。
- 拍周晓服务14排：机位在过道内略偏机头，面向左舷。
- 拍王翠兰：坐 14C 面向机头，机位不越轴。
禁止把苏然改成右窗；禁止邻座空位忽有忽无；禁止越轴。

背景群众：不许静止冻结。允许轻微动作。禁止空舱。`

const PROP_LOCK = `[道具连续性·全集合镜强制]
蒸汽眼罩：哑光中灰色 + 黑松紧带，跟参考图。本集苏然醒后可推上额头或摘下握在手里，颜色不变。
充气颈枕：浅灰 U 型，戴过之后仍可留在脖子上；若镜头明确摘下才可消失。
手机：外形跟「手机」参考图；周晓用手机偷拍时屏幕朝苏然脸，禁止花字UI；苏然录音时屏幕红点可见但禁止可读字幕条。
航空咖啡壶：跟参考图，倒热水用。`

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无弹幕、无水印、无花字、无台词条、无标题卡。
手机屏幕只允许极简取景/红点，禁止可读文字烧录。
无BGM压过人声。台词只出声，不要烧录字幕。

[光影氛围]
客舱白天：舷窗散射冷白日光 + 顶灯柔光。光影材质跟场景参考图一致。

[风格·跟资产图 + 禁止真人]
竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
画风与人物外观严格跟角色/场景/道具参考图一致。
成片必须是参考图同款半写实短剧数字人质感。
严禁：真人实拍、真人写真、纪录片皮肤毛孔、直播感。
不要像真人，不要拍成真人电影。

[风格·王斌分镜语法]
谁说话切谁。人物对白全部单人近景或特写（完整头+双肩）；禁止双人中景对谈同框说话；正反打前景最多虚化对方肩膀。
默认50/65/85mm，重点句用100mm。禁止24/28/35mm空舱全景炫技。切镜=硬切。
机位与轴线全程不越轴。
对白镜头人物必须张嘴说话，口型对准正在说的那一句。
有@音频时说话音色必须跟着对应@音频，禁止换声。
禁止风景空镜、禁止无台词气氛镜头。
每个镜头必须有台词，或在0.4秒内立刻接上台词。`

const SHOTS = [
  {
    code: '2-1A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'phone', 'pillow', 'mask'],
    voices: ['suran', 'zhouxiao'],
    title: '偷拍对峙·收手机推车·座位锁v1',
    prompt: `[分镜编号]：2-1A｜偷拍对峙·收手机推车·座位锁v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图短剧数字人质感，禁止真人实拍。禁止字幕。禁止对坐。

[场景空间]
日，内景，H航经济舱第14排。接第1集：苏然刚被吵醒。禁止空镜。全体面向机头。

${CABIN_LOCK}

${PROP_LOCK}
本段：苏然浅灰颈枕仍在脖子上；中灰眼罩推到额头上或刚睁眼；周晓手机离她脸不到一尺。

[人物站位与轴线]
苏然坐死 14A 面向机头；周晓站中央过道贴 14C，举手机对准苏然；14C 王翠兰在位但本段可不给正脸。
轴线不越轴。左右锁：拍苏然左窗右过道。

[人物、动作与台词]
【镜头1·睁眼见镜头 / 近景】
【85mm｜拍苏然｜常速硬切｜仍坐 14A；睁开眼，前景虚化手机边缘离脸极近｜画面左侧舷窗｜焦点锁苏然眼｜无字幕】
苏然（冷，张嘴）：“你在拍我。”

【镜头2·周晓辩解 / 近景】
【85mm｜拍周晓｜常速定机｜站过道贴 14C 面向左舷；手机还举着；职业假笑张嘴｜焦点锁周晓｜无字幕】
周晓（镇定，职业）：“我在记录服务过程。”

【镜头3·公司要求 / 近景】
【85mm｜拍周晓｜常速硬切｜同一站位；语气更硬张嘴｜焦点锁周晓嘴｜无字幕】
周晓（硬）：“我们公司要求的。”

【镜头4·反问 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A；颈枕仍在；眼神醒了｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（盯着她，张嘴）：“公司要求你记录谁的服务？我的，还是你的？”

【镜头5·都有 / 近景】
【85mm｜拍周晓｜常速定机｜站过道；嘴角一扯张嘴｜焦点锁周晓｜无字幕】
周晓（轻飘）：“都有。”

【镜头6·收手机推车 / 近景收尾】
【50mm｜拍周晓｜常速硬切｜她把手机塞进围裙口袋，转身推餐车离开 14 排｜焦点锁她手与车把｜无字幕】
（无台词，0.4秒内动作接下一镜意图：她推车去找邻座大姐。）

[镜头语言]
睁眼对峙 → 记录服务 → 公司要求 → 反问谁 → 都有 → 收手机推车。

${STYLE}`,
  },
  {
    code: '2-1B',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'wang', 'kettle', 'pillow', 'mask'],
    voices: ['suran', 'zhouxiao'],
    title: '倒水甩锅·不像有些人·座位锁v1',
    prompt: `[分镜编号]：2-1B｜倒水甩锅·不像有些人·座位锁v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

[场景空间]
同一客舱第14排。周晓停在 14C 王翠兰旁倒热水。禁止空镜。全体面向机头。

${CABIN_LOCK}

${PROP_LOCK}
本段：苏然仍在 14A，颈枕仍在；眼罩推上额头。王翠兰坐死 14C。

[人物站位与轴线]
周晓站中央过道弯腰面向王翠兰（左舷侧）；王翠兰坐 14C 面向机头；苏然在 14A 听得到。
禁止周晓与王翠兰面对面坐。

[人物、动作与台词]
【镜头1·问热水 / 近景】
【85mm｜拍周晓｜常速定机｜弯腰站过道贴 14C，声音放软张嘴｜焦点锁周晓｜无字幕】
周晓（软）：“阿姨，喝点热水吗？”

【镜头2·大姐答应 / 近景】
【85mm｜拍王翠兰｜常速定机｜坐 14C 面向机头；温和张嘴｜焦点锁王翠兰｜无字幕】
王翠兰（随和）：“喝点吧。”

【镜头3·手抖洒水 / 近景】
【85mm｜拍手与杯｜常速硬切｜航空壶嘴对纸杯倒半杯，手一抖，水洒在大姐手背｜焦点锁杯与手｜无字幕】
周晓（慌，画外先出声）：“哎呀对不起对不起！”

【镜头4·不烫 / 近景】
【85mm｜拍王翠兰｜常速定机｜仍坐 14C；摆手张嘴｜焦点锁王翠兰｜无字幕】
王翠兰（笑）：“没事没事，不烫。”

【镜头5·不像有些人 / 近景】
【85mm｜拍周晓｜常速定机｜一边掏纸巾擦一边抬头；眼瞟向苏然方向张嘴｜焦点锁周晓眼与嘴｜无字幕】
周晓（笑里带刺）：“阿姨您脾气真好。不像有些人。”

【镜头6·苏然拆穿 / 近景】
【85mm｜拍苏然｜常速硬切｜仍坐 14A；把眼罩往上推；看向大姐方向张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（冷静，张嘴）：“大姐。她刚才那句话，不是说给我听的。是说给您听的。她想让您觉得，是我没教养。这样您就不会帮我说话。”

【镜头7·我就喝口水 / 近景收尾】
【85mm｜拍王翠兰｜常速定机｜放杯子，扭头立起杂志避开｜焦点锁王翠兰｜无字幕】
王翠兰（干，张嘴）：“……我就喝口水。”

[镜头语言]
问水 → 答应 → 洒水道歉 → 不烫 → 不像有些人 → 苏然拆穿 → 大姐回避。

${STYLE}`,
  },
  {
    code: '2-1C',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'coworker', 'phone', 'pillow', 'mask'],
    voices: ['suran', 'zhouxiao'],
    title: '后舱留证·留着干嘛·录音红点·座位锁v2',
    prompt: `[分镜编号]：2-1C｜后舱留证·留着干嘛·录音红点·座位锁v2
时长：约 14-15s｜镜头数：9 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

[场景空间]
先客舱后部储物柜旁（仍是同一客舱空间），再切回第14排苏然。禁止空镜。全体面向机头。

${CABIN_LOCK}

${PROP_LOCK}
本段后舱：周晓给乘务同事看手机相册里苏然闭眼歪脸的偷拍照片（画面里脸跟苏然参考图一致，禁止另起脸）。
本段收尾：苏然坐直，手机屏幕红点开始录音。

[人物站位与轴线]
周晓与乘务同事均站立于后舱过道/储物柜旁，面对面站立交谈（站立可以，禁止坐着对坐）。
苏然仍坐 14A。

[人物、动作与台词]
【镜头1·怎么了 / 近景】
【85mm｜拍乘务同事｜常速定机｜后舱站立；关切张嘴｜焦点锁乘务同事｜无字幕】
乘务同事（低）：“怎么了？”

【镜头2·没什么 / 近景】
【85mm｜拍周晓｜常速定机｜靠储物柜站；掏手机翻相册张嘴｜焦点锁周晓｜无字幕】
周晓（淡）：“没什么。”

【镜头3·你看这张 / 近景】
【85mm｜拍周晓｜常速硬切｜把手机屏幕朝向同事；屏幕上苏然闭眼歪脸｜焦点锁周晓与手机｜无字幕】
周晓（示意）：“你看这张。”

【镜头4·拍这个干嘛 / 近景】
【85mm｜拍乘务同事｜常速定机｜皱眉张嘴｜焦点锁乘务同事｜无字幕】
乘务同事（愣）：“……你拍这个干嘛？”

【镜头5·留着 / 近景】
【85mm｜拍周晓｜常速定机｜眼神阴张嘴｜焦点锁周晓｜无字幕】
周晓（压低）：“留着。”

【镜头6·留着干嘛 / 近景】
【85mm｜拍乘务同事｜常速硬切｜追问张嘴｜焦点锁乘务同事｜无字幕】
乘务同事（压低）：“留着干嘛？”

【镜头7·投诉反咬 / 近景】
【85mm｜拍周晓｜常速定机｜阴笑张嘴｜焦点锁周晓｜无字幕】
周晓（压低）：“她要是投诉，我就说她耽误发餐。”

【镜头8·你等着 / 近景】
【85mm｜拍周晓｜常速硬切｜锁手机塞回口袋，理头发，转身推车｜焦点锁周晓｜无字幕】
周晓（冷笑）：“你怕什么。这组里，谁还不是靠人进来的。你等着。”

【镜头9·录音红点 / 近景收尾】
【85mm｜拍苏然｜常速硬切｜切回 14A；她摘下眼罩坐直，点开手机，屏幕上红色圆点亮起｜画面左侧舷窗｜焦点锁手机红点再锁苏然眼｜无字幕】
（无台词，红点即冲突钩子：录音开始了。）

[镜头语言]
怎么了 → 没什么 → 看偷拍 → 质疑 → 留着 → 留着干嘛 → 反咬发餐 → 你等着 → 苏然开录音。

${STYLE}`,
  },
]

const EP2_SCRIPT = `第2集　偷拍与录音

【场景】内. 客机客舱 · 日　出场：苏然、周晓、王翠兰（邻座大姐）、乘务同事

苏然睁眼发现周晓近距离偷拍。周晓称「记录服务过程」「公司要求」。苏然反问记录的是谁。周晓推车去给邻座大姐倒热水，故意洒水后说「阿姨脾气真好，不像有些人」。苏然当场拆穿其甩锅意图；大姐选择回避。
周晓到后舱给乘务同事看偷拍照片，扬言若投诉就反咬耽误发餐。过道那头，苏然坐直，手机红点录音开始。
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
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_ID || Number(e.episode_number) === 2)
if (!ep) throw new Error('missing episode 2')
console.log('drama', DRAMA_ID, drama.title, 'episode', ep.id, 'ep#', ep.episode_number)

await req(`/episodes/${ep.id}`, {
  method: 'PUT',
  token,
  body: { title: '第2集 · 偷拍与录音', content: EP2_SCRIPT, script_content: EP2_SCRIPT },
})
console.log('updated ep2 script', EP2_SCRIPT.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('spark config', configId, 'models', (opts.models || []).map((m) => m.id || m).join(','), 'MODEL', MODEL)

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
  const names = ['苏然', '周晓', '王翠兰', '乘务同事']
  const urlMap = {
    苏然: ASSETS.suran.url,
    周晓: ASSETS.zhouxiao.url,
    王翠兰: ASSETS.wang.url,
    乘务同事: ASSETS.coworker.url,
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
    console.log('certify', name, 'char', charRow.id, 'outfit', outfit?.outfit_id || 'primary', 'img', url)
    const result = await req(`/portraits/characters/${charRow.id}/sync-asset`, { method: 'POST', token, body })
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    console.log('certify_result', name, status, result.spark_hub_asset_id || result.asset_id, 'skipped', result.skipped)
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
assertDialogueCoverage(2, SHOTS)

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
if (FORCE_NEW) console.log('FORCE_NEW on — 成功旧片不覆盖，本轮直接新开 ID')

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
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, submitted }, null, 2))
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
    episode_number: 2,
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
    refs: refsPayload.map((r) => r.label),
  })
  doneCodes.add(shot.code)
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'model', row.model, 'prompt_len', body.prompt.length)
  if (row.provider !== 'spark_hub') {
    throw new Error(`expected spark_hub, got ${row.provider}`)
  }
  if (String(row.model || '') !== MODEL) {
    console.log('WARN model mismatch expected', MODEL, 'got', row.model)
  }
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, submitted }, null, 2))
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

fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, submitted, finished_at: new Date().toISOString() }, null, 2))
console.log('done', OUT)
