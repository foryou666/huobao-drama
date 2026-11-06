/**
 * 《请别叫醒我》第1集：admin + 通道10新 Seedance 2.0 + 480p + 9:16
 * 王斌分镜语法（正反打硬切、台词驱动、站位强调）
 * 画风：只跟资产参考图，不在提示词里写 3D/CG
 * 座位：窄体单过道 A-F + 排号钉死
 * 线上：npx tsx scripts/kongcheng-ep1-spark-on-server.mjs
 * 只跑一条：KONGCHENG_ONLY_CODES=1-1A
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.KONGCHENG_APP || '/opt/hongguoduanju'
const API = process.env.KONGCHENG_API || 'http://127.0.0.1:5679/api/v1'
const TITLE = '请别叫醒我'
const OUT = process.env.KONGCHENG_EP1_OUT || path.join(APP, 'data/tmp/kongcheng-ep1-spark-jobs.json')
const MODEL = 'doubao_seedance_2_5'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.KONGCHENG_SHOT_WAIT_MS || 62000)
const DRAMA_ID = 45
const EPISODE_ID = 777
const ONLY_CODES = new Set(
  String(process.env.KONGCHENG_ONLY_CODES || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)
/** 成功成片不覆盖；force 时忽略同标题 completed，直接新开 ID */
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
  note: pickProp('黄色便利贴'),
  pillow: pickProp('充气颈枕'),
  mask: pickProp('蒸汽眼罩'),
  earphone: pickProp('入耳式耳机'),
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
  note: '黄色便利贴',
  pillow: '充气颈枕',
  mask: '蒸汽眼罩',
  earphone: '入耳式耳机',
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
  return [...imageRefs(...imageKeys), ...audioRefs(...voiceKeys)]
}

function headerOf(imageKeys, voiceKeys = []) {
  const imgs = imageKeys.map((key, i) => {
    if (key === 'cabin') {
      return `@图片${i + 1}是客机客舱（场景结构与材质光影一律跟参考图；只用座位与过道空间，不要把定妆拼图格子带进成片）。`
    }
    if (key === 'suran' || key === 'zhouxiao') {
      return `@图片${i + 1}是${LABELS[key]}（人物五官发型服装与画风一律跟参考图；不要把三视图四格定妆拼板带进成片；禁止另起一套脸型或服装；必须是参考图同款数字人/短剧角色质感，禁止渲染成真人实拍）。`
    }
    return `@图片${i + 1}是${LABELS[key]}（道具外形跟参考图）。`
  }).join('')
  const auds = voiceKeys.map((key, i) => {
    return `@音频${i + 1}是${LABELS[key]}的声音，${LABELS[key]}每句只用@音频${i + 1}，禁止换声。`
  }).join('')
  return imgs + auds
}

