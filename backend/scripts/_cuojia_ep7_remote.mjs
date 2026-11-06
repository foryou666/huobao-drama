/**
 * 《错嫁有喜》补第6集失败镜 + 第7集 红烛。
 * 不挂角色/服装人脸参考图（官方 Seedance 会判真人肖像）。
 * 角色必须三维CG，禁止真人实拍。通道4 积分不够由后端切通道10新。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = Number(process.env.CUOJIA_DRAMA_ID || 44)
const MODEL = 'jimeng-video-seedance-2.5'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = Number(process.env.CUOJIA_SHOT_WAIT_MS || 62000)
const OUT = process.env.CUOJIA_EP7_OUT || path.join(APP, 'data/tmp/cuojia-ep7-jobs.json')
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'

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

const heiAbs = path.join(APP, 'data', HEI_PATH)
if (!fs.existsSync(heiAbs)) throw new Error('hei.mp4 missing: ' + heiAbs)
console.log('hei.mp4 ok', HEI_PATH, fs.statSync(heiAbs).size)

const drama = db.prepare('SELECT id, title FROM dramas WHERE id=? AND deleted_at IS NULL').get(DRAMA_ID)
if (!drama) throw new Error('drama 44 不存在')
const ep6 = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=6 AND deleted_at IS NULL').get(DRAMA_ID)
const ep7 = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=7 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep6) throw new Error('第6集不存在')
if (!ep7) throw new Error('第7集不存在')
console.log('drama', drama.id, drama.title, 'ep6', ep6.id, 'ep7', ep7.id)

const EP7_SCRIPT = `第7集 红烛
【场景 1】内. 洞房 · 夜　出场：祝小萤、喜娘
△ 门外"哐"的一声，像是什么东西被撞倒了。
△ 红烛烧了半截。小萤端坐在床沿，盖头还没揭。
△ 脚步声一声比一声急，又远了。
祝小萤（小声）："姐姐，夫君怎么还不来呀？"
喜娘（为难）："大人……外头有急事。"
祝小萤（点头）："那你去忙吧，我等着。"
喜娘（忍不住）："夫人，这盖头要新郎来揭的。"
祝小萤（摇头）："他不来，小萤就不揭。"
喜娘（小声）："要是……大人今晚回不来呢？"
祝小萤（认真地）："那小萤就等到他回来。"
祝小萤（补一句）："小萤等得住的。"
喜娘（叹气）："……夫人快睡吧。"
△ 喜娘张了张嘴，退出去，顺手带上了门。
△ 小萤把腰挺得更直，脚尖在裙下偷偷并齐。
【场景 2】内. 洞房 · 夜　出场：祝小萤、红雪
△ 红烛快烧尽了。小萤还坐着，盖头还盖着。
△ 门被推开。红雪端着水进来，愣在门口。
红雪（惊）："夫人？您……一晚上没揭盖头？"
祝小萤（摇头）："夫君没来，不能揭。"
红雪（声音低下去）："夫人，大人连夜出城了。"
红雪："坝口决口了。"
△ 小萤的手指，在膝上按了按。
祝小萤（小声）："哦。那他去忙吧。"
红雪（忍不住）："夫人，您……不生气？"
祝小萤（认真摇头）："许非墨要当官，要忙的。"
祝小萤："小萤不生气。"
红雪："夫人连他一声对不住都没听见。"
祝小萤（认真地）："听见了。"
红雪（愣）："听见什么了？"
祝小萤（一字一字背）："对不住了，夫人先睡，不必等我。"
△ 红雪张了张嘴，没说出话。
祝小萤（笑）："他还说，他会尽早回来。"
△ 红雪端着水盆，站在原地没动。
【场景 3】内. 洞房 · 次日清晨　出场：祝小萤、洒墨
△ 天光透进窗纸。桌上摆着两副碗筷，一动没动。
△ 门被敲响。洒墨探头进来。
洒墨："夫人，大人说，请您替他做件衣裳。"
祝小萤（眼睛一亮）："他说的？"
洒墨（挠头）："是……是记事的先生说的。"
祝小萤（用力点头）："小萤做！"
祝小萤（追问）："他喜欢什么颜色？"
洒墨（支吾）："这……小的不知道。"
祝小萤（再问）："那他多高呀？"
洒墨（后退一步）："夫人……小的没见过大人换衣裳。"
△ 洒墨退出去，在门外小声嘟囔了一句。
洒墨："大人都不知道府里多了个夫人……"
△ 门又被推开一条缝，洒墨探回头。
洒墨："夫人，您别总在门口等人。"
祝小萤（认真地）："小萤等得住。"
洒墨（着急）："大人今日真的不回来了。"
祝小萤（追问）："那明天呢？"
洒墨（说不出话）："……小的不知道。"
△ 小萤已经把针线摊了一桌。布铺开，尺子搁上去。
△ 她的手停住了。
祝小萤（小声）："夫君……他多高呀？"
钩子：她摊开布料，一笔一笔地量——可她连"夫君"有多高，都还没见过。
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP7_SCRIPT, EP7_SCRIPT, '第7集 红烛', now, ep7.id)
console.log('updated ep7 script', EP7_SCRIPT.length)

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickScene(location, time) {
  const row = db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL AND (? IS NULL OR time=?) LIMIT 1').get(DRAMA_ID, location, time || null, time || null)
    || db.prepare('SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, location)
  if (!row || !urlOf(row)) throw new Error('scene missing: ' + location)
  return { ...row, url: urlOf(row) }
}
function pickProp(name) {
  const row = db.prepare('SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('prop missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare('SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type=\'voice\' AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('voice missing: ' + name)
  return { ...row, url: urlOf(row) }
}

const ASSETS = {
  hall: pickScene('徐府正堂', '白日'),
  corridor: pickScene('徐府正堂廊下', null),
  roomNight: pickScene('徐家内室', '夜'),
  roomDay: pickScene('洞房', '白日'),
  veil: pickProp('红盖头'),
  candle: pickProp('龙凤雕花蜡烛合卺酒杯'),
  basket: pickProp('竹编针线笸箩'),
  robe: pickProp('男士青衣'),
  bowl: pickProp('茶碗'),
  xyVoice: pickVoice('祝小萤的声音'),
  bridesmaidVoice: pickVoice('喜娘的声音'),
}

const LABELS = {
  hall: '徐府正堂·白日喜堂（空场景，只用建筑陈设）',
  corridor: '徐府正堂廊下·白日（空场景，只用建筑陈设）',
  roomNight: '徐家洞房内室·夜（空场景，红帐红烛架子床，只用空间陈设）',
  roomDay: '洞房·白日清晨（空场景，窗光红帐，只用空间陈设）',
  veil: '红盖头（白底道具，只取物件本身）',
  candle: '龙凤红烛与合卺酒杯（白底道具）',
  basket: '竹编针线笸箩（白底道具）',
  robe: '待裁的男士青衣布料（白底道具）',
  bowl: '茶碗水盆（白底道具）',
  xyVoice: '祝小萤的声音',
  bridesmaidVoice: '喜娘的声音',
}

const SCENE_KEYS = new Set(['hall', 'corridor', 'roomNight', 'roomDay'])

for (const [k, v] of Object.entries(ASSETS)) {
  console.log('asset', k, v.name || v.location, v.url)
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
    label: LABELS[key],
    url: ASSETS[key].url,
    index: i + 1,
  }))
}
function contentRefs(imageKeys, voiceKeys) {
  return [
    ...imageRefs(...imageKeys),
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
    ...audioRefs(...voiceKeys),
  ]
}
function headerOf(imageKeys, voiceKeys) {
  const imgs = imageKeys.map((key, i) => {
    const extra = SCENE_KEYS.has(key)
      ? '（3D场景锁定，只用空间陈设与建筑，画面里不要出现设定图里的人物，不要把设定图画幅带进成片）'
      : '（道具参考，白底图只取物件本身，不要把白底带进成片）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
  const auds = voiceKeys.map((key, i) => `@音频${i + 1}是${LABELS[key]}。`).join('')
  return `${imgs}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${auds}`
}

const CG = `所有角色必须是三维CG渲染人物，一眼能看出是三维动画而不是真人：光滑CG皮肤、清晰三维轮廓光、PBR布料褶皱、虚幻引擎古装短剧质感。禁止真人实拍，禁止照片级皮肤毛孔，禁止超写实数字人，禁止纪录片摄影感，禁止用真人演员面孔。禁止二次元大眼。`

const LOOK_XY = `祝小萤：三维CG十八岁中国少女，瓜子稚气脸，深棕瞳不发光，细眉浅唇，黑发双丫髻珍珠花钗。大红金绣嫁衣交领袄裙，红盖头始终罩脸，透过薄纱能看见嘴和眼睛在动，禁止把盖头掀到脑后，禁止变回藕粉旧裙，禁止鹅黄。`
const LOOK_XF = `徐风清：三维CG二十八岁中国男子知府新郎，清俊沉稳，剑眉高鼻，深青织金圆领常服，青玉带，黑色官靴。不是许非墨，面容更温润成熟，禁止换成许非墨的脸。必须男声。`
const LOOK_ELDER = `族老：三维CG银白须肃穆长袍老者，不是礼官，不是徐风清。`
const LOOK_STEWARD = `管家：三维CG五十余岁圆脸花白短须，深褐常服，不是徐风清，不是新郎。`
const LOOK_GUESTS = `满堂宾客：三维CG喜堂观礼群像，只作背景热闹，禁止抢戏。`
const LOOK_BRIDESMAID = `喜娘：三维CG四十岁圆脸中年妇人，桃红交领短袄，深藏青长裙浅围裙，红绒花髻。搀扶新娘的喜娘，不是新娘，不是祝小萤。`
const LOOK_HONGXUE = `红雪：三维CG十九岁徐家丫鬟，清秀护主，黑发双丫髻粉花钗，豆沙红交领短袄，米灰布围裙，深色长裙。不是祝小萤，不是喜娘。`
const LOOK_SAMO = `洒墨：三维CG二十岁瘦高小厮，青布巾，洗旧蓝灰短褐束腰灯笼裤布鞋。府中小厮，不是公子，不是徐风清。`

const VEIL = `【服装锁定】祝小萤大红金绣嫁衣 + 红盖头罩脸，同一张三维CG脸同一双丫髻。禁止变回藕粉旧裙，禁止鹅黄，禁止把盖头掀到脑后。盖头要新郎来揭，他不来就不揭。`

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼、禁止兽瞳。眼睛必须是正常人眼（深棕或黑色瞳孔，只有自然高光，绝不发光）。
${CG}

[光影氛围]
洞房夜：红烛暖光，喜帐红，禁止恐怖片打光。洞房清晨：窗纸透进柔日光，暖金，桌上碗筷清楚。喜堂廊下：白日窗光打在红绸上。阳光不要打进瞳孔变成金光。

[强制情绪·不准平]
禁止播音腔，禁止所有人同一音量同一语速，禁止面无表情念词，禁止闭嘴配音。
每句必须有明显情绪起伏：音量、气口、尾音、眉毛眼睛嘴巴一起动。
祝小萤：盖头底下认真、小声却清楚，高兴时声音拔高发甜；等夫君时腰挺直，问话像问姐姐。不要把认真写成眼睛发光。
喜娘：为难、叹气、忍不住劝，嗓门比洞房里的小萤高一点，但比船上散糖时低。
红雪：惊、压低、忍不住，护主心疼。
洒墨：嘴快却支吾，挠头后退，门外嘟囔。
徐风清：低沉稳，短而硬，隔着盖头应声极低。禁止用祝小萤的女声。禁止换成许非墨。
管家：压低却急。
族老：沉声不满，被打断后语塞。
口型必须对准正在说的那一句。有@音频时说话音色必须跟着对应@音频，禁止换声。一句一镜，禁止同一镜头里两个人抢着说。

[强制音效·不准静]
每镜必须有强烈环境音效，禁止静音、禁止只有干人声。
洞房夜：红烛噼啪、门外撞倒一声、远处脚步急促又远、门轴吱呀、盖头布料窸窣、院里酒席余音远远传来。
洞房清晨：窗纸雀叫、敲门、门缝吱呀、针线布料铺开、尺子搁桌。
喜堂：礼乐一收一放、红绸布料、满堂安静后的咳嗽、礼成掌声。
廊下：前院酒席哄闹远传、脚步急促、盖头一角掀起的布料声。
对白时音效让到人声后面，但不能消失。

[强制热闹·不准空场]
洞房不是空黑屋：红帐、红烛、喜被、门影都要在。喜堂必须看见宾客站满；廊下透过柱间仍能看见前院酒席人影。群众是背景热闹，不要抢台词。

[盖头铁律]
祝小萤红盖头始终罩着，观众可透过薄纱看见嘴型与眼睛在动，但不要把盖头揭开。偷看时只掀一角看地面黑靴。徐风清的脸给观众看，不给祝小萤看。禁止任何人眼睛闪金光。

[风格]
三维CG写实古装短剧、竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
${CG}
禁止真人实拍，禁止照片级皮肤，禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头。每个镜头必须有台词，或在0.4秒内立刻接上台词。
念白里只说洛子、同心洛子。徐风清和许非墨必须是两张不同的三维CG脸。禁止任何人眼睛闪金光。`

const SHOTS = [
  {
    code: '6-2B', episode: 6, duration: 15,
    assets: ['hall', 'veil'],
    voices: ['xyVoice'],
    title: '小萤来啦·没敢睡',
    prompt: `[分镜编号]：6-2B｜小萤来啦·没敢睡
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
日，内景，徐府正堂喜堂。红绸牵着。第一帧盖头底下祝小萤凑近红绸那头。不许空堂巡游。${VEIL}
${LOOK_XY}${LOOK_XF}${LOOK_ELDER}${LOOK_GUESTS}
@音频1是祝小萤，第一句必须祝小萤先开口。徐风清应声必须是沉稳男声，禁止用祝小萤女声。

[人物、动作与台词]
【镜头1·小萤来啦 / 近景】
【85mm｜盖头底下祝小萤凑近红绸那头｜常速硬切｜焦点锁盖头下的嘴】
【音效】满堂还静着，红绸轻轻一扯。
祝小萤（凑近，小声却甜，清楚）：“许非墨，小萤来啦。”

【镜头2·嗯 / 特写】
【100mm｜红绸那头徐风清的手停了一下｜常速定机｜焦点锁手再锁徐风清下颌】
【音效】布料一滞。
徐风清（隔着盖头，极低的男声）：“……嗯。”

【镜头3·没敢睡 / 近景】
【85mm｜祝小萤把那只手攥得更紧｜常速硬切｜焦点锁攥紧的手再锁她】
【音效】红绸被攥紧的窸窣。
祝小萤（认真，小声发亮）：“小萤走了一路，都没敢睡。”

【镜头4·宾客都在 / 近景】
【85mm｜族老还要开口｜常速硬切｜焦点锁族老】
【音效】有人轻轻挪步。
族老（还要开口，沉）：“大人，今日宾客都在——”

【镜头5·礼已成了 / 近景】
【85mm｜徐风清侧头｜常速硬切｜焦点锁徐风清】
【音效】侧头衣料一响。
徐风清（侧头，男声压住）：“族老，礼已成了。”

【镜头6·是 / 近景收尾】
【85mm｜族老语塞低头｜常速定机｜焦点锁族老】
【音效】满堂更静。
族老（语塞）：“……是。”

[镜头语言]
小萤来啦 → 嗯 → 没敢睡 → 宾客都在 → 礼已成了 → 是。

${STYLE}`,
  },
  {
    code: '6-2C', episode: 6, duration: 12,
    assets: ['hall', 'veil'],
    voices: ['xyVoice'],
    title: '不喜欢小萤·那就好',
    prompt: `[分镜编号]：6-2C｜不喜欢小萤·那就好
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一喜堂红绸。第一帧盖头底下祝小萤小声问。${VEIL}
${LOOK_XY}${LOOK_XF}${LOOK_GUESTS}
@音频1是祝小萤，第一句必须祝小萤先开口。徐风清「没有」必须男声。

[人物、动作与台词]
【镜头1·不喜欢小萤 / 近景】
【85mm｜盖头底下祝小萤小声问｜常速硬切｜焦点锁盖头下的嘴】
【音效】远处酒席隐约，近处很静。
祝小萤（小声，有点怕）：“他们是不是不喜欢小萤呀。”

【镜头2·没有 / 近景】
【85mm｜徐风清隔着盖头顿了一下｜常速定机｜焦点锁徐风清】
【音效】停半拍，红绸不动。
徐风清（隔着盖头，顿了一下，低沉男声）：“没有。”

【镜头3·那就好 / 近景】
【85mm｜盖头底下她放心了，眼睛弯｜常速轻推｜焦点锁弯起来的眼，禁止发光】
【音效】她出一口气，很轻。
祝小萤（放心了，甜）：“那就好。”

【镜头4·攥紧掌声 / 中近景收尾】
【50mm｜满堂掌声里她攥着那只手攥得很紧｜常速定机｜焦点锁攥紧的手】
【音效】掌声突然起来，礼乐补上，热闹拉满。
不要黑场。

[镜头语言]
不喜欢小萤 → 没有 → 那就好 → 攥紧掌声。

${STYLE}`,
  },
  {
    code: '6-3A', episode: 6, duration: 15,
    assets: ['corridor', 'veil'],
    voices: [],
    title: '坝口决堤·在忙',
    prompt: `[分镜编号]：6-3A｜坝口决堤·在忙
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
日，徐府正堂廊下。红柱石阶，透过柱间能看见前院酒席人影。第一帧管家已经快步凑到新郎耳边。祝小萤盖头仍罩着。${VEIL}
${LOOK_XY}${LOOK_XF}${LOOK_STEWARD}

[人物、动作与台词]
【镜头1·坝口决堤 / 近景】
【85mm｜管家凑到徐风清耳边｜常速硬切｜焦点锁管家】
【音效】急促脚步，前院酒席哄闹远传。
管家（低声却急，发冲）：“大人，坝口决堤了。”

【镜头2·夫君 / 近景】
【85mm｜扶着祝小萤的手松开｜常速硬切｜焦点锁松开的手再锁盖头】
【音效】手一松，红绸滑。
祝小萤（小声，茫）：“夫君？”

【镜头3·黑靴 / 特写】
【100mm｜盖头掀起一角只看见地面一双黑色官靴｜常速定机｜焦点锁黑靴｜禁止露出徐风清的脸给祝小萤看】
【音效】盖头布料一响。
黑靴停在面前。立刻接下句。

【镜头4·怎么不说话 / 近景】
【85mm｜盖头一角里祝小萤认真问，看不见脸｜常速硬切｜焦点锁盖头下的嘴】
【音效】廊下风，酒席远。
祝小萤（认真地，小声）：“许非墨，你怎么不说话呀。”

【镜头5·在忙 / 近景】
【85mm｜徐风清顿了一下，观众能看见他的脸，祝小萤不能｜常速定机｜焦点锁徐风清】
【音效】停半拍。
徐风清（顿了一下，男声低）：“……在忙。”

【镜头6·不吵你 / 近景收尾】
【85mm｜盖头底下祝小萤点头｜常速定机｜焦点锁她】
【音效】前院酒席仍在。
祝小萤（懂事，轻轻）：“那你忙。小萤不吵你。”

[镜头语言]
坝口决堤 → 夫君 → 黑靴 → 怎么不说话 → 在忙 → 不吵你。

${STYLE}`,
  },
  {
    code: '6-3B', episode: 6, duration: 15,
    assets: ['corridor', 'veil'],
    voices: ['xyVoice'],
    title: '屋里等你·尽早回来',
    prompt: `[分镜编号]：6-3B｜屋里等你·尽早回来
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一廊下。@音频1是祝小萤，第一句必须祝小萤先开口。徐风清必须男声。${VEIL}
${LOOK_XY}${LOOK_XF}${LOOK_STEWARD}

[人物、动作与台词]
【镜头1·屋里等你 / 近景】
【85mm｜盖头底下祝小萤补一句｜常速硬切｜焦点锁她】
【音效】酒席远传。
祝小萤（补一句，认真）：“小萤在屋里等你。”

【镜头2·不必等我 / 近景】
【85mm｜徐风清顿了一下｜常速定机｜焦点锁徐风清】
【音效】停半拍。
徐风清（顿了一下，男声）：“对不住了。夫人先睡，不必等我。”

【镜头3·没关系呀 / 近景】
【85mm｜祝小萤突然大声，盖头底下笑｜常速硬切｜焦点锁她】
【音效】她这一声盖过远处酒席半拍。
祝小萤（大声，笑出来，甜）：“没关系呀！今天没关系，明天也不要紧！”

【镜头4·尽早回来 / 中近景】
【50mm｜那双黑靴停了一下，徐风清回头｜常速硬切｜焦点锁回头的徐风清】
【音效】靴底一顿。
徐风清（回头，男声软一点）：“好。有夫人等我，我会尽早回来。”

【镜头5·送夫人回房 / 近景】
【85mm｜徐风清低声吩咐｜常速定机｜焦点锁徐风清】
【音效】衣袖一摆。
徐风清（低声）：“先送夫人回房。”

【镜头6·前头宾客 / 近景收尾】
【85mm｜管家应，又想拦｜常速硬切｜焦点锁管家】
【音效】管家吸一口气。
管家（应）：“是。那前头的宾客……”

[镜头语言]
屋里等你 → 不必等我 → 没关系呀 → 尽早回来 → 送回房 → 前头宾客。

${STYLE}`,
  },
  {
    code: '6-3C', episode: 6, duration: 15,
    assets: ['corridor', 'veil'],
    voices: [],
    title: '新娘子不对',
    prompt: `[分镜编号]：6-3C｜新娘子不对
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一廊下。祝小萤盖头放下站直。第一帧徐风清已经要走。钩子必须听清管家最后一句。${VEIL}
${LOOK_XY}${LOOK_XF}${LOOK_STEWARD}

[人物、动作与台词]
【镜头1·我去说一声 / 近景】
【85mm｜徐风清抬步｜常速硬切｜焦点锁徐风清】
【音效】靴步。
徐风清（男声）：“我去说一声。”

【镜头2·等不得 / 近景】
【85mm｜管家急，跟上｜常速硬切｜焦点锁管家】
【音效】跟上的碎步。
管家（急，压低却冲）：“大人，坝口那边等不得。”

【镜头3·我知道 / 近景】
【85mm｜徐风清沉声，不停步｜常速定机｜焦点锁徐风清】
【音效】脚步不停。
徐风清（沉声）：“我知道。”

【镜头4·要去多久 / 近景】
【85mm｜祝小萤放下盖头站笔直，贴着盖头问｜常速硬切｜焦点锁盖头下的嘴】
【音效】廊下没人应，只有前院酒席声传过来。
祝小萤（贴着盖头，小声）：“夫君，你要去多久呀？”

【镜头5·会等你 / 近景】
【85mm｜她认真，盖头底下点头｜常速轻推｜焦点锁她，眼睛正常人眼禁止发光】
【音效】酒席远，近处很静。
祝小萤（认真地）：“小萤会等你回来的。”

【镜头6·新娘子不对 / 近景收尾】
【85mm｜管家凑到徐风清耳边，声音压得更低｜常速硬切｜焦点锁管家嘴】
【音效】凑近的气声，钩子必须听清。
管家（更低，每个字都清楚）：“大人，还有件事。崔家那边说，新娘子不对。”

[镜头语言]
我去说一声 → 等不得 → 我知道 → 要去多久 → 会等你 → 新娘子不对。

${STYLE}`,
  },
  {
    code: '7-1A', episode: 7, duration: 12,
    assets: ['roomNight', 'veil', 'candle'],
    voices: ['xyVoice', 'bridesmaidVoice'],
    title: '夫君怎么还不来',
    prompt: `[分镜编号]：7-1A｜夫君怎么还不来
时长：约 12s｜镜头数：3 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
夜，内景，徐家洞房。红烛烧了半截。第一帧门外哐的一声，像有东西被撞倒，小萤端坐床沿盖头还没揭。不许空黑屋起幅。${VEIL}
${LOOK_XY}${LOOK_BRIDESMAID}
@音频1是祝小萤，第一句必须祝小萤先开口。@音频2是喜娘。

[人物、动作与台词]
【镜头1·怎么还不来 / 近景】
【85mm｜盖头底下祝小萤小声问，喜娘立在床边为难｜常速硬切｜焦点锁盖头下的嘴】
【音效】门外哐的一声，红烛噼啪，远处脚步急。
祝小萤（小声却清楚，甜里带等）：“姐姐，夫君怎么还不来呀？”

【镜头2·外头有急事 / 近景】
【85mm｜喜娘为难，眼神往门外飘｜常速硬切｜焦点锁喜娘】
【音效】脚步一声比一声急，又远了。
喜娘（为难，压低）：“大人……外头有急事。”

【镜头3·我等着 / 近景收尾】
【85mm｜盖头底下祝小萤点头，腰挺直｜常速定机｜焦点锁她】
【音效】红烛，门外脚步远没了。
祝小萤（点头，认真）：“那你去忙吧，我等着。”

[镜头语言]
怎么还不来 → 外头有急事 → 我等着。

${STYLE}`,
  },
  {
    code: '7-1B', episode: 7, duration: 15,
    assets: ['roomNight', 'veil', 'candle'],
    voices: ['bridesmaidVoice', 'xyVoice'],
    title: '盖头不揭·等得住',
    prompt: `[分镜编号]：7-1B｜盖头不揭·等得住
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房夜。红烛。@音频1是喜娘，第一句必须喜娘先开口。@音频2是祝小萤。${VEIL}
${LOOK_XY}${LOOK_BRIDESMAID}

[人物、动作与台词]
【镜头1·要新郎揭 / 近景】
【85mm｜喜娘忍不住劝｜常速硬切｜焦点锁喜娘】
【音效】红烛噼啪。
喜娘（忍不住）：“夫人，这盖头要新郎来揭的。”

【镜头2·就不揭 / 近景】
【85mm｜盖头底下祝小萤摇头｜常速硬切｜焦点锁她】
【音效】盖头布料轻轻一晃。
祝小萤（摇头，认真）：“他不来，小萤就不揭。”

【镜头3·回不来呢 / 近景】
【85mm｜喜娘更小声｜常速定机｜焦点锁喜娘】
【音效】院里酒席余音远远一记。
喜娘（小声，为难）：“要是……大人今晚回不来呢？”

【镜头4·等到回来 / 近景】
【85mm｜祝小萤认真坐直｜常速硬切｜焦点锁盖头下的眼，禁止发光】
【音效】红烛。
祝小萤（认真地）：“那小萤就等到他回来。”

【镜头5·等得住 / 近景收尾】
【85mm｜她补一句，下巴轻轻一点｜常速定机｜焦点锁她】
【音效】烛芯一爆。
祝小萤（补一句，认真）：“小萤等得住的。”

[镜头语言]
要新郎揭 → 就不揭 → 回不来呢 → 等到回来 → 等得住。

${STYLE}`,
  },
  {
    code: '7-1C', episode: 7, duration: 10,
    assets: ['roomNight', 'veil', 'candle'],
    voices: ['bridesmaidVoice'],
    title: '夫人快睡吧',
    prompt: `[分镜编号]：7-1C｜夫人快睡吧
时长：约 10s｜镜头数：3 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房夜。@音频1是喜娘，第一句必须喜娘先开口。${VEIL}
${LOOK_XY}${LOOK_BRIDESMAID}

[人物、动作与台词]
【镜头1·快睡吧 / 近景】
【85mm｜喜娘叹气｜常速硬切｜焦点锁喜娘】
【音效】她出一口气。
喜娘（叹气）：“……夫人快睡吧。”

【镜头2·带上门 / 中近景】
【50mm｜喜娘张了张嘴，退出去，顺手带上门｜常速硬切｜焦点锁门】
【音效】门轴吱呀，门轻轻合上。
喜娘退出去，带上了门。立刻接下句画面。

【镜头3·挺腰并脚 / 近景收尾】
【85mm｜盖头底下祝小萤把腰挺得更直，脚尖在裙下偷偷并齐｜常速定机｜焦点锁她腰再锁裙下脚尖】
【音效】红烛，裙缎一响。
她等着。不要黑场。不要揭盖头。

[镜头语言]
快睡吧 → 带上门 → 挺腰并脚。

${STYLE}`,
  },
  {
    code: '7-2A', episode: 7, duration: 15,
    assets: ['roomNight', 'veil', 'candle', 'bowl'],
    voices: [],
    title: '一晚上没揭盖头',
    prompt: `[分镜编号]：7-2A｜一晚上没揭盖头
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
夜，同一洞房。红烛快烧尽。小萤还坐着，盖头还盖着。第一帧门被推开，红雪端着水进来愣在门口。${VEIL}
${LOOK_XY}${LOOK_HONGXUE}
第一句必须红雪先开口。红雪不是祝小萤，禁止用祝小萤的女声。

[人物、动作与台词]
【镜头1·没揭盖头 / 中近景】
【50mm｜红雪端水愣在门口｜常速硬切｜焦点锁红雪】
【音效】门被推开，水盆轻轻一晃。
红雪（惊）：“夫人？您……一晚上没揭盖头？”

【镜头2·不能揭 / 近景】
【85mm｜盖头底下祝小萤摇头｜常速硬切｜焦点锁她】
【音效】红烛将尽，轻轻一爆。
祝小萤（摇头，认真）：“夫君没来，不能揭。”

【镜头3·连夜出城 / 近景】
【85mm｜红雪声音低下去｜常速定机｜焦点锁红雪】
【音效】她把水盆放下一点。
红雪（声音低下去）：“夫人，大人连夜出城了。”

【镜头4·坝口决口 / 近景收尾】
【85mm｜红雪补一句，小萤手指在膝上按了按｜常速硬切｜焦点锁红雪再锁膝上的手】
【音效】远处极轻的夜风。
红雪：“坝口决口了。”

[镜头语言]
没揭盖头 → 不能揭 → 连夜出城 → 坝口决口。

${STYLE}`,
  },
  {
    code: '7-2B', episode: 7, duration: 12,
    assets: ['roomNight', 'veil', 'candle'],
    voices: ['xyVoice'],
    title: '小萤不生气',
    prompt: `[分镜编号]：7-2B｜小萤不生气
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}${LOOK_HONGXUE}

[人物、动作与台词]
【镜头1·去忙吧 / 近景】
【85mm｜盖头底下祝小萤小声｜常速硬切｜焦点锁她】
【音效】红烛将尽。
祝小萤（小声，懂事）：“哦。那他去忙吧。”

【镜头2·不生气 / 近景】
【85mm｜红雪忍不住上前半步｜常速硬切｜焦点锁红雪】
【音效】水盆边轻轻一响。
红雪（忍不住）：“夫人，您……不生气？”

【镜头3·要当官要忙 / 近景】
【85mm｜祝小萤认真摇头｜常速硬切｜焦点锁她】
【音效】盖头轻轻晃。
祝小萤（认真摇头）：“许非墨要当官，要忙的。”

【镜头4·小萤不生气 / 近景收尾】
【85mm｜她补一句，像说给自己听｜常速定机｜焦点锁盖头下的嘴】
【音效】红烛。
祝小萤：“小萤不生气。”

[镜头语言]
去忙吧 → 不生气？ → 要当官要忙 → 小萤不生气。

${STYLE}`,
  },
  {
    code: '7-2C', episode: 7, duration: 15,
    assets: ['roomNight', 'veil', 'candle'],
    voices: [],
    title: '听见了对不住',
    prompt: `[分镜编号]：7-2C｜听见了对不住
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房。第一句必须红雪先开口。红雪不是祝小萤。${VEIL}
${LOOK_XY}${LOOK_HONGXUE}

[人物、动作与台词]
【镜头1·没听见 / 近景】
【85mm｜红雪心疼｜常速硬切｜焦点锁红雪】
【音效】她吸一口气。
红雪：“夫人连他一声对不住都没听见。”

【镜头2·听见了 / 近景】
【85mm｜盖头底下祝小萤认真｜常速硬切｜焦点锁她】
【音效】红烛。
祝小萤（认真地）：“听见了。”

【镜头3·听见什么 / 近景】
【85mm｜红雪愣｜常速定机｜焦点锁红雪】
【音效】停半拍。
红雪（愣）：“听见什么了？”

【镜头4·一字一字背 / 近景收尾】
【85mm｜祝小萤一字一字背，盖头底下嘴清楚｜常速轻推｜焦点锁盖头下的嘴】
【音效】她把每个字说清楚，红烛陪着。
祝小萤（一字一字背）：“对不住了，夫人先睡，不必等我。”

[镜头语言]
没听见 → 听见了 → 听见什么 → 一字一字背。

${STYLE}`,
  },
  {
    code: '7-2D', episode: 7, duration: 8,
    assets: ['roomNight', 'veil', 'candle', 'bowl'],
    voices: ['xyVoice'],
    title: '他会尽早回来',
    prompt: `[分镜编号]：7-2D｜他会尽早回来
时长：约 8s｜镜头数：2 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}${LOOK_HONGXUE}

[人物、动作与台词]
【镜头1·尽早回来 / 近景】
【85mm｜盖头底下祝小萤笑｜常速硬切｜焦点锁她，眼睛正常人眼禁止发光】
【音效】她轻轻笑出声。
祝小萤（笑，甜）：“他还说，他会尽早回来。”

【镜头2·水盆没动 / 中近景收尾】
【50mm｜红雪张了张嘴，端着水盆站在原地没动｜常速定机｜焦点锁红雪再锁水盆】
【音效】水微微晃，红烛将尽。
红雪说不出话。不要黑场。不要揭盖头。

[镜头语言]
尽早回来 → 水盆没动。

${STYLE}`,
  },
  {
    code: '7-3A', episode: 7, duration: 12,
    assets: ['roomDay', 'veil', 'robe'],
    voices: [],
    title: '替他做件衣裳',
    prompt: `[分镜编号]：7-3A｜替他做件衣裳
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
次日清晨，洞房。天光透进窗纸。桌上两副碗筷一动没动。第一帧门被敲响，洒墨探头进来。祝小萤仍坐着，红嫁衣红盖头还罩着。${VEIL}
${LOOK_XY}${LOOK_SAMO}
洒墨先开口必须男声。禁止洒墨用女声。祝小萤第二句女声。

[人物、动作与台词]
【镜头1·做件衣裳 / 中近景】
【50mm｜洒墨探头进来｜常速硬切｜焦点锁洒墨】
【音效】敲门，门缝吱呀。
洒墨（男声，小厮）：“夫人，大人说，请您替他做件衣裳。”

【镜头2·他说的 / 近景】
【85mm｜盖头底下祝小萤眼睛一亮，禁止发光｜常速硬切｜焦点锁她】
【音效】她一下子坐直。
祝小萤（眼睛一亮，甜，拔高）：“他说的？”

【镜头3·记事先生 / 近景】
【85mm｜洒墨挠头｜常速硬切｜焦点锁洒墨】
【音效】他挠头布巾一响。
洒墨（挠头，支吾男声）：“是……是记事的先生说的。”

【镜头4·小萤做 / 近景收尾】
【85mm｜祝小萤用力点头｜常速定机｜焦点锁她】
【音效】盖头点下来的布料声。
祝小萤（用力点头，大声高兴）：“小萤做！”

[镜头语言]
做件衣裳 → 他说的 → 记事先生 → 小萤做。

${STYLE}`,
  },
  {
    code: '7-3B', episode: 7, duration: 15,
    assets: ['roomDay', 'veil', 'robe'],
    voices: ['xyVoice'],
    title: '什么颜色·多高呀',
    prompt: `[分镜编号]：7-3B｜什么颜色·多高呀
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房清晨。@音频1是祝小萤，第一句必须祝小萤先开口。洒墨必须男声。${VEIL}
${LOOK_XY}${LOOK_SAMO}

[人物、动作与台词]
【镜头1·什么颜色 / 近景】
【85mm｜祝小萤追问｜常速硬切｜焦点锁她】
【音效】窗纸外雀叫。
祝小萤（追问，甜）：“他喜欢什么颜色？”

【镜头2·不知道 / 近景】
【85mm｜洒墨支吾｜常速硬切｜焦点锁洒墨】
【音效】他脚往后挪。
洒墨（支吾，男声）：“这……小的不知道。”

【镜头3·多高呀 / 近景】
【85mm｜祝小萤再问，认真｜常速硬切｜焦点锁她】
【音效】盖头一晃。
祝小萤（再问，认真）：“那他多高呀？”

【镜头4·没见过换衣裳 / 近景收尾】
【85mm｜洒墨后退一步｜常速定机｜焦点锁洒墨】
【音效】退步木地板一响。
洒墨（后退一步，男声发慌）：“夫人……小的没见过大人换衣裳。”

[镜头语言]
什么颜色 → 不知道 → 多高呀 → 没见过换衣裳。

${STYLE}`,
  },
  {
    code: '7-3C', episode: 7, duration: 12,
    assets: ['roomDay', 'veil'],
    voices: [],
    title: '别等人·等得住',
    prompt: `[分镜编号]：7-3C｜别等人·等得住
时长：约 12s｜镜头数：3 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房清晨。洒墨退出又探回头。第一句洒墨男声嘟囔。祝小萤「等得住」女声。禁止洒墨用女声。${VEIL}
${LOOK_XY}${LOOK_SAMO}

[人物、动作与台词]
【镜头1·多了个夫人 / 近景】
【85mm｜洒墨退出去，在门外小声嘟囔｜常速硬切｜焦点锁门缝里的洒墨】
【音效】门缝，他压着嗓子。
洒墨（门外小声嘟囔，男声）：“大人都不知道府里多了个夫人……”

【镜头2·别等人 / 近景】
【85mm｜门又被推开一条缝，洒墨探回头｜常速硬切｜焦点锁洒墨】
【音效】门缝吱呀。
洒墨（探回头，男声）：“夫人，您别总在门口等人。”

【镜头3·等得住 / 近景收尾】
【85mm｜盖头底下祝小萤认真｜常速定机｜焦点锁她】
【音效】窗光。
祝小萤（认真地）：“小萤等得住。”

[镜头语言]
多了个夫人 → 别等人 → 等得住。

${STYLE}`,
  },
  {
    code: '7-3D', episode: 7, duration: 15,
    assets: ['roomDay', 'veil', 'basket', 'robe'],
    voices: [],
    title: '夫君他多高呀',
    prompt: `[分镜编号]：7-3D｜夫君他多高呀
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏｜三维CG

[场景空间]
同一洞房清晨。针线已经摊了一桌。布铺开，尺子搁上去。盖头还罩着。第一句洒墨男声。祝小萤女声。禁止洒墨用女声。钩子落在她量布却不知道夫君有多高。${VEIL}
${LOOK_XY}${LOOK_SAMO}

[人物、动作与台词]
【镜头1·今日不回来 / 近景】
【85mm｜洒墨着急｜常速硬切｜焦点锁洒墨】
【音效】他搓手。
洒墨（着急，男声）：“大人今日真的不回来了。”

【镜头2·那明天呢 / 近景】
【85mm｜祝小萤追问｜常速硬切｜焦点锁她】
【音效】盖头一抬。
祝小萤（追问，认真）：“那明天呢？”

【镜头3·不知道 / 近景】
【85mm｜洒墨说不出话｜常速定机｜焦点锁洒墨】
【音效】停半拍，窗纸雀叫。
洒墨（说不出话，男声）：“……小的不知道。”

【镜头4·他多高呀 / 中近景收尾】
【50mm｜祝小萤已经把针线摊了一桌，布铺开尺子搁上去，手停住｜常速轻推｜焦点锁摊开的布再锁盖头下的嘴】
【音效】布料铺开，尺子搁桌一声，然后很静。
祝小萤（小声，认真）：“夫君……他多高呀？”

[镜头语言]
今日不回来 → 那明天呢 → 不知道 → 他多高呀。

${STYLE}`,
  },
]

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function req(pathname, { method = 'GET', token, body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: {
      Authorization: token ? 'Bearer ' + token : undefined,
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

const EP_BY_NUM = { 6: ep6, 7: ep7 }

function existingShotRow(code) {
  return db.prepare(`
    SELECT v.id, v.status, v.provider, v.model, v.resolution, v.aspect_ratio, v.duration, v.config_id
    FROM video_generations v
    WHERE v.drama_id=? AND v.user_id=?
      AND (v.deleted_at IS NULL OR v.deleted_at='')
      AND v.prompt LIKE ?
    ORDER BY v.id DESC LIMIT 1
  `).get(DRAMA_ID, admin.id, `%${code}｜%`)
}

function loadSubmitted() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  if (!fs.existsSync(OUT)) return []
  try {
    const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'))
    const items = Array.isArray(prev.submitted) ? prev.submitted : []
    return items.filter((s) => {
      const row = existingShotRow(s.code)
      const status = String(row?.status || s.status || '').toLowerCase()
      return ['pending', 'processing', 'queued', 'completed'].includes(status)
    }).map((s) => {
      const row = existingShotRow(s.code)
      return row ? { ...s, id: row.id, status: row.status, provider: row.provider } : s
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
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T') + (raw.includes('Z') ? '' : 'Z'))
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

function assertAllowedProvider(provider, code) {
  const p = String(provider || '')
  if (p === 'jimeng_web') return
  if (p === 'spark_hub') {
    console.log('channel-failover', code, 'jimeng -> spark_hub (通道10新)')
    return
  }
  throw new Error(`${code} expected jimeng_web or spark_hub, got ${p}`)
}

const submitted = loadSubmitted()
const doneCodes = new Set(submitted.map((s) => s.code))
console.log('already', submitted.map((s) => s.code + '#' + s.id).join(' ') || '(none)')

for (const shot of SHOTS) {
  const epRow = EP_BY_NUM[shot.episode]
  if (!epRow) throw new Error('missing episode ' + shot.episode)
  if (doneCodes.has(shot.code)) {
    console.log('skip', shot.code, 'already', submitted.find((s) => s.code === shot.code)?.id)
    continue
  }
  const existing = existingShotRow(shot.code)
  if (existing && ['pending', 'processing', 'queued', 'completed'].includes(String(existing.status || '').toLowerCase())) {
    submitted.push({
      code: shot.code, title: shot.title, id: existing.id, status: existing.status,
      provider: existing.provider, model: existing.model, resolution: existing.resolution,
      aspect_ratio: existing.aspect_ratio, duration: existing.duration, reused: true,
      episode: shot.episode,
    })
    doneCodes.add(shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, user: 'admin', submitted }, null, 2))
    console.log('skip', shot.code, 'already', existing.id, existing.status, existing.provider)
    continue
  }
  const imgs = imageRefs(...shot.assets)
  const refsAll = contentRefs(shot.assets, shot.voices)
  const body = {
    prompt: `${headerOf(shot.assets, shot.voices)}\n${shot.prompt}`,
    jimeng: true,
    provider: 'jimeng_web',
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: epRow.id,
    episode_number: shot.episode,
    reference_mode: 'multiple',
    reference_image_urls: imgs.map((r) => r.url),
    content_refs: refsAll,
    studio_submit_grace: true,
    submit_grace_sec: 8,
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
  assertAllowedProvider(row.provider, shot.code)
  submitted.push({
    code: shot.code, title: shot.title, id: row.id, status: row.status,
    provider: row.provider, model: row.model, resolution: row.resolution,
    aspect_ratio: row.aspect_ratio, duration: row.duration, episode: shot.episode,
    config_id: row.config_id, prompt_len: body.prompt.length,
    credit_cost: row.credit_cost ?? row.credits_charged ?? null,
    refs: [...shot.assets, ...shot.voices].map((k) => LABELS[k]),
  })
  doneCodes.add(shot.code)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, user: 'admin', hei: true, no_face_refs: true, cg3d: true, submitted }, null, 2))
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length, 'credits', row.credit_cost || row.credits || '')
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true, drama_id: DRAMA_ID, ep6: ep6.id, ep7: ep7.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL, resolution: RESOLUTION, aspect_ratio: ASPECT,
  hei: HEI_PATH, no_face_refs: true, cg3d: true, failover: 'spark_hub', submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status + '/' + s.provider).join(' '))
