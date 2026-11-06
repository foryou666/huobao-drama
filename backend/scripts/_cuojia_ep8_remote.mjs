/**
 * 《错嫁有喜》第8集 补衣。
 * 画风跟主角参考图走，不另锁风格；配角不挂人脸立绘，避免配角出真人脸。
 * 通道4 积分不够由后端切通道10新。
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
const OUT = process.env.CUOJIA_EP8_OUT || path.join(APP, 'data/tmp/cuojia-ep8-jobs.json')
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
if (!drama) throw new Error('drama 44 不存在')
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=8 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第8集不存在')
console.log('drama', drama.id, drama.title, 'episode', ep.id, ep.title)

const EP8_SCRIPT = `第8集 补衣
【场景 1】内. 洞房 · 白日　出场：祝小萤、红雪
△ 小萤比着自己的胳膊，在布上画了一道线。
红雪（探头看）："夫人，您这是……"
祝小萤（认真地）："小萤猜他比小萤高这么多。"
△ 她把两只手举得老高。
红雪（想笑又不敢）："夫人，高了。"
红雪（忍不住）："夫人，您怎么这么高兴？"
祝小萤（认真地）："小萤有用处了呀。"
祝小萤（放下手）："那……这么多？"
红雪（小声）："奴婢也没见过大人站着。"
祝小萤（不灰心）："不要紧。"
祝小萤（低头继续画）："做大了可以改。"
红雪："改不了的，夫人。"
祝小萤（认真地）："小萤手巧。"
祝小萤（补一句）："小萤什么都能改。"
红雪（看着布）："夫人，您怎么先在角上画萤火虫？"
祝小萤（认真地）："先画这个。"
祝小萤："这样小萤就不会忘。"
红雪："忘什么？"
祝小萤（小声）："忘了小萤在给他做衣裳。"
红雪（小声）："夫人，这衣裳大人知道吗？"
祝小萤（摇头）："不知道。"
祝小萤（认真地）："知道了就不好玩了。"
△ 她在布角上，画了两只很小的萤火虫。
【场景 2】内. 洞房 · 夜　出场：祝小萤
△ 灯芯挑得很亮。小萤趴在桌上，一针一针地缝。
△ 桌上散着几件男子的旧衣，袖口磨破了，领子松了线。
祝小萤（一边缝一边说）："这件破了。"
祝小萤（换一件）："这件也破了。"
祝小萤（小声）："怎么都没人给他缝呀。"
祝小萤（认真地）："以后有人缝了。"
△ 针脚一行一行往下走，走得很齐。
祝小萤（小声）："他穿这件，一定好看。"
△ 她又低下头，在袖口内侧绣上两只小小的萤火虫。
祝小萤（一边绣一边念）："一只，两只。"
祝小萤："一颗给你们，一颗给小萤。"
祝小萤（自言自语）："袖口要缝厚一点。"
祝小萤："他写字要用袖子的。"
祝小萤（自言自语）："他要是嫌针脚丑……"
祝小萤（认真地）："小萤就再缝一遍。"
△ 她想一想，把领子拆了，重新配了一块软布。
祝小萤（认真地）："这块软，不磨脖子。"
祝小萤（一边缝一边小声）："这一件，是上朝穿的。"
祝小萤（换一件）："这一件，是在书房穿的。"
祝小萤（认真地）："这一件小萤不知道。"
祝小萤："那就都缝好。"
△ 天蒙蒙亮，她抱着那摞衣服趴着睡着了。
祝小萤（说着梦话）："这件……这件缝好了。"
【场景 3】内. 洞房 · 清晨　出场：祝小萤、徐风清（背影）
△ 门被轻轻推开。一个人影站在门口，逆着晨光。
△ 他慢慢走到桌边，看着趴在衣服上睡着的小萤。
△ 他拿起桌上另一件补好的衣裳。
△ 袖口内侧，是两只小小的萤火虫。
△ 他的手指在那两只萤火虫上，停了一下。
△ 他伸手，把滑落的被子往她肩上掖了掖。
△ 他的手停了一下，很轻地摸了摸她的头。
△ 他没有出声，转身出门。
△ 门被轻轻掩上。门后，是他压低了的声音。
钩子：他对门外的人说："祖母明日下午到。……不要让祖母为难了她。"
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP8_SCRIPT, EP8_SCRIPT, '第8集 补衣', now, ep.id)
console.log('updated ep8 script', EP8_SCRIPT.length)

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickCostume(name) {
  const row = db.prepare('SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type=\'costume\' AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('costume missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function tryCostume(name) {
  const row = db.prepare('SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type=\'costume\' AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function tryProp(name) {
  const row = db.prepare('SELECT id, name, image_url, local_path, reference_images FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1').get(DRAMA_ID, name)
  if (!row) return null
  let url = urlOf(row)
  if (!url && row.reference_images) {
    try {
      const refs = JSON.parse(row.reference_images)
      const first = Array.isArray(refs) ? refs[0] : null
      url = urlOf({ url: first?.url, local_path: first?.url })
    } catch {}
  }
  if (!url) return null
  return { ...row, url }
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

const FORCE = process.env.CUOJIA_FORCE === '1'
const xyVeil = tryCostume('祝小萤·红盖头三维动画') || tryCostume('祝小萤·红盖头罩脸')
const hx3d = tryCostume('红雪·三维动画')
const xf3d = tryCostume('徐风清·三维动画')
const veilOn = tryProp('红盖头罩脸')
if (!xyVeil) throw new Error('缺少祝小萤·红盖头三维动画')
if (!veilOn) throw new Error('缺少道具 红盖头罩脸')
if (!hx3d) throw new Error('缺少红雪·三维动画')
if (!xf3d) throw new Error('缺少徐风清·三维动画')
console.log('force', FORCE)

const ASSETS = {
  veilOn,
  xyVeil,
  hx3d,
  xf3d,
  veil: pickProp('红盖头'),
  roomDay: pickScene('洞房', '白日'),
  roomNight: pickScene('徐家内室', '夜'),
  basket: pickProp('竹编针线笸箩'),
  robe: pickProp('男士青衣'),
  mended: pickProp('补好的衣裳'),
  xyVoice: pickVoice('祝小萤的声音'),
}

const LABELS = {
  veilOn: '红盖头罩脸（三维动画道具戴法：从头顶罩过下巴垂到肩）',
  xyVeil: '祝小萤三维动画角色（大红嫁衣，红盖头罩脸；成片必须跟这张三维动画同一套画风，禁止把她画成真人）',
  hx3d: '红雪三维动画角色（丫鬟，与祝小萤同一套三维动画画风，禁止红雪变成真人脸）',
  xf3d: '徐风清三维动画角色（知府常服；成片必须跟这张三维动画同一套画风，禁止画成真人，禁止换成许非墨）',
  veil: '红盖头布料花纹',
  roomDay: '洞房·白日',
  roomNight: '徐家洞房内室·夜',
  basket: '竹编针线笸箩',
  robe: '男子旧衣待补',
  mended: '补好的衣裳，袖口内侧两只小萤火虫',
  xyVoice: '祝小萤的声音',
}

const CHAR_KEYS = new Set(['xyVeil', 'hx3d', 'xf3d'])
const VEIL_KEYS = new Set(['veilOn', 'veil'])
const SCENE_KEYS = new Set(['roomDay', 'roomNight'])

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
    let extra
    if (SCENE_KEYS.has(key)) extra = '（场景锁定，只用空间陈设与建筑，不要把设定图画幅带进成片）'
    else if (CHAR_KEYS.has(key)) extra = '（人物画风与盖头戴法锁定。成片必须跟这张参考图同一套画风，红盖头必须像图里一样罩住脸；禁止把白底四视图、全身三视图格子带进成片）'
    else if (VEIL_KEYS.has(key)) extra = '（红盖头道具锁定。成片里盖头必须保持这种穿戴：从头顶罩过下巴垂到肩，禁止掀开、禁止掉落、禁止只剩一块红布搭在肩上）'
    else extra = '（道具参考，白底图只取物件本身）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
  const auds = voiceKeys.map((key, i) => `@音频${i + 1}是${LABELS[key]}。`).join('')
  return `${imgs}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${auds}`
}

const VEIL = `【盖头铁律】祝小萤从头到尾大红金绣嫁衣 + 红盖头罩脸。盖头必须从头顶罩过额头、眼睛、鼻子、下巴，下沿垂到肩，金穗垂着，跟红盖头道具图同一戴法。禁止掀到脑后，禁止滑到肩后，禁止露出整张脸，禁止只蒙眼睛下面。透过薄纱只能隐约看见嘴在动。禁止变回藕粉旧裙，禁止鹅黄。`
const LOOK_XY = `祝小萤必须跟罩盖头参考图同一人同一套嫁衣：十八岁，双丫髻被盖头罩住。红盖头始终罩脸。`
const LOOK_HX = `红雪：十九岁徐家丫鬟，清秀护主，黑发双丫髻粉花钗，豆沙红交领短袄，米灰布围裙，深色长裙。不是祝小萤，不是喜娘。画风必须跟祝小萤参考图同一套，禁止红雪变成真人实拍脸。`
const LOOK_XF = `徐风清只出背影：二十八岁知府，深青织金圆领常服，青玉带，黑色官靴。不是许非墨。不要正面大脸特写。画风跟祝小萤参考图同一套。必须男声。`

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼、禁止兽瞳。眼睛必须是正常人眼（深棕或黑色瞳孔，只有自然高光，绝不发光）。

[画风]
成片画风严格跟随参考图，不要另外改风格。
配角必须与参考图中祝小萤同一套画风，禁止配角出现真人脸、禁止配角变成实拍演员。
竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头。每个镜头必须有台词，或在0.4秒内立刻接上台词。
念白里只说洛子、同心洛子。徐风清和许非墨必须是两张不同的脸。禁止任何人眼睛闪金光。

[光影氛围]
洞房白日：窗纸透进柔日光，暖，布料颜色清楚。洞房夜：灯芯挑亮，红帐暖，禁止恐怖片打光。清晨：逆光门影，不要把阳光打进瞳孔变成金光。

[强制情绪·不准平]
禁止播音腔，禁止所有人同一音量同一语速，禁止面无表情念词，禁止闭嘴配音。
每句必须有明显情绪起伏：音量、气口、尾音、眉毛眼睛嘴巴一起动。
祝小萤：认真、小声却清楚，高兴时声音拔高发甜；量衣时把两手举老高；绣萤火虫时像念口诀。不要把认真写成眼睛发光。
红雪：想笑又不敢，护主，小声劝。禁止红雪用祝小萤的声音。
徐风清：门外压低男声，短、稳。禁止用女声。禁止换成许非墨。
口型必须对准正在说的那一句。有@音频时说话音色必须跟着对应@音频，禁止换声。一句一镜，禁止同一镜头里两个人抢着说。

[强制音效·不准静]
每镜必须有强烈环境音效，禁止静音、禁止只有干人声。
白日：窗纸雀叫、布料铺开、尺子画线、针线穿布。
夜：灯芯爆、针脚齐走、拆线、布料换件。
清晨：门轴极轻、衣裳提起、掖被布料、门外压低的男声。
对白时音效让到人声后面，但不能消失。

[盖头铁律]
祝小萤红盖头必须跟道具图同一戴法：从头顶罩过下巴垂到肩，金穗垂着，每一帧都在。禁止掀开、禁止滑落、禁止露整张脸。透过薄纱只能隐约看见嘴型。徐风清只出背影，不叫醒她，不揭盖头。禁止任何人眼睛闪金光。`

const SHOTS = [
  {
    code: '8-1A', duration: 15,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomDay', 'robe', 'basket'],
    voices: [],
    title: '猜他高这么多',
    prompt: `[分镜编号]：8-1A｜猜他高这么多
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏

[场景空间]
日，内景，洞房。桌上铺着布。第一帧祝小萤比着自己的胳膊在布上画线，红雪探头看。不许空屋起幅。${VEIL}
${LOOK_XY}${LOOK_HX}
第一句必须红雪先开口。红雪禁止真人脸，画风跟祝小萤参考图走。

[人物、动作与台词]
【镜头1·您这是 / 近景】
【85mm｜红雪探头看布｜常速硬切｜焦点锁红雪】
【音效】尺子在布上轻轻一响。
红雪（探头看，疑惑）：“夫人，您这是……”

【镜头2·高这么多 / 近景】
【85mm｜盖头底下祝小萤认真，比着胳膊｜常速硬切｜焦点锁她】
【音效】画线。
祝小萤（认真地）：“小萤猜他比小萤高这么多。”

【镜头3·举老高 / 中近景】
【50mm｜她把两只手举得老高｜常速定机｜焦点锁举起的手再锁盖头】
【音效】袖缎一扬。
两手举得老高。立刻接下句。

【镜头4·高了 / 近景收尾】
【85mm｜红雪想笑又不敢｜常速硬切｜焦点锁红雪】
【音效】她把笑憋回去。
红雪（想笑又不敢）：“夫人，高了。”

[镜头语言]
您这是 → 高这么多 → 举老高 → 高了。

${STYLE}`,
  },
  {
    code: '8-1B', duration: 12,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomDay', 'robe'],
    voices: ['xyVoice'],
    title: '小萤有用处了',
    prompt: `[分镜编号]：8-1B｜小萤有用处了
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏

[场景空间]
同一洞房白日。@音频1是祝小萤。红雪下一句先到，随即祝小萤答。${VEIL}
${LOOK_XY}${LOOK_HX}
红雪禁止真人脸。

[人物、动作与台词]
【镜头1·怎么这么高兴 / 近景】
【85mm｜红雪忍不住｜常速硬切｜焦点锁红雪】
【音效】窗纸雀叫。
红雪（忍不住）：“夫人，您怎么这么高兴？”

【镜头2·有用处了 / 近景】
【85mm｜盖头底下祝小萤认真，声音发甜｜常速硬切｜焦点锁她】
【音效】她把腰挺直。
祝小萤（认真地，甜）：“小萤有用处了呀。”

【镜头3·这么多 / 近景】
【85mm｜她放下手，又比一个矮一点的高度｜常速硬切｜焦点锁手】
【音效】手放下，布料一响。
祝小萤（放下手，认真）：“那……这么多？”

【镜头4·没见过站着 / 近景收尾】
【85mm｜红雪小声｜常速定机｜焦点锁红雪】
【音效】她凑近一点。
红雪（小声）：“奴婢也没见过大人站着。”

[镜头语言]
怎么这么高兴 → 有用处了 → 这么多 → 没见过站着。

${STYLE}`,
  },
  {
    code: '8-1C', duration: 12,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomDay', 'robe', 'basket'],
    voices: ['xyVoice'],
    title: '做大了可以改',
    prompt: `[分镜编号]：8-1C｜做大了可以改
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏

[场景空间]
同一洞房。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}${LOOK_HX}
红雪禁止真人脸。

[人物、动作与台词]
【镜头1·不要紧 / 近景】
【85mm｜盖头底下祝小萤不灰心｜常速硬切｜焦点锁她】
【音效】她点一下头，盖头轻轻晃。
祝小萤（不灰心）：“不要紧。”

【镜头2·可以改 / 近景】
【85mm｜她低头继续在布上画｜常速定机｜焦点锁手再锁嘴】
【音效】尺子画线。
祝小萤（低头继续画）：“做大了可以改。”

【镜头3·改不了 / 近景】
【85mm｜红雪｜常速硬切｜焦点锁红雪】
【音效】她吸一口气。
红雪：“改不了的，夫人。”

【镜头4·什么都能改 / 近景收尾】
【85mm｜祝小萤认真补一句｜常速硬切｜焦点锁她】
【音效】针线笸箩轻轻一碰。
祝小萤（认真地）：“小萤手巧。小萤什么都能改。”

[镜头语言]
不要紧 → 可以改 → 改不了 → 什么都能改。

${STYLE}`,
  },
  {
    code: '8-1D', duration: 15,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomDay', 'robe'],
    voices: [],
    title: '先画萤火虫',
    prompt: `[分镜编号]：8-1D｜先画萤火虫
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏

[场景空间]
同一洞房。第一句必须红雪先开口。红雪禁止真人脸，画风跟参考图走。${VEIL}
${LOOK_XY}${LOOK_HX}

[人物、动作与台词]
【镜头1·画萤火虫 / 近景】
【85mm｜红雪看着布角｜常速硬切｜焦点锁红雪】
【音效】她指布角。
红雪（看着布）：“夫人，您怎么先在角上画萤火虫？”

【镜头2·先画这个 / 近景】
【85mm｜祝小萤认真｜常速硬切｜焦点锁她】
【音效】笔在布上轻轻一点。
祝小萤（认真地）：“先画这个。”

【镜头3·就不会忘 / 近景】
【85mm｜她补一句｜常速定机｜焦点锁盖头下的嘴】
【音效】布料。
祝小萤：“这样小萤就不会忘。”

【镜头4·忘什么 / 近景】
【85mm｜红雪｜常速硬切｜焦点锁红雪】
【音效】停半拍。
红雪：“忘什么？”

【镜头5·给他做衣裳 / 近景收尾】
【85mm｜盖头底下祝小萤小声｜常速定机｜焦点锁她】
【音效】她把声音放得很轻。
祝小萤（小声）：“忘了小萤在给他做衣裳。”

[镜头语言]
画萤火虫 → 先画这个 → 就不会忘 → 忘什么 → 给他做衣裳。

${STYLE}`,
  },
  {
    code: '8-1E', duration: 10,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomDay', 'robe'],
    voices: [],
    title: '知道了就不好玩了',
    prompt: `[分镜编号]：8-1E｜知道了就不好玩了
时长：约 10s｜镜头数：3 个｜画幅：9:16 竖屏

[场景空间]
同一洞房。第一句红雪。红雪禁止真人脸。${VEIL}
${LOOK_XY}${LOOK_HX}

[人物、动作与台词]
【镜头1·大人知道吗 / 近景】
【85mm｜红雪小声｜常速硬切｜焦点锁红雪】
【音效】她压低声音。
红雪（小声）：“夫人，这衣裳大人知道吗？”

【镜头2·不知道 / 近景】
【85mm｜祝小萤摇头｜常速硬切｜焦点锁她】
【音效】盖头一晃。
祝小萤（摇头）：“不知道。”

【镜头3·不好玩了 / 近景收尾】
【85mm｜她认真，在布角画两只很小的萤火虫｜常速定机｜焦点锁布角再锁嘴】
【音效】笔尖两下。
祝小萤（认真地，甜）：“知道了就不好玩了。”

[镜头语言]
大人知道吗 → 不知道 → 不好玩了。

${STYLE}`,
  },
  {
    code: '8-2A', duration: 15,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomNight', 'robe', 'basket'],
    voices: ['xyVoice'],
    title: '怎么都没人缝呀',
    prompt: `[分镜编号]：8-2A｜怎么都没人缝呀
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏

[场景空间]
夜，洞房。灯芯挑得很亮。第一帧祝小萤趴在桌上，一针一针地缝。桌上散着几件男子旧衣，袖口磨破，领子松了线。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}

[人物、动作与台词]
【镜头1·这件破了 / 近景】
【85mm｜她一边缝一边说｜常速硬切｜焦点锁手再锁嘴】
【音效】针穿过布，灯芯轻轻一爆。
祝小萤（一边缝一边说）：“这件破了。”

【镜头2·这件也破了 / 近景】
【85mm｜她换一件｜常速硬切｜焦点锁换衣再锁她】
【音效】旧衣放下，又拿起一件。
祝小萤（换一件）：“这件也破了。”

【镜头3·没人缝 / 近景】
【85mm｜盖头底下她小声｜常速定机｜焦点锁她】
【音效】针停半拍。
祝小萤（小声）：“怎么都没人给他缝呀。”

【镜头4·以后有人缝了 / 近景收尾】
【85mm｜她认真，针又动起来｜常速定机｜焦点锁她】
【音效】针脚继续走。
祝小萤（认真地）：“以后有人缝了。”

[镜头语言]
这件破了 → 这件也破了 → 没人缝 → 以后有人缝了。

${STYLE}`,
  },
  {
    code: '8-2B', duration: 12,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomNight', 'robe'],
    voices: ['xyVoice'],
    title: '一只两只',
    prompt: `[分镜编号]：8-2B｜一只两只
时长：约 12s｜镜头数：3 个｜画幅：9:16 竖屏

[场景空间]
同一洞房夜。针脚一行一行走得很齐。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}

[人物、动作与台词]
【镜头1·一定好看 / 近景】
【85mm｜她小声，针脚很齐｜常速硬切｜焦点锁针脚再锁她】
【音效】针脚齐走。
祝小萤（小声，甜）：“他穿这件，一定好看。”

【镜头2·一只两只 / 特写】
【100mm｜她低下头，在袖口内侧绣两只小小的萤火虫｜常速硬切｜焦点锁袖口内侧】
【音效】细针绣花。
祝小萤（一边绣一边念）：“一只，两只。”

【镜头3·一颗给小萤 / 近景收尾】
【85mm｜盖头底下她念｜常速定机｜焦点锁她】
【音效】灯芯。
祝小萤：“一颗给你们，一颗给小萤。”

[镜头语言]
一定好看 → 一只两只 → 一颗给小萤。

${STYLE}`,
  },
  {
    code: '8-2C', duration: 15,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomNight', 'robe', 'basket'],
    voices: ['xyVoice'],
    title: '再缝一遍',
    prompt: `[分镜编号]：8-2C｜再缝一遍
时长：约 14-15s｜镜头数：4 个｜画幅：9:16 竖屏

[场景空间]
同一洞房夜。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}

[人物、动作与台词]
【镜头1·袖口要缝厚 / 近景】
【85mm｜她自言自语，缝袖口｜常速硬切｜焦点锁袖口】
【音效】厚针脚。
祝小萤（自言自语）：“袖口要缝厚一点。”

【镜头2·写字要用袖子 / 近景】
【85mm｜她补一句｜常速定机｜焦点锁她】
【音效】针。
祝小萤：“他写字要用袖子的。”

【镜头3·嫌针脚丑 / 近景】
【85mm｜她顿一下｜常速硬切｜焦点锁她】
【音效】针停。
祝小萤（自言自语，小声）：“他要是嫌针脚丑……”

【镜头4·再缝一遍 / 近景收尾】
【85mm｜她认真，针又走｜常速定机｜焦点锁她】
【音效】针重新走得很齐。
祝小萤（认真地）：“小萤就再缝一遍。”

[镜头语言]
袖口要缝厚 → 写字要用袖子 → 嫌针脚丑 → 再缝一遍。

${STYLE}`,
  },
  {
    code: '8-2D', duration: 15,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomNight', 'robe', 'mended'],
    voices: ['xyVoice'],
    title: '上朝穿的·都缝好',
    prompt: `[分镜编号]：8-2D｜上朝穿的·都缝好
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏

[场景空间]
同一洞房夜。她把领子拆了，重新配一块软布。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}
${LOOK_XY}

[人物、动作与台词]
【镜头1·不磨脖子 / 近景】
【85mm｜她配软布｜常速硬切｜焦点锁领口】
【音效】拆线，软布贴上。
祝小萤（认真地）：“这块软，不磨脖子。”

【镜头2·上朝穿的 / 近景】
【85mm｜她一边缝一边小声｜常速硬切｜焦点锁她】
【音效】针。
祝小萤（一边缝一边小声）：“这一件，是上朝穿的。”

【镜头3·书房穿的 / 近景】
【85mm｜她换一件｜常速硬切｜焦点锁换衣】
【音效】衣裳换件。
祝小萤（换一件）：“这一件，是在书房穿的。”

【镜头4·这一件不知道 / 近景】
【85mm｜她认真看着第三件｜常速定机｜焦点锁她】
【音效】停半拍。
祝小萤（认真地）：“这一件小萤不知道。”

【镜头5·都缝好 / 近景收尾】
【85mm｜她点头继续缝｜常速定机｜焦点锁她】
【音效】针又走。
祝小萤：“那就都缝好。”

[镜头语言]
不磨脖子 → 上朝穿的 → 书房穿的 → 不知道 → 都缝好。

${STYLE}`,
  },
  {
    code: '8-2E', duration: 8,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomNight', 'mended'],
    voices: ['xyVoice'],
    title: '这件缝好了',
    prompt: `[分镜编号]：8-2E｜这件缝好了
时长：约 8s｜镜头数：2 个｜画幅：9:16 竖屏

[场景空间]
天蒙蒙亮。她抱着那摞衣服趴着睡着了。@音频1是祝小萤。第一句是梦话。${VEIL}
${LOOK_XY}

[人物、动作与台词]
【镜头1·睡着了 / 中近景】
【50mm｜她趴在衣服上睡着，盖头还罩着｜常速硬切｜焦点锁她】
【音效】窗外极轻的雀叫，灯芯将尽。
她睡着了。立刻接下句。

【镜头2·梦话 / 近景收尾】
【85mm｜盖头底下嘴轻轻动｜常速定机｜焦点锁嘴】
【音效】梦话很轻，呼吸均匀。
祝小萤（说着梦话，轻）：“这件……这件缝好了。”

[镜头语言]
睡着了 → 梦话。

${STYLE}`,
  },
  {
    code: '8-3A', duration: 20,
    assets: ['veilOn', 'xyVeil', 'veil', 'roomDay', 'mended'],
    voices: [],
    title: '不要让祖母为难了她',
    prompt: `[分镜编号]：8-3A｜不要让祖母为难了她
时长：约 18-20s｜镜头数：4 个｜画幅：9:16 竖屏

[场景空间]
清晨，洞房。第一帧门被轻轻推开，一个人影站在门口，逆着晨光，只见背影。桌上趴着睡着的祝小萤，盖头还罩着，怀里是补好的衣裳。不许空镜逛房间。${VEIL}
${LOOK_XY}${LOOK_XF}
徐风清只出背影，不要正面大脸，不要揭盖头，不要叫醒她。钩子必须听清他门外那句。禁止用女声，禁止换成许非墨。

[人物、动作与台词]
【镜头1·逆光背影 / 中景】
【35mm｜门轻轻推开，徐风清背影逆着晨光站在门口｜常速硬切｜焦点锁背影】
【音效】门轴极轻。
他走进来。立刻接下个动作。

【镜头2·袖口萤火虫 / 近景】
【85mm｜他慢慢走到桌边，看着睡着的小萤，拿起另一件补好的衣裳，袖口内侧两只小小的萤火虫，手指停在那两只萤火虫上｜常速轻推｜焦点锁袖口萤火虫再锁他的手】
【音效】衣裳提起，极静。
手指停了一下。立刻接下个动作。

【镜头3·掖被摸头 / 近景】
【85mm｜他伸手把滑落的被子往她肩上掖了掖，手停一下，很轻地摸了摸她的头，没有出声，转身出门｜常速定机｜焦点锁掖被的手，不要拍他正面脸】
【音效】掖被布料，脚步轻。
他不出声。立刻接下句。

【镜头4·门外 / 中近景收尾】
【50mm｜门被轻轻掩上，门后是他压低了的男声｜常速硬切｜焦点锁门缝】
【音效】门轻轻合上，钩子必须听清。
徐风清（门外，压低，男声，每个字都清楚）：“祖母明日下午到。不要让祖母为难了她。”

[镜头语言]
逆光背影 → 袖口萤火虫 → 掖被摸头 → 门外嘱咐。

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

const submitted = loadSubmitted()
const doneCodes = new Set(submitted.map((s) => s.code))
console.log('already', submitted.map((s) => s.code + '#' + s.id).join(' ') || '(none)')

for (const shot of SHOTS) {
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
    episode_number: 8,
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
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', hei: true, submitted }, null, 2))
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length, 'credits', row.credit_cost || row.credits || '')
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true, drama_id: DRAMA_ID, episode_id: ep.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL, resolution: RESOLUTION, aspect_ratio: ASPECT,
  hei: HEI_PATH, failover: 'spark_hub', submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status + '/' + s.provider).join(' '))