/** 机舱几何·全剧锁定 —— 每条分镜强制复用 */
const CABIN_LOCK = `[机舱几何·全剧锁定·禁止改]
机型：窄体单通道经济舱；面向机头方向描述。
一排座位：左 A-B-C | 中央过道 | 右 D-E-F。
A/F=靠窗，C/D=靠过道，B/E=中间。禁止改成双过道，禁止改成2+2。
本场固定排号：第14排（主角排号镜头间不得变）。

【座位朝向·严禁穿帮】
全部座椅与全部乘客一律面向机头同向而坐（像正常客机），身体朝向飞行前方。
禁止任何面对面坐、对向坐、转过身对视坐、像火车对向座、像餐厅对坐。
禁止乘客坐在对面座位朝后看苏然；禁止过道两侧乘客面对面聊天对坐。
群众可轻微转头，但臀部与躯干仍朝机头，不得整个人掉头对坐。

苏然：固定坐 14A（左侧靠窗）。面向机头；左肩贴舷窗，右肩朝过道；不换座、不换边、不站起来。
14B：空座（本集无人），小桌板收起。
14C：坐有一名成年乘客（商务休闲装），面向机头，不得空成第二条过道。
右侧 14D、14E、14F：全程坐满成年乘客，全部面向机头。
13排与15排左右两侧座位：全程坐满成年乘客（男女混搭），全部面向机头。
周晓：始终站在中央过道、贴 14 排左侧（14C 座外侧），身体立于过道面向苏然（朝左舷）服务；她是站立空乘，不是坐着的对向乘客。禁止挪到右侧过道，禁止走到前舱/后舱。

正反打轴线锁（防越轴/翻边）：
- 轴线：苏然(14A)——中央过道——周晓，机位始终留在该轴线同一侧（过道侧偏机头一侧），禁止跳到轴线另一侧。
- 拍苏然：画面左侧=舷窗冷光，画面右侧=过道/周晓方向；机位在苏然右前方偏过道，不要绕到她左后窗侧换边。
- 拍周晓：机位在过道内略偏机头，她面向左舷；身后/侧后可见右侧 D-E-F 同向乘客后脑/肩膀，禁止拍成两人面对面坐着对谈。
禁止把苏然改成右窗 14F；禁止邻座空位忽有忽无；禁止过道左右对调；禁止越轴导致左右窗/过道对调。

背景群众：不许静止冻结。允许轻微动作——转头、看手机、调整安全带、翻杂志、低声耳语、喝水；不要盯镜头，不要站起来挡戏。
禁止空舱；禁止前后排突然变空。`

/** 道具连续性：眼罩颜色 + U型枕不得穿帮 */
const PROP_LOCK = `[道具连续性·全集合镜强制]
蒸汽眼罩：颜色与外形严格跟「蒸汽眼罩」参考图——哑光中灰色罩体 + 黑色松紧带，禁止粉/蓝/黑整罩乱变色，禁止每镜换色。
充气颈枕：浅灰 U 型旅行颈枕，外形严格跟「充气颈枕」参考图。
戴上之后：苏然脖子上必须始终看得见 U 型颈枕，禁止某一镜突然消失、禁止某一镜又换成别的枕头。
戴上眼罩之后到摘下之前：眼罩必须始终戴在眼上，颜色形状不变。
未戴阶段不要凭空出现；已戴阶段禁止漏戴。摘下后眼罩可捏在手里，颈枕仍留在脖子上直到镜头明确摘枕。`

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无弹幕、无水印、无花字、无台词条、无标题卡。屏幕上禁止出现任何可读文字（便签手写字除外且仅出现在便签道具上）。
无特效花字。无BGM压过人声。台词只出声，不要烧录字幕。

[光影氛围]
客舱白天：舷窗散射冷白日光 + 顶灯柔光。苏然侧脸偏冷；周晓职业假笑。光影材质跟场景参考图一致。

[风格·跟资产图 + 禁止真人]
竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
画风与人物外观严格跟角色/场景/道具参考图一致，禁止另写一套渲染风格，禁止换脸、禁止二次美颜。
成片必须是参考图同款半写实短剧数字人质感，可见轻微CG/数字角色材质。
严禁：真人实拍、真人写真、纪录片皮肤毛孔、直播感、摄影棚真人、网红精修假脸、过度写实皮肤。
不要像真人，不要拍成真人电影，不要做成真人演员出镜。

