/**
 * 《错嫁有喜》第9集 人呢。
 * 画风跟已有参考图走；提示可写三维CG，禁止卡通/二次元；空镜压进台词。
 * 通道4 积分不够切通道10新。第8集不重出。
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
const FORCE = process.env.CUOJIA_FORCE === '1'
const OUT = process.env.CUOJIA_EP9_OUT || path.join(APP, FORCE ? 'data/tmp/cuojia-ep9-3d-jobs.json' : 'data/tmp/cuojia-ep9-jobs.json')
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

const drama = db.prepare('SELECT id, title FROM dramas WHERE id=? AND deleted_at IS NULL').get(DRAMA_ID)
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=9 AND deleted_at IS NULL').get(DRAMA_ID)
if (!drama || !ep) throw new Error('drama/ep9 missing')
console.log('drama', drama.id, drama.title, 'episode', ep.id)

const EP9_SCRIPT = `第9集 人呢
【场景 1】内. 许家正厅 · 白日　出场：许非墨、绿梅
△ 门"咣当"一声被撞开。
绿梅（冲进来，喘）："大人！祝姑娘不见了！"
△ 许非墨一身新官服，系腰带的手停在半空。
许非墨（手一顿）："什么叫不见了？"
绿梅："昨晚还在，今早屋里就空了。"
许非墨（冷笑）："她能去哪。"
许非墨："过两天自己就回来了。"
绿梅（急）："大人，她把您给的那只银锁也带走了！"
△ 许非墨系腰带的手，停住了。
许非墨（回头）："银锁？"
绿梅（点头）："压在包袱最底下。"
绿梅（急）："大人，祝姑娘从没出过远门。"
许非墨（系腰带）："她认得路？"
绿梅（摇头）："不认得。"
许非墨："那她怎么走？"
绿梅（小声）："祝姑娘记东西……也不太清。"
许非墨（忽然问）："她走的时候，穿的什么？"
绿梅（一愣）："豆绿色的旧裙子。"
△ 许非墨的喉结动了一下。
△ 许非墨怔了一下，把腰带一丢。
【场景 2】内. 许家正厅 · 白日　出场：许非墨、绿梅、随从
许非墨（沉声）："她平时都去哪？"
随从（为难）："祝姑娘……不怎么出门。"
许非墨："那她跟谁熟？"
△ 随从和绿梅对视，谁也不说话。
许非墨（提高声音）："我问她跟谁熟！"
随从（低声）："大人，祝姑娘在许家这些年……"
随从："除了打洛子，没人跟她说话。"
许非墨（愣）："没人？"
绿梅（忍不住）："大人，您也不跟她说。"
许非墨（沉声）："她什么时候不见的？"
绿梅（低头）："一天一夜了。"
许非墨："为什么现在才报？"
绿梅（不敢答）："……"
许非墨（一拍桌子）："我问你话！"
绿梅（跪下）："奴婢以为祝姑娘只是出去走走。"
绿梅（小声）："她平时……也没人管。"
△ 厅里静下来。
许非墨（把行装一推）："去码头问。"
许非墨："去渡口问。今天之内，给我找回来。"
【场景 3】内. 许家正厅 · 黄昏　出场：许非墨、随从
△ 天黑了。许非墨坐在厅里，一身官服没换。
△ 随从快步进来，脸色发白。
随从："大人，问着了。"
许非墨（起身）："人在哪？"
△ 随从低下头。
随从："渡口的人说，祝姑娘昨天上了一艘去曲州的船。"
△ 许非墨站在原地，半天没动。
许非墨（低声）："曲州？"
随从（应）："渡口的船夫说，她还在笑。"
许非墨（一愣）："笑什么？"
随从："说她'要去找夫君了'。"
许非墨（低声）："曲州多远？"
随从："水路三天。"
许非墨："备马，走陆路。"
随从（惊）："大人，陆路要五天。"
许非墨："那就五天。"
随从（小心）："大人，曲州那位徐大人……"
随从："听说这几日正要办喜事。"
△ 许非墨猛地抬头。
钩子：他一把抓住随从的衣领——"徐大人的喜事，娶的是哪家的姑娘？"
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP9_SCRIPT, EP9_SCRIPT, '第9集 人呢', now, ep.id)

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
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
function pickProp(name) {
  const row = db.prepare('SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('prop missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('voice missing: ' + name)
  return { ...row, url: urlOf(row) }
}

const ASSETS = {
  xfm: pickCostume('许非墨·三维短剧'),
  lvmei: pickCostume('绿梅·三维短剧'),
  sui: pickCostume('随从·三维短剧'),
  hallDay: pickScene('许家正厅', '白日'),
  hallNight: pickScene('许家正厅', '夜'),
  lock: pickProp('小银锁'),
  xfmVoice: pickVoice('许非墨的声音'),
  suiVoice: pickVoice('随从的声音'),
}

const LABELS = {
  xfm: '许非墨（二十四岁青年官员，冷清俊美，深黑圆领新官服，玉带黑靴；不是徐风清）',
  lvmei: '绿梅（十八岁许家丫鬟，清秀瘦削，青绿短袄米白围腰；不是祝小萤，不是新娘）',
  sui: '随从（三十余岁精干清瘦，青灰长随袍束腰；不是许非墨，不是官老爷）',
  hallDay: '许家正厅·白日',
  hallNight: '许家正厅·夜',
  lock: '小银锁',
  xfmVoice: '许非墨的声音',
  suiVoice: '随从的声音',
}

const CHAR_KEYS = new Set(['xfm', 'lvmei', 'sui'])
const SCENE_KEYS = new Set(['hallDay', 'hallNight'])

for (const [k, v] of Object.entries(ASSETS)) {
  console.log('asset', k, v.name || v.location, v.url)
}

function imageRefs(...keys) {
  return keys.map((key, i) => ({
    type: 'image', role: 'reference_image', label: LABELS[key], url: ASSETS[key].url, index: i + 1,
  }))
}
function audioRefs(...keys) {
  return keys.map((key, i) => ({
    type: 'audio', role: 'reference_audio', label: LABELS[key], url: ASSETS[key].url, index: i + 1,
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
    let extra
    if (SCENE_KEYS.has(key)) extra = '（场景锁定，只用空间陈设，不要把设定图画幅带进成片）'
    else if (CHAR_KEYS.has(key)) extra = '（人物身份锁定：同一人同一套古装。成片必须跟这张三维短剧立绘同一套画风：光滑CG皮肤、精致立体五官、轮廓光；禁止真人实拍，禁止二次元卡通；不要把白底带进成片）'
    else extra = '（道具参考，白底图只取物件本身）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
  const auds = voiceKeys.map((key, i) => `@音频${i + 1}是${LABELS[key]}。`).join('')
  return `${imgs}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${auds}`
}

const LOOK_XFM = `许非墨跟参考图同一人：二十四岁青年官员，深黑圆领新官服。三维CG短剧质感。不是徐风清。必须男声。`
const LOOK_LM = `绿梅跟参考图同一人：青绿丫鬟装。三维CG短剧质感，禁止真人脸，禁止卡通脸。不是祝小萤。`
const LOOK_SUI = `随从跟参考图同一人：青灰长随袍。三维CG短剧质感，禁止真人脸，禁止卡通脸。不是许非墨。`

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
禁止横屏，禁止风景空镜，禁止无台词空场景。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。不要门开了没人说话，不要空厅巡游。
念白里只说洛子。许非墨和徐风清必须是两张不同的脸。禁止任何人眼睛闪金光。

[光影氛围]
白日正厅：窗光清楚，中等人家，不是阴暗恐怖片。黄昏入夜：油灯亮起来，官服还没换。阳光不要打进瞳孔变成金光。

[强制情绪·不准平]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。
许非墨：冷、短、不耐烦，听到银锁和豆绿色时停顿，听到曲州时压低，抓住衣领时发冲。必须男声。
绿梅：喘、急、怕，跪下时声音发紧。禁止用许非墨的男声。
随从：为难、低声、报信时发白。必须男声。禁止用女声。
口型对准正在说的那一句。有@音频时音色必须跟着对应@音频。一句一镜，禁止同一镜头里两个人抢着说。

[强制音效·不准静]
每镜必须有环境音效。门咣当、脚步、腰带扣、拍桌子、衣领被抓。对白时音效让后，但不能消失。`

const SHOTS = [
  {
    code: '9-1A', duration: 15,
    assets: ['xfm', 'lvmei', 'hallDay'],
    voices: [],
    title: '祝姑娘不见了',
    prompt: `[分镜编号]：9-1A｜祝姑娘不见了
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，内景，许家正厅。第一帧门已经咣当撞开，绿梅冲进来同时开口，不许空门空厅起幅。许非墨一身新官服正在系腰带。${LOOK_XFM}${LOOK_LM}
第一句必须绿梅先开口。

[人物、动作与台词]
【镜头1·不见了 / 中近景】
【50mm｜绿梅撞门冲进来，边喘边喊｜常速硬切｜焦点锁绿梅】
【音效】门咣当撞开。
绿梅（冲进来，喘，急）：“大人！祝姑娘不见了！”

【镜头2·什么叫不见了 / 近景】
【85mm｜许非墨系腰带的手停在半空｜常速硬切｜焦点锁许非墨】
【音效】腰带扣一顿。
许非墨（手一顿，冷，男声）：“什么叫不见了？”

【镜头3·屋里空了 / 近景】
【85mm｜绿梅｜常速硬切｜焦点锁绿梅】
【音效】她喘一口气。
绿梅：“昨晚还在，今早屋里就空了。”

【镜头4·她能去哪 / 近景】
【85mm｜许非墨冷笑｜常速硬切｜焦点锁许非墨】
【音效】冷笑很短。
许非墨（冷笑，男声）：“她能去哪。”

【镜头5·自己回来 / 近景收尾】
【85mm｜他继续系腰带｜常速定机｜焦点锁他】
【音效】腰带。
许非墨（男声）：“过两天自己就回来了。”

[镜头语言]
不见了 → 什么叫不见了 → 屋里空了 → 她能去哪 → 自己回来。

${STYLE}`,
  },
  {
    code: '9-1B', duration: 15,
    assets: ['xfm', 'lvmei', 'hallDay', 'lock'],
    voices: [],
    title: '银锁也带走了',
    prompt: `[分镜编号]：9-1B｜银锁也带走了
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一正厅。第一帧绿梅已经急着开口，不许空镜。${LOOK_XFM}${LOOK_LM}
第一句必须绿梅先开口。

[人物、动作与台词]
【镜头1·银锁带走了 / 近景】
【85mm｜绿梅急｜常速硬切｜焦点锁绿梅】
【音效】她上前半步。
绿梅（急）：“大人，她把您给的那只银锁也带走了！”

【镜头2·银锁 / 近景】
【85mm｜许非墨系腰带的手停住，回头｜常速硬切｜焦点锁他】
【音效】手停。
许非墨（回头，男声）：“银锁？”

【镜头3·包袱最底下 / 近景】
【85mm｜绿梅点头｜常速硬切｜焦点锁绿梅】
【音效】她点头。
绿梅（点头）：“压在包袱最底下。”

【镜头4·从没出过远门 / 近景】
【85mm｜绿梅更急｜常速定机｜焦点锁绿梅】
【音效】她嗓子发紧。
绿梅（急）：“大人，祝姑娘从没出过远门。”

【镜头5·认得路 / 近景收尾】
【85mm｜许非墨系腰带｜常速硬切｜焦点锁他】
【音效】腰带。
许非墨（系腰带，男声）：“她认得路？”

[镜头语言]
银锁带走了 → 银锁？ → 包袱最底下 → 从没出过远门 → 认得路。

${STYLE}`,
  },
  {
    code: '9-1C', duration: 15,
    assets: ['xfm', 'lvmei', 'hallDay'],
    voices: [],
    title: '豆绿色的旧裙子',
    prompt: `[分镜编号]：9-1C｜豆绿色的旧裙子
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一正厅。第一句绿梅。许非墨必须男声，禁止绿梅用男声。${LOOK_XFM}${LOOK_LM}
丢腰带必须紧接最后一句之后，不要单独空镜。

[人物、动作与台词]
【镜头1·不认得 / 近景】
【85mm｜绿梅摇头｜常速硬切｜焦点锁绿梅】
【音效】她摇头。
绿梅（摇头）：“不认得。”

【镜头2·怎么走 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁他】
【音效】腰带还没系完。
许非墨（男声）：“那她怎么走？”

【镜头3·记不太清 / 近景】
【85mm｜绿梅小声｜常速硬切｜焦点锁绿梅】
【音效】她把声音放低。
绿梅（小声）：“祝姑娘记东西……也不太清。”

【镜头4·穿的什么 / 近景】
【85mm｜许非墨忽然问｜常速硬切｜焦点锁他】
【音效】他抬眼。
许非墨（忽然问，男声）：“她走的时候，穿的什么？”

【镜头5·豆绿色 / 近景收尾】
【85mm｜绿梅一愣说完，许非墨喉结一动，腰带一丢｜常速定机｜焦点锁绿梅再锁他丢腰带】
【音效】她一顿，腰带砸在桌上。
绿梅（一愣）：“豆绿色的旧裙子。”
他立刻把腰带丢掉。不要空镜。不要黑场。

[镜头语言]
不认得 → 怎么走 → 记不太清 → 穿的什么 → 豆绿色。

${STYLE}`,
  },
  {
    code: '9-2A', duration: 12,
    assets: ['xfm', 'lvmei', 'sui', 'hallDay'],
    voices: ['xfmVoice', 'suiVoice'],
    title: '她跟谁熟',
    prompt: `[分镜编号]：9-2A｜她跟谁熟
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一正厅白日。随从已经在场。第一句必须许非墨先开口。@音频1是许非墨，@音频2是随从。${LOOK_XFM}${LOOK_LM}${LOOK_SUI}
对视不许拉成空镜，半拍内接下一句。

[人物、动作与台词]
【镜头1·平时都去哪 / 近景】
【85mm｜许非墨沉声｜常速硬切｜焦点锁他】
【音效】他抬眼。
许非墨（沉声，男声）：“她平时都去哪？”

【镜头2·不怎么出门 / 近景】
【85mm｜随从为难｜常速硬切｜焦点锁随从】
【音效】他咽一口。
随从（为难，男声）：“祝姑娘……不怎么出门。”

【镜头3·跟谁熟 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁他】
【音效】厅里一瞬静。
许非墨（男声）：“那她跟谁熟？”

【镜头4·我问她跟谁熟 / 近景收尾】
【85mm｜随从和绿梅对视半拍，许非墨立刻提高声音｜常速硬切｜焦点锁许非墨】
【音效】对视不到半秒，他嗓门起来。
许非墨（提高声音，男声）：“我问她跟谁熟！”

[镜头语言]
去哪 → 不怎么出门 → 跟谁熟 → 我问她跟谁熟。

${STYLE}`,
  },
  {
    code: '9-2B', duration: 12,
    assets: ['xfm', 'lvmei', 'sui', 'hallDay'],
    voices: ['suiVoice', 'xfmVoice'],
    title: '没人跟她说话',
    prompt: `[分镜编号]：9-2B｜没人跟她说话
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一正厅。@音频1是随从，第一句必须随从先开口。@音频2是许非墨。念白只说洛子。${LOOK_XFM}${LOOK_LM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·这些年 / 近景】
【85mm｜随从低声｜常速硬切｜焦点锁随从】
【音效】他压低。
随从（低声，男声）：“大人，祝姑娘在许家这些年……”

【镜头2·没人说话 / 近景】
【85mm｜随从｜常速定机｜焦点锁随从】
【音效】厅里很静。
随从（男声）：“除了打洛子，没人跟她说话。”

【镜头3·没人 / 近景】
【85mm｜许非墨愣｜常速硬切｜焦点锁他】
【音效】停半拍。
许非墨（愣，男声）：“没人？”

【镜头4·您也不说 / 近景收尾】
【85mm｜绿梅忍不住｜常速硬切｜焦点锁绿梅】
【音效】她吸一口气。
绿梅（忍不住）：“大人，您也不跟她说。”

[镜头语言]
这些年 → 没人说话 → 没人？ → 您也不说。

${STYLE}`,
  },
  {
    code: '9-2C', duration: 15,
    assets: ['xfm', 'lvmei', 'sui', 'hallDay'],
    voices: ['xfmVoice'],
    title: '我问你话',
    prompt: `[分镜编号]：9-2C｜我问你话
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一正厅。@音频1是许非墨，第一句必须许非墨先开口。绿梅不敢答不要拉成空镜，半拍接拍桌子。${LOOK_XFM}${LOOK_LM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·什么时候不见 / 近景】
【85mm｜许非墨沉声｜常速硬切｜焦点锁他】
【音效】他压下来。
许非墨（沉声，男声）：“她什么时候不见的？”

【镜头2·一天一夜 / 近景】
【85mm｜绿梅低头｜常速硬切｜焦点锁绿梅】
【音效】她低头。
绿梅（低头）：“一天一夜了。”

【镜头3·为什么现在才报 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁他】
【音效】他逼近半步。
许非墨（男声）：“为什么现在才报？”

【镜头4·我问你话 / 近景】
【85mm｜绿梅张嘴没出声半拍，许非墨一拍桌子｜常速硬切｜焦点锁拍桌子的手再锁他】
【音效】拍桌子一声。
许非墨（一拍桌子，男声）：“我问你话！”

【镜头5·出去走走 / 近景收尾】
【85mm｜绿梅跪下｜常速定机｜焦点锁绿梅】
【音效】膝落地。
绿梅（跪下，发紧）：“奴婢以为祝姑娘只是出去走走。”

[镜头语言]
什么时候不见 → 一天一夜 → 为什么现在才报 → 我问你话 → 出去走走。

${STYLE}`,
  },
  {
    code: '9-2D', duration: 10,
    assets: ['xfm', 'lvmei', 'sui', 'hallDay'],
    voices: [],
    title: '今天之内找回来',
    prompt: `[分镜编号]：9-2D｜今天之内找回来
时长：约 10s｜镜头数：3 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一正厅。第一句绿梅。厅里静下来不要空镜，立刻接下句。${LOOK_XFM}${LOOK_LM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·也没人管 / 近景】
【85mm｜绿梅跪着小声｜常速硬切｜焦点锁绿梅】
【音效】她声音更小。
绿梅（小声）：“她平时……也没人管。”

【镜头2·去码头问 / 近景】
【85mm｜许非墨把行装一推｜常速硬切｜焦点锁他】
【音效】行装推桌。
许非墨（男声）：“去码头问。”

【镜头3·今天之内 / 近景收尾】
【85mm｜他下令｜常速定机｜焦点锁他】
【音效】他甩袖。
许非墨（男声，硬）：“去渡口问。今天之内，给我找回来。”

[镜头语言]
也没人管 → 去码头问 → 今天之内。

${STYLE}`,
  },
  {
    code: '9-3A', duration: 12,
    assets: ['xfm', 'sui', 'hallNight'],
    voices: ['suiVoice', 'xfmVoice'],
    title: '上了去曲州的船',
    prompt: `[分镜编号]：9-3A｜上了去曲州的船
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
许家正厅，天已经黑，油灯。第一帧随从快步进门同时开口，许非墨坐着官服没换。不许空坐空厅起幅。@音频1是随从，第一句必须随从先开口。@音频2是许非墨。${LOOK_XFM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·问着了 / 中近景】
【50mm｜随从快步进来，脸色发白｜常速硬切｜焦点锁随从】
【音效】急步，门。
随从（男声，发白）：“大人，问着了。”

【镜头2·人在哪 / 近景】
【85mm｜许非墨起身｜常速硬切｜焦点锁他】
【音效】椅一响。
许非墨（起身，男声）：“人在哪？”

【镜头3·去曲州的船 / 近景】
【85mm｜随从低头｜常速硬切｜焦点锁随从】
【音效】他低头。
随从（低头，男声）：“渡口的人说，祝姑娘昨天上了一艘去曲州的船。”

【镜头4·曲州 / 近景收尾】
【85mm｜许非墨站在原地，低声｜常速定机｜焦点锁他】
【音效】灯芯一爆。
许非墨（低声，男声）：“曲州？”

[镜头语言]
问着了 → 人在哪 → 去曲州的船 → 曲州。

${STYLE}`,
  },
  {
    code: '9-3B', duration: 12,
    assets: ['xfm', 'sui', 'hallNight'],
    voices: ['suiVoice', 'xfmVoice'],
    title: '要去找夫君了',
    prompt: `[分镜编号]：9-3B｜要去找夫君了
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一夜厅。@音频1是随从，第一句必须随从先开口。@音频2是许非墨。${LOOK_XFM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·她还在笑 / 近景】
【85mm｜随从｜常速硬切｜焦点锁随从】
【音效】灯。
随从（应，男声）：“渡口的船夫说，她还在笑。”

【镜头2·笑什么 / 近景】
【85mm｜许非墨一愣｜常速硬切｜焦点锁他】
【音效】停半拍。
许非墨（一愣，男声）：“笑什么？”

【镜头3·找夫君 / 近景】
【85mm｜随从｜常速硬切｜焦点锁随从】
【音效】他不敢看。
随从（男声）：“说她‘要去找夫君了’。”

【镜头4·曲州多远 / 近景收尾】
【85mm｜许非墨低声｜常速定机｜焦点锁他】
【音效】他嗓子发紧。
许非墨（低声，男声）：“曲州多远？”

[镜头语言]
她还在笑 → 笑什么 → 找夫君 → 曲州多远。

${STYLE}`,
  },
  {
    code: '9-3C', duration: 12,
    assets: ['xfm', 'sui', 'hallNight'],
    voices: ['suiVoice', 'xfmVoice'],
    title: '那就五天',
    prompt: `[分镜编号]：9-3C｜那就五天
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一夜厅。@音频1是随从，第一句必须随从先开口。@音频2是许非墨。${LOOK_XFM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·水路三天 / 近景】
【85mm｜随从｜常速硬切｜焦点锁随从】
【音效】灯。
随从（男声）：“水路三天。”

【镜头2·走陆路 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁他】
【音效】他转身。
许非墨（男声，短）：“备马，走陆路。”

【镜头3·陆路五天 / 近景】
【85mm｜随从惊｜常速硬切｜焦点锁随从】
【音效】他上前。
随从（惊，男声）：“大人，陆路要五天。”

【镜头4·那就五天 / 近景收尾】
【85mm｜许非墨｜常速定机｜焦点锁他】
【音效】很静。
许非墨（男声，硬）：“那就五天。”

[镜头语言]
水路三天 → 走陆路 → 陆路五天 → 那就五天。

${STYLE}`,
  },
  {
    code: '9-3D', duration: 12,
    assets: ['xfm', 'sui', 'hallNight'],
    voices: ['suiVoice', 'xfmVoice'],
    title: '娶的是哪家的姑娘',
    prompt: `[分镜编号]：9-3D｜娶的是哪家的姑娘
时长：约 12s｜镜头数：3 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一夜厅。@音频1是随从，第一句必须随从先开口。@音频2是许非墨。钩子必须听清抓住衣领那句。抬头不要单独空镜。${LOOK_XFM}${LOOK_SUI}

[人物、动作与台词]
【镜头1·徐大人 / 近景】
【85mm｜随从小心｜常速硬切｜焦点锁随从】
【音效】他放轻。
随从（小心，男声）：“大人，曲州那位徐大人……”

【镜头2·正要办喜事 / 近景】
【85mm｜随从｜常速定机｜焦点锁随从】
【音效】灯芯。
随从（男声）：“听说这几日正要办喜事。”

【镜头3·哪家的姑娘 / 中近景收尾】
【50mm｜许非墨猛地抬头，一把抓住随从衣领｜常速硬切｜焦点锁抓住的手再锁许非墨嘴】
【音效】抓衣领，钩子必须听清。
许非墨（抓住衣领，男声，每个字都清楚）：“徐大人的喜事，娶的是哪家的姑娘？”

[镜头语言]
徐大人 → 正要办喜事 → 哪家的姑娘。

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

const submitted = FORCE ? [] : loadSubmitted()
const doneCodes = new Set(submitted.map((s) => s.code))
console.log('force', FORCE)
console.log('already', submitted.map((s) => s.code + '#' + s.id).join(' ') || '(none)')

for (const shot of SHOTS) {
  if (!FORCE && doneCodes.has(shot.code)) {
    console.log('skip', shot.code, 'already', submitted.find((s) => s.code === shot.code)?.id)
    continue
  }
  const existing = FORCE ? null : existingShotRow(shot.code)
  if (existing && ['pending', 'processing', 'queued', 'completed'].includes(String(existing.status || '').toLowerCase())) {
    submitted.push({
      code: shot.code, title: shot.title, id: existing.id, status: existing.status,
      provider: existing.provider, model: existing.model, resolution: existing.resolution,
      aspect_ratio: existing.aspect_ratio, duration: existing.duration, reused: true,
    })
    doneCodes.add(shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', submitted }, null, 2))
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
    episode_id: ep.id,
    episode_number: 9,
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
    aspect_ratio: row.aspect_ratio, duration: row.duration,
    config_id: row.config_id, prompt_len: body.prompt.length,
    credit_cost: row.credit_cost ?? row.credits_charged ?? null,
    refs: [...shot.assets, ...shot.voices].map((k) => LABELS[k]),
  })
  doneCodes.add(shot.code)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', submitted }, null, 2))
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length)
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true, drama_id: DRAMA_ID, episode_id: ep.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL, resolution: RESOLUTION, aspect_ratio: ASPECT,
  hei: HEI_PATH, failover: 'spark_hub', submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status + '/' + s.provider).join(' '))
