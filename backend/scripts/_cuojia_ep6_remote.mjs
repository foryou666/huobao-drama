/**
 * 《错嫁有喜》第6集：admin + 通道4 Seedance 2.5 480p 9:16。
 * 替嫁红嫁衣 + 盖头不揭；强音效热闹；hei.mp4 打 7 折。
 * 通道4 当前即梦号积分不够时由后端切通道10新，不换其他通道4账号。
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
const OUT = process.env.CUOJIA_EP6_OUT || path.join(APP, 'data/tmp/cuojia-ep6-jobs.json')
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
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=6 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第6集不存在')
console.log('drama', drama.id, drama.title, 'episode', ep.id, ep.title)

const EP6_SCRIPT = `第6集 拜堂
【场景 1】外. 曲州街头 · 白日　出场：祝小萤、媒婆、围观妇人
△ 花轿猛地一颠。盖头底下，小萤一把扶住轿壁。
围观妇人："徐大人娶妻，怎么连个娘家人也没有？"
媒婆（赔笑）："崔家在乡下，路远。"
围观妇人："可我听说，崔家前儿个还逃了个姑娘——"
媒婆（赶紧打断）："吉时！吉时到了！"
△ 盖头底下，小萤的手一直按在膝上。
祝小萤（小声）："许非墨，小萤来了。"
祝小萤（又小声）："这次没人嫌小萤麻烦了。"
祝小萤（小声）："外面的姐姐，还有多远呀？"
媒婆（掀帘）："快了快了，姑娘坐好。"
△ 轿子一顿，落地了。
【场景 2】内. 徐家正堂 · 白日　出场：祝小萤、徐风清、礼官、族老、满堂宾客
△ 跨火盆。拜天地。红绸另一端，那只手稳稳扶着她。
礼官（高唱）："礼成——"
族老（沉声）："大人，这门亲事是老太爷定下的。"
族老："可这姑娘，连崔家的面都没露过……"
徐风清（打断）："盖头没揭，谁都别多话。"
△ 满堂宾客安静下来。
△ 盖头底下，小萤偷偷笑了。
祝小萤（凑近红绸那头，小声）："许非墨，小萤来啦。"
△ 红绸那头的手，停了一下。
徐风清（隔着盖头，低声）："……嗯。"
祝小萤（把那只手攥得更紧）："小萤走了一路，都没敢睡。"
族老（还要开口）："大人，今日宾客都在——"
徐风清（侧头）："族老，礼已成了。"
族老（语塞）："……是。"
祝小萤（小声）："他们是不是不喜欢小萤呀。"
徐风清（隔着盖头，顿了一下）："没有。"
祝小萤（放心了）："那就好。"
△ 满堂掌声里，她攥着那只手，攥得很紧。
【场景 3】内. 徐家正堂廊下 · 白日　出场：祝小萤、徐风清、管家
△ 管家快步过来，凑到新郎耳边。
管家（低声）："大人，坝口决堤了。"
△ 那只扶着小萤的手，松开了。
祝小萤（小声）："夫君？"
△ 她偷偷掀了下盖头的一角。一双黑色的靴子停在面前。
祝小萤（认真地）："许非墨，你怎么不说话呀。"
徐风清（顿了一下）："……在忙。"
祝小萤："那你忙。小萤不吵你。"
祝小萤（补一句）："小萤在屋里等你。"
徐风清（顿了一下）："对不住了。夫人先睡，不必等我。"
祝小萤（大声）："没关系呀！今天没关系，明天也不要紧！"
△ 那双黑靴停了一下。
徐风清（回头）："好。有夫人等我，我会尽早回来。"
徐风清（低声）："先送夫人回房。"
管家："是。那前头的宾客……"
徐风清："我去说一声。"
管家（急）："大人，坝口那边等不得。"
徐风清（沉声）："我知道。"
△ 她放下盖头，站得笔直。
△ 廊下没有人应，只有前院的酒席声传过来。
祝小萤（贴着盖头，小声）："夫君，你要去多久呀？"
祝小萤（认真地）："小萤会等你回来的。"
△ 管家又补了一句，声音压得更低。
钩子：管家说——"大人，还有件事。崔家那边说，新娘子不对。"
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP6_SCRIPT, EP6_SCRIPT, '第6集 拜堂', now, ep.id)
console.log('updated ep6 script', EP6_SCRIPT.length)

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}
function pickCostume(name) {
  const row = db.prepare(`SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('costume missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickChar(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM characters WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('character missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickScene(location, time) {
  const row = db.prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL AND (? IS NULL OR time=?) LIMIT 1`).get(DRAMA_ID, location, time || null, time || null)
    || db.prepare(`SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, location)
  if (!row || !urlOf(row)) throw new Error('scene missing: ' + location)
  return { ...row, url: urlOf(row) }
}
function pickProp(name) {
  const row = db.prepare(`SELECT id, name, image_url, local_path FROM props WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('prop missing: ' + name)
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare(`SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1`).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('voice missing: ' + name)
  return { ...row, url: urlOf(row) }
}

const ASSETS = {
  street: pickScene('曲州街头迎亲', '白日'),
  hall: pickScene('徐府正堂', '白日'),
  corridor: pickScene('徐府正堂廊下', null),
  xyRed: pickCostume('祝小萤·替嫁红嫁衣'),
  xf: pickCostume('徐风清·知府常服'),
  matchmaker: pickChar('媒婆'),
  woman: pickChar('围观妇人'),
  official: pickChar('礼官'),
  elder: pickChar('族老'),
  steward: pickChar('管家'),
  guests: pickChar('满堂宾客'),
  streetCrowd: pickChar('宗族老和摊主'),
  sedan: pickProp('花轿'),
  veil: pickProp('红盖头'),
  basin: pickProp('跨火盆'),
  xyVoice: pickVoice('祝小萤的声音'),
}

const LABELS = {
  street: '曲州街头迎亲·白日',
  hall: '徐府正堂·白日喜堂',
  corridor: '徐府正堂廊下·白日',
  xyRed: '祝小萤（始终同一张脸同一双丫髻十八岁；大红金绣嫁衣；红盖头罩着脸，透过薄纱能看见嘴和眼睛在动，禁止把盖头掀到脑后露出整张脸，禁止变回藕粉旧裙，禁止鹅黄）',
  xf: '徐风清（清俊沉稳二十八岁知府新郎，深青织金圆领常服，青玉带，黑色官靴；不是许非墨，面容更温润成熟，禁止换成许非墨的脸）',
  matchmaker: '媒婆（市井妇人绛紫袄裙，赔笑精明，不是新娘，不是祝小萤）',
  woman: '围观妇人（绛色短袄花布裙，尖下巴爱看热闹，不是媒婆，不是祝小萤）',
  official: '礼官（红底金边司仪袍，高唱礼成，不是新郎，不是族老）',
  elder: '族老（银白须肃穆长袍，不是礼官，不是徐风清）',
  steward: '管家（五十余岁圆脸花白短须，深褐常服，不是徐风清，不是新郎）',
  guests: '满堂宾客（喜堂观礼群像，只作背景热闹，禁止抢戏，不是新郎新娘）',
  streetCrowd: '街头看热闹的宗族老人与摊主（群像背景，禁止抢戏）',
  sedan: '红绸花轿',
  veil: '红盖头',
  basin: '跨火盆',
  xyVoice: '祝小萤的声音',
}

const CHAR_KEYS = new Set(['xyRed', 'xf', 'matchmaker', 'woman', 'official', 'elder', 'steward', 'guests', 'streetCrowd'])
const SCENE_KEYS = new Set(['street', 'hall', 'corridor'])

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
      ? '（3D场景锁定，只用空间陈设与建筑，不要把设定图画幅带进成片）'
      : CHAR_KEYS.has(key)
        ? '（人物身份锁定，只用左侧正面半身的五官与服装；禁止把白底四视图、全身三视图格子带进成片）'
        : '（道具参考，白底图只取物件本身）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
  const auds = voiceKeys.map((key, i) => `@音频${i + 1}是${LABELS[key]}。`).join('')
  return `${imgs}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。${auds}`
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光、禁止眼神特效、禁止荧光眼、禁止兽瞳。眼睛必须是正常人眼（深棕或黑色瞳孔，只有自然高光，绝不发光）。

[光影氛围]
曲州白日迎亲硬光喜庆，红绸金鼓，喜堂红烛未点也有白日窗光打在红绸上。禁止恐怖片打光。阳光不要打进瞳孔变成金光。

[强制情绪·不准平]
禁止播音腔，禁止所有人同一音量同一语速，禁止面无表情念词，禁止闭嘴配音。
每句必须有明显情绪起伏：音量、气口、尾音、眉毛眼睛嘴巴一起动。
祝小萤：盖头底下认真、小声却清楚，高兴时声音拔高发甜；喊「没关系呀」要大声笑出来。不要把认真写成眼睛发光。
围观妇人：嚼舌根、拖长音、爱看热闹。
媒婆：赔笑发紧，打断时突然拔高盖过闲话。
礼官：高唱洪亮。
族老：沉声不满，被打断后语塞。
徐风清：低沉稳，打断时短而硬，隔着盖头应声极低；「在忙」「我知道」有停顿。禁止用祝小萤的女声。禁止换成许非墨。
管家：压低却急，坝口那句发冲。
口型必须对准正在说的那一句。有@音频时说话音色必须跟着对应@音频，禁止换声。一句一镜，禁止同一镜头里两个人抢着说。

[强制音效·不准静]
每镜必须有强烈环境音效，禁止静音、禁止只有干人声。
街头：唢呐锣鼓、花轿颠簸吱呀、鞭炮远炸、人群起哄「大喜——」「看新娘——」。
喜堂：礼乐一收一放、火盆噼啪、红绸手握的布料声、满堂安静后的咳嗽、礼成掌声。
廊下：前院酒席哄闹远传、脚步急促、盖头一角掀起的布料声。
对白时音效让到人声后面，但不能消失。

[强制热闹·不准空场]
街头必须看见看热闹的人、花轿、红绸；喜堂必须看见宾客站满；廊下透过柱间仍能看见前院酒席人影。群众是背景热闹，不要抢台词。

[盖头铁律]
祝小萤红盖头始终罩着，观众可透过薄纱看见嘴型与眼睛在笑，但不要把盖头揭开让她看见徐风清的脸。偷看时只掀一角看地面黑靴。徐风清的脸给观众看，不给祝小萤看。禁止任何人眼睛闪金光。

[风格]
三维CG写实古装短剧、竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
禁止真人实拍，禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头。每个镜头必须有台词，或在0.4秒内立刻接上台词。
念白里只说洛子、同心洛子。徐风清和许非墨必须是两张不同的脸。禁止任何人眼睛闪金光。`

const VEIL = `【服装锁定】祝小萤大红金绣嫁衣 + 红盖头罩脸，同一张脸同一双丫髻。禁止变回藕粉旧裙，禁止鹅黄，禁止把盖头掀到脑后。徐风清深青知府常服作新郎，黑靴。`

const SHOTS = [
  {
    code: '6-1A', duration: 15,
    assets: ['street', 'xyRed', 'matchmaker', 'woman', 'streetCrowd', 'sedan', 'veil'],
    voices: [],
    title: '娘家人·吉时到了',
    prompt: `[分镜编号]：6-1A｜娘家人·吉时到了
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，外景，曲州街头迎亲。红绸花轿停在街心，两边铺面看热闹的人挤着。第一帧花轿猛颠一下，轿帘红绸晃，不许空街起幅。${VEIL}

[人物、动作与台词]
【镜头1·没娘家人 / 中近景】
【50mm｜围观妇人凑到轿边指指点点｜常速硬切｜焦点锁围观妇人】
【音效】唢呐近、花轿竹架一颠吱呀、有人喊「看新娘」。
围观妇人（拖长音，嚼舌根，挤着看）：“徐大人娶妻，怎么连个娘家人也没有？”

【镜头2·崔家乡下 / 近景】
【85mm｜媒婆赔笑挡在轿帘前｜常速硬切｜焦点锁媒婆】
【音效】锣边一记，闲话声还在。
媒婆（赔笑，发紧）：“崔家在乡下，路远。”

【镜头3·逃了个姑娘 / 近景】
【85mm｜围观妇人凑更近｜常速定机｜焦点锁围观妇人】
【音效】人群起哄压低，像要听八卦。
围观妇人（压低却尖）：“可我听说，崔家前儿个还逃了个姑娘——”

【镜头4·吉时到了 / 近景】
【85mm｜媒婆赶紧打断，嗓门拔高｜常速硬切｜焦点锁媒婆】
【音效】金鼓突然砸响，盖过闲话。
媒婆（赶紧打断，大声）：“吉时！吉时到了！”

【镜头5·坐好落地 / 中近景收尾】
【50mm｜媒婆掀轿帘，花轿顿住落地，盖头底下祝小萤扶住轿壁｜常速定机｜焦点锁轿帘再锁媒婆】
【音效】轿杆落地闷响、唢呐不停。
媒婆（掀帘，赔笑转急）：“快了快了，姑娘坐好。”

[镜头语言]
没娘家人 → 崔家乡下 → 逃了个姑娘 → 吉时到了 → 坐好落地。

${STYLE}`,
  },
  {
    code: '6-1B', duration: 12,
    assets: ['street', 'xyRed', 'matchmaker', 'streetCrowd', 'sedan', 'veil'],
    voices: ['xyVoice'],
    title: '许非墨小萤来了',
    prompt: `[分镜编号]：6-1B｜许非墨小萤来了
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一花轿内。盖头底下光线红红的。外面唢呐不断。第一帧祝小萤手按在膝上。@音频1是祝小萤，第一句必须祝小萤先开口。${VEIL}

[人物、动作与台词]
【镜头1·许非墨小萤来了 / 特写】
【100mm｜盖头半透，祝小萤嘴在盖头下张合，手按膝｜常速硬切｜焦点锁盖头下的嘴】
【音效】轿外唢呐隔着轿壁轰轰响，轿内红绸摩擦。
祝小萤（盖头底下，小声却清楚，甜）：“许非墨，小萤来了。”

【镜头2·没人嫌麻烦 / 特写】
【100mm｜她把肩靠直一点｜常速定机｜焦点锁盖头下的眼，眼睛正常人眼禁止发光】
【音效】鞭炮远炸一下。
祝小萤（又小声，认真高兴）：“这次没人嫌小萤麻烦了。”

【镜头3·还有多远 / 近景】
【85mm｜她朝轿帘方向侧头｜常速定机｜焦点锁她】
【音效】街边脚步、有人喊大喜。
祝小萤（小声问，像问姐姐）：“外面的姐姐，还有多远呀？”

【镜头4·落地钩子 / 中近景收尾】
【50mm｜花轿落地，红绸一顿，盖头底下她扶住轿壁｜常速硬切｜焦点锁她再锁落地】
【音效】轿杆落地、金鼓拉满。
轿外热闹，盖头底下祝小萤笑得眼睛弯了。不要黑场。不要空镜。

[镜头语言]
许非墨小萤来了 → 没人嫌麻烦 → 还有多远 → 落地。

${STYLE}`,
  },
  {
    code: '6-2A', duration: 15,
    assets: ['hall', 'xyRed', 'xf', 'official', 'elder', 'guests', 'veil', 'basin'],
    voices: [],
    title: '礼成·盖头没揭',
    prompt: `[分镜编号]：6-2A｜礼成·盖头没揭
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，内景，徐府正堂喜堂。红绸喜字，宾客站满。第一帧已经在跨火盆拜天地，红绸两端：一端祝小萤盖头罩着，一端徐风清的手稳稳扶着。不许空堂巡游。${VEIL}

[人物、动作与台词]
【镜头1·礼成 / 中近景】
【50mm｜礼官高唱，火盆还冒着｜常速硬切｜焦点锁礼官】
【音效】礼乐一收，礼官嗓门盖过满堂。
礼官（高唱，洪亮）：“礼成——”

【镜头2·老太爷定下 / 近景】
【85mm｜族老沉着脸｜常速硬切｜焦点锁族老】
【音效】满堂余音，有人偷偷交头接耳。
族老（沉声，不满）：“大人，这门亲事是老太爷定下的。”

【镜头3·没露过面 / 近景】
【85mm｜族老侧目看盖头｜常速定机｜焦点锁族老】
【音效】交头接耳更密。
族老（压低，刺）：“可这姑娘，连崔家的面都没露过……”

【镜头4·谁都别多话 / 近景】
【85mm｜徐风清打断，眼神冷一下｜常速硬切｜焦点锁徐风清｜脸必须是徐风清不是许非墨】
【音效】满堂突然静，只剩红绸轻轻一响。
徐风清（打断，短而硬，男声低沉）：“盖头没揭，谁都别多话。”

【镜头5·满堂安静 / 中景收尾】
【35mm｜宾客安静下来，红绸还牵着，盖头底下祝小萤站着｜常速定机｜焦点锁红绸再锁徐风清】
【音效】安静里有人轻轻咳嗽，前院酒席远远还在。
徐风清说完，谁都别多话。不要空镜。

[镜头语言]
礼成 → 老太爷定下 → 没露过面 → 谁都别多话 → 满堂安静。

${STYLE}`,
  },
  {
    code: '6-2B', duration: 15,
    assets: ['hall', 'xyRed', 'xf', 'elder', 'guests', 'veil'],
    voices: ['xyVoice'],
    title: '小萤来啦·没敢睡',
    prompt: `[分镜编号]：6-2B｜小萤来啦·没敢睡
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一喜堂。红绸牵着。@音频1是祝小萤，第一句必须祝小萤先开口。徐风清应声必须是沉稳男声，禁止用祝小萤女声。${VEIL}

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
    code: '6-2C', duration: 12,
    assets: ['hall', 'xyRed', 'xf', 'guests', 'veil'],
    voices: ['xyVoice'],
    title: '不喜欢小萤·那就好',
    prompt: `[分镜编号]：6-2C｜不喜欢小萤·那就好
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一喜堂红绸。@音频1是祝小萤，第一句必须祝小萤先开口。徐风清「没有」必须男声。${VEIL}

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
祝小萤攥着徐风清的手，攥得很紧。不要黑场。

[镜头语言]
不喜欢小萤 → 没有 → 那就好 → 攥紧掌声。

${STYLE}`,
  },
  {
    code: '6-3A', duration: 15,
    assets: ['corridor', 'xyRed', 'xf', 'steward', 'veil'],
    voices: [],
    title: '坝口决堤·在忙',
    prompt: `[分镜编号]：6-3A｜坝口决堤·在忙
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，徐府正堂廊下。红柱石阶，透过柱间能看见前院酒席人影。第一帧管家已经快步凑到新郎耳边。祝小萤盖头仍罩着。${VEIL}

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
黑靴停在面前。不要说话。立刻接下句。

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
    code: '6-3B', duration: 15,
    assets: ['corridor', 'xyRed', 'xf', 'steward', 'veil'],
    voices: ['xyVoice'],
    title: '屋里等你·没关系呀',
    prompt: `[分镜编号]：6-3B｜屋里等你·没关系呀
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一廊下。@音频1是祝小萤，第一句必须祝小萤先开口。徐风清必须男声。${VEIL}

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
    code: '6-3C', duration: 15,
    assets: ['corridor', 'xyRed', 'xf', 'steward', 'veil'],
    voices: [],
    title: '新娘子不对',
    prompt: `[分镜编号]：6-3C｜新娘子不对
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一廊下。祝小萤盖头放下站直。第一帧徐风清已经要走。钩子必须听清管家最后一句。${VEIL}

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
    episode_number: 6,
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
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', hei: true, voices: true, submitted }, null, 2))
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length, 'credits', row.credit_cost || row.credits || '')
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true, drama_id: DRAMA_ID, episode_id: ep.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL, resolution: RESOLUTION, aspect_ratio: ASPECT,
  hei: HEI_PATH, voices: true, failover: 'spark_hub', submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status + '/' + s.provider).join(' '))