[风格·王斌分镜语法]
谁说话切谁。人物对白全部单人近景或特写（完整头+双肩）；禁止双人中景对谈同框说话；正反打前景最多虚化对方肩膀，对方脸禁止入画。
默认50/65/85mm，重点句用100mm。禁止24/28/35mm空舱全景炫技。切镜=硬切，禁止一镜到底慢游。
机位与轴线全程不越轴：左右窗/过道关系镜头间保持一致。
表情丰富但克制：困倦、假笑、压火、甜而响，不要脸部夸张到卡通浮夸，不要眼球乱飞。
对白镜头人物必须张嘴说话，口型对准正在说的那一句。
有@音频时说话音色必须跟着对应@音频，禁止换声、禁止串戏。
禁止风景空镜、禁止无台词气氛镜头、禁止为了凑时长拖慢节奏。
每个镜头必须有台词，或在0.4秒内立刻接上台词。`

const SHOTS = [
  {
    code: '1-1A',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'note', 'pillow', 'mask'],
    voices: ['suran', 'zhouxiao'],
    title: '便签·颈枕·第一次推醒·座位锁v4非真人',
    prompt: `[分镜编号]：1-1A｜便签·颈枕·第一次推醒·座位锁v4非真人
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图短剧数字人质感，禁止另起画风，不要像真人，禁止真人实拍。禁止字幕。禁止对坐。

[场景空间]
日，内景，H航经济舱第14排。第一帧就上手贴黄便签，禁止起飞空镜。全体乘客面向机头同向而坐。

${CABIN_LOCK}

${PROP_LOCK}

[人物站位与轴线]
苏然：坐死在 14A，面向机头，左肩贴窗，右肩朝过道；商务浅色衬衫，刚通宵，眼神困。
周晓：站死在中央过道贴 14C 外侧（站立服务，不是对坐），空乘制服盘发，职业温柔笑，身体微侧向苏然（朝左舷）。
轴线：苏然—过道—周晓，机位不越轴。左右锁：拍苏然左窗右过道；拍周晓面向左舷。

[人物、动作与台词]
【镜头1·拍便签 / 近景】
【85mm｜侧俯拍 14A 座椅后背口袋｜常速硬切｜黄便签被拍进口袋，红笔十个字清晰；画面左侧舷窗｜焦点锁便签｜无字幕】
苏然（低声，自语，张嘴）：“发餐时不用叫醒我，谢谢。”

【镜头2·充气颈枕戴眼罩 / 中近景】
【50mm｜正面偏侧拍苏然｜常速定机｜仍坐 14A 面向机头；套上浅灰U型颈枕、戴上中灰蒸汽眼罩（跟参考图同色）、扣安全带｜画面左侧舷窗右侧过道｜焦点锁苏然｜无字幕】
苏然（困倦，几乎自语，张嘴）：“三小时，刚好够补一觉。”

【镜头3·广播画外 / 近景】
【85mm｜拍苏然｜常速定机｜仍在 14A；脖子上浅灰U型枕清晰可见，眼上中灰蒸汽眼罩清晰可见；肩膀一松｜画面左侧舷窗｜焦点锁苏然｜无字幕】
机组广播（画外音）：“午餐将于起飞后四十分钟提供。”

【镜头4·手推手臂 / 近景】
【85mm｜拍苏然右小臂｜常速硬切｜周晓的手从过道伸入轻推；画内可见颈枕下沿｜焦点锁手与袖｜无字幕】
周晓（温柔，画外先出声）：“女士——”

【镜头5·周晓问餐 / 近景】
【85mm｜正面偏侧拍周晓｜常速定机｜她站中央过道贴 14C 面向左舷；前景可虚化苏然右肩与颈枕边缘；职业微笑张嘴｜身后右侧同向乘客后脑微动，禁止对坐｜焦点锁周晓｜无字幕】
周晓（温柔，职业）：“女士，请问您需要什么餐点？”

【镜头6·苏然指便签 / 近景收尾】
【85mm｜拍苏然｜常速定机｜仍坐 14A；眼罩未摘、颈枕仍在脖子上；手指往座椅口袋黄便签一指｜画面左侧舷窗右侧过道｜焦点锁手指再锁便签｜无字幕】
苏然（困倦，张嘴）：“不吃。谢谢。”

[镜头语言]
贴便签 → 颈枕眼罩 → 广播 → 推手臂 → 周晓问餐 → 指便签拒绝。

${STYLE}`,
  },
  {
    code: '1-1B',
    duration: 15,
    assets: ['cabin', 'suran', 'zhouxiao', 'note', 'pillow', 'mask', 'earphone'],
    voices: ['suran', 'zhouxiao'],
    title: '牛肉鸡肉·耳机拒绝·座位锁v3',
    prompt: `[分镜编号]：1-1B｜牛肉鸡肉·耳机拒绝·座位锁v3
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

[场景空间]
同一客舱第14排、同一座位图。周晓不走，音量抬高。禁止空镜。全体面向机头。

${CABIN_LOCK}

${PROP_LOCK}
本段苏然：中灰蒸汽眼罩一直戴着，浅灰U型颈枕一直套在脖子上，禁止漏掉。

[人物站位与轴线]
苏然仍坐死 14A 面向机头，眼罩+颈枕在身；周晓仍站中央过道贴 14C，身体前倾半寸面向苏然（站立服务）。
轴线不越轴。左右锁不变。

[人物、动作与台词]
【镜头1·周晓提高音量 / 近景】
【85mm｜拍周晓｜常速定机｜站中央过道贴 14C 面向左舷；假温柔嘴张更大｜身后右侧同向乘客｜焦点锁周晓｜无字幕】
周晓（提高音量，甜）：“我们有牛肉饭和鸡肉饭，请问您需要哪一种？”

【镜头2·苏然摸耳机 / 近景】
【85mm｜拍苏然｜常速定机｜仍坐 14A；颈枕+中灰眼罩必须同框可见；摸出耳机往耳塞｜画面左侧舷窗｜焦点锁手与耳｜无字幕】
苏然（闭着眼，烦，张嘴）：“不用了，我不吃，谢谢您。”

【镜头3·摘下一只 / 特写】
【100mm｜拍苏然侧脸｜常速定机｜仍在 14A；颈枕与眼罩仍在；摘下一只耳机｜焦点锁耳与嘴｜无字幕】
苏然（低，自嘲感，张嘴）：“牛马没必要为难牛马……可我真的很困。”

【镜头4·蹲下甜而响 / 近景】
【85mm｜微俯侧拍周晓｜常速硬切｜她仍在中央过道贴 14C 蹲下凑向苏然；右侧同向乘客有人转头；甜笑张嘴｜焦点锁周晓嘴｜无字幕】
周晓（甜而响）：“真的不吃吗女士？我们这条航线餐品评价很好的，网上很多社区笔记都写了好评。”

【镜头5·苏然压火 / 近景收尾】
【85mm｜拍苏然｜常速定机｜仍坐 14A；颈枕+眼罩仍在；嘴角一紧｜画面左侧舷窗｜焦点锁苏然嘴｜无字幕】
苏然（压着火，张嘴）：“谢谢，我真不吃，我就是想睡一会儿。等下也不用再问我一遍了，麻烦您。”

[镜头语言]
抬音量 → 戴耳机拒绝 → 摘一只自语 → 周晓蹲下甜而响 → 苏然压火。

${STYLE}`,
  },
  {
    code: '1-1C',
    duration: 14,
    assets: ['cabin', 'suran', 'zhouxiao', 'pillow', 'mask'],
    voices: ['suran', 'zhouxiao'],
    title: '附赠不收费·求求你·座位锁v3',
    prompt: `[分镜编号]：1-1C｜附赠不收费·求求你·座位锁v3
时长：约 13-14s｜镜头数：4 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。

[场景空间]
同一客舱第14排。周晓直起身；苏然被吵到摘眼罩。禁止空镜。全体面向机头。

${CABIN_LOCK}

${PROP_LOCK}
本段：浅灰U型颈枕始终留在苏然脖子上不消失。眼罩先戴着，坐直后扯下握在手里（中灰色不变）。

[人物站位与轴线]
周晓站直在中央过道贴 14C，双手捧胸前，面向左舷（站立，非对坐）；苏然仍坐 14A 面向机头，由仰变坐直。
轴线不越轴。左右锁不变。

[人物、动作与台词]
【镜头1·周晓站直更软 / 近景】
【85mm｜拍周晓｜常速定机｜直起身仍在中央过道贴 14C，双手捧胸前，笑得更软张嘴｜身后右侧同向乘客｜焦点锁周晓｜无字幕】
周晓（大声，软）：“没关系的顾客，这些餐食都是附赠在机票费用里的，不需要额外付费，您不用为费用担心。”

【镜头2·坐直合十求求你 / 中近景】
【50mm｜正面偏侧拍苏然｜常速硬切｜仍坐 14A；颈枕仍在脖子上；猛坐直扯下中灰眼罩握在手里，双手合十朝过道（右侧）拜两下｜画面左侧舷窗｜焦点锁苏然｜无字幕】
苏然（急，几乎吼，张嘴）：“走走走，我求求你。”

【镜头3·周晓笑僵 / 近景】
【85mm｜拍周晓｜常速定机｜仍在过道贴 14C 站立；职业笑卡住半拍；本镜不超过0.5秒｜焦点锁周晓｜无字幕】

【镜头4·苏然盯着她 / 特写收尾】
【100mm｜拍苏然｜常速慢推｜仍坐 14A；颈枕仍在脖子上；中灰眼罩攥在手里；眼神醒了冷，张嘴｜画面左侧舷窗｜焦点锁眼睛与嘴｜无字幕】
苏然（一字一顿，张嘴）：“我求求你，让我睡。”

[镜头语言]
费用不用担心 → 坐直合十求求你 → 周晓笑僵半拍 → 苏然盯死。

${STYLE}`,
  },
]


const EP1_SCRIPT = `第1集　便签与第一次推醒

【场景】内. 客机客舱 · 日　出场：苏然、周晓、机组广播

苏然上机贴黄便签「发餐时不用叫醒我，谢谢」，戴颈枕与蒸汽眼罩想补觉。
机组广播：午餐将于起飞后四十分钟提供。
周晓推醒问餐；苏然指便签：不吃。谢谢。
周晓提高音量推牛肉饭鸡肉饭；苏然戴耳机再拒绝。
周晓蹲到耳边甜而响劝吃；苏然压火：真不吃，别再问。
周晓站直：餐食附赠不用额外付费。
钩子：苏然猛坐直，摘眼罩，双手合十：“走走走，我求求你。”

分镜：1-1A / 1-1B / 1-1C（通道10 Seedance 2.0 480p 9:16）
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
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_ID || Number(e.episode_number) === 1)
if (!ep) throw new Error('missing episode 1')
console.log('drama', DRAMA_ID, drama.title, 'episode', ep.id)

await req(`/episodes/${ep.id}`, {
  method: 'PUT',
  token,
  body: { title: '第1集 · 便签与第一次推醒', content: EP1_SCRIPT, script_content: EP1_SCRIPT },
})
console.log('updated ep1 script', EP1_SCRIPT.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('spark config', configId, 'models', (opts.models || []).map((m) => m.id || m).join(','))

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

/** 通道10：半写实立绘仍可能被判真人肖像，提交前必须过方舟素材库 */
async function certifySparkHubPortraits() {
  const names = ['苏然', '周晓']
  console.log('certify spark hub portraits', names.join(','))
  for (const name of names) {
    const url = name === '苏然' ? ASSETS.suran.url : ASSETS.zhouxiao.url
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

/** 只复用「当前标题」的任务；旧「泼咖啡」等成功成片不覆盖，也不挡住新开 ID */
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

/** 失败任务：软删后新开 ID（成功任务绝不覆盖） */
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
    episode_number: 1,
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
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length)
  if (row.provider !== 'spark_hub') {
    throw new Error(`expected spark_hub, got ${row.provider}`)
  }
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, submitted }, null, 2))
}

console.log('jobs', JSON.stringify(submitted, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 30 * 60 * 1000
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
