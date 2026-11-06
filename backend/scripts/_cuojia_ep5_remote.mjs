/**
 * 《错嫁有喜》第5集：admin + 通道4 Seedance 2.5 480p 9:16。
 * 挂角色音色参考；强音效 + 热闹群众；换装进替嫁红嫁衣；带 hei.mp4 打 7 折。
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
const OUT = process.env.CUOJIA_EP5_OUT || path.join(APP, 'data/tmp/cuojia-ep5-jobs.json')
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
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=5 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第5集不存在')
console.log('drama', drama.id, drama.title, 'episode', ep.id, ep.title)

const EP5_SCRIPT = `第5集 你哭错啦
【场景 1】外. 运河水面 · 白日　出场：祝小萤、崔姑娘
△ 崔姑娘止住哭，愣愣地看着她。
崔姑娘："……你说什么？"
祝小萤（一件一件数）："亲事是九岁定的。"
祝小萤："小萤自己跑出来坐船，就是去找他。"
崔姑娘（不敢信）："你是……徐大人的未婚妻？"
祝小萤（用力摇头）："不是徐大人。是许大人。"
祝小萤（挺起小胸脯）："小萤那么喜欢他，怎么可能逃婚呢。"
崔姑娘（猛地抓住她）："你叫什么？"
祝小萤："祝小萤。"
崔姑娘（急着）："那我问你，徐大人叫什么？"
祝小萤（认真想了想）："……许非墨呀。"
崔姑娘（急）："你再说一遍，他叫什么。"
祝小萤（慢慢地）："许、非、墨。"
崔姑娘（愣）："徐风清？"
祝小萤（用力摇头）："不是。是许非墨。"
△ 崔姑娘盯着她看了半晌，忽然破涕为笑。
崔姑娘："是了！九岁定亲，曲州上任的徐大人！"
祝小萤（也点头）："对嘛！"
△ 两个人对着笑，笑得眼泪都出来了。
【场景 2】外. 运河水面 · 白日　出场：祝小萤、崔姑娘
△ 崔姑娘把她拉进舱里，把身上的红嫁衣往下脱。
祝小萤（摆手）："别谢我。你快走吧。"
崔姑娘（急）："他们认得我的脸！"
崔姑娘："你替我上船，我从小路走。"
祝小萤（愣）："换……换衣服？"
崔姑娘（把嫁衣往她身上套）："妹妹，你救我一条命。"
△ 小萤被那件红嫁衣罩住，整个人僵着不敢动。
祝小萤（小声）："这个……要还给你的。"
崔姑娘（一边系带子）："不用还了，送你了。"
祝小萤（急）："不行不行。"
祝小萤（认真地）："你的衣服，小萤不能要。"
△ 崔姑娘的手停了一下，眼圈又红了。
崔姑娘（低声）："……你这样的姑娘，可得遇上个好人。"
△ 她拉起小萤的手，重重一拜。
崔姑娘："祝小萤，我记你一辈子。"
祝小萤（被套着衣服，小声）："姐姐，你心上人在哪呀？"
崔姑娘（抹泪）："在隔壁县。他不知道我在这儿。"
祝小萤（认真地）："那你去找他。"
崔姑娘（重重点头）："这就去。"
△ 她塞给小萤一个荷包，跳下船，钻进了岸边的芦苇。
【场景 3】外. 运河水面 · 白日　出场：祝小萤、喜娘
△ 小萤穿着那身红嫁衣，低头看自己，看得直发愣。
祝小萤（小声）："……好红啊。"
祝小萤（拉住喜娘）："姐姐，我的包袱呢？"
喜娘（把包袱递过来）："在这儿呢。"
祝小萤（翻出一块喜糖，松口气）："还好没丢。"
喜娘（笑）："新娘子还惦记糖。"
祝小萤（认真地）："这是留给夫君的。"
△ 喜娘拎着红盖头过来，一把罩下。
喜娘（笑着扶她）："新娘子，坐稳了！"
△ 盖头底下，小萤眨了眨眼。
祝小萤（小声）："许非墨。"
祝小萤（越说越高兴）："小萤坐上喜船啦。"
△ 吹打声起，喜船掉头。
钩子：盖头底下，祝小萤笑得眼睛都弯了——她一心以为，这是去许家。
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP5_SCRIPT, EP5_SCRIPT, '第5集 你哭错啦', now, ep.id)
console.log('updated ep5 script', EP5_SCRIPT.length)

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
  boat: pickScene('运河水面·喜船', '白日'),
  xy: pickCostume('祝小萤·许家藕粉旧衣'),
  xyRed: pickCostume('祝小萤·替嫁红嫁衣'),
  cui: pickChar('崔姑娘'),
  bridesmaid: pickChar('喜娘'),
  laborA: pickChar('力夫甲'),
  crowd: pickChar('船夫与力夫'),
  bundle: pickProp('碎花包'),
  candy: pickProp('喜糖'),
  veil: pickProp('红盖头'),
  xyVoice: pickVoice('祝小萤的声音'),
  cuiVoice: pickVoice('崔姑娘的声音'),
  bridesmaidVoice: pickVoice('喜娘的声音'),
  laborVoice: pickVoice('力夫甲的声音'),
}

const LABELS = {
  boat: '运河水面·喜船·白日',
  xy: '祝小萤（始终同一张脸同一双丫髻十八岁；浅藕粉交领旧裙，米白里衣；禁止换装，禁止加泥，禁止鹅黄）',
  xyRed: '祝小萤（同一张脸同一双丫髻十八岁；大红金绣嫁衣；禁止换成崔姑娘的脸）',
  cui: '崔姑娘（另一张脸，比祝小萤更精致世故；大红嫁衣；盖头掀到鼻上，嘴和眼泪必须可见，不是祝小萤）',
  bridesmaid: '喜娘（佣人短袄围裙，不是新娘，不是祝小萤）',
  laborA: '力夫甲',
  crowd: '船上力夫与看热闹的人（群像，只作背景热闹，禁止抢戏）',
  bundle: '碎花包袱',
  candy: '红纸喜糖',
  veil: '红盖头',
  xyVoice: '祝小萤的声音',
  cuiVoice: '崔姑娘的声音',
  bridesmaidVoice: '喜娘的声音',
  laborVoice: '力夫甲的声音',
}

const CHAR_KEYS = new Set(['xy', 'xyRed', 'cui', 'bridesmaid', 'laborA', 'crowd'])
const SCENE_KEYS = new Set(['boat'])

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
运河喜船白日，红绸金鼓，水面碎金，硬光喜庆。禁止恐怖片打光。阳光不要打进瞳孔变成金光。

[强制情绪·不准平]
禁止播音腔，禁止所有人同一音量同一语速，禁止面无表情念词，禁止闭嘴配音。
每句必须有明显情绪起伏：音量、气口、尾音、眉毛眼睛嘴巴一起动。
祝小萤：认真、急、懵、高兴时眼神更专注、声音拔高，认真数名字时一字一顿。不要把认真写成眼睛发光。
崔姑娘：先不敢信、急、抓住袖子；破涕为笑时从抽噎直接转成笑出声；拜别时低声发颤。
喜娘：热闹高声，逢人就笑，嗓门盖过锣鼓一点。
口型必须对准正在说的那一句。说话音色必须跟着对应@音频，禁止换声。

[强制音效·不准静]
每镜必须有强烈环境音效，禁止静音、禁止只有干人声。
喜船金鼓唢呐锣钹要砸得响：近景鼓点、钹一记、唢呐拔高。红绸猎猎、船板脚步、水面拍舷、散糖纸响、岸上鞭炮远炸、人群起哄「大喜——」「讨糖——」。
对白时音效让到人声后面，但不能消失。破涕为笑时锣鼓突然亮一记；跳船「扑通」+芦苇哗啦；盖头罩下红绸闷响后金鼓拉满；喜船掉头唢呐拔高、橹入水。

[强制热闹·不准空船]
甲板、船舷、舱门口必须看见力夫、喜娘、看热闹的人在走动喊喜，禁止只有两人面对空白水面。舱内透过舱门仍能看见红绸人影，听见岸上起哄。群众是背景热闹，不要抢台词。

[风格]
三维CG写实古装短剧、竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
禁止真人实拍，禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头。每个镜头必须有台词，或在0.4秒内立刻接上台词。
念白里只说洛子、同心洛子。祝小萤和崔姑娘必须是两张不同的脸。禁止任何人眼睛闪金光。`

const PINK = `【服装锁定】祝小萤仍穿浅藕粉交领旧裙，禁止大红嫁衣套在她身上，禁止加泥，禁止鹅黄。崔姑娘才穿红嫁衣。`
const SWAP = `【服装】开头祝小萤仍是藕粉旧裙；崔姑娘把大红嫁衣往她身上套。套上之后祝小萤变成大红金绣嫁衣，脸仍是祝小萤，禁止变成崔姑娘。崔姑娘脱下嫁衣后只剩红绣中衣。`
const RED = `【服装锁定】祝小萤已换上大红金绣嫁衣，同一张脸同一双丫髻。禁止变回藕粉旧裙。喜娘短袄围裙，不是新娘。`

const SHOTS = [
  {
    code: '5-1A', duration: 15,
    assets: ['boat', 'xy', 'cui', 'crowd', 'laborA', 'bundle'],
    voices: ['xyVoice', 'cuiVoice'],
    title: '你说什么·九岁定亲',
    prompt: `[分镜编号]：5-1A｜你说什么·九岁定亲
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，外景，运河喜船船角。红绸金鼓，岸上有人看热闹。第一帧崔姑娘刚止住哭愣看着她，不许空水面起幅。${PINK}

[人物、动作与台词]
【镜头1·你说什么 / 近景】
【85mm｜崔姑娘泪还挂着，猛抬眼｜常速硬切｜焦点锁崔姑娘】
【音效】近景金鼓一记，唢呐未停，水面拍舷。
崔姑娘（抽噎刚停，不敢信，声音发紧）：“……你说什么？”

【镜头2·九岁定的 / 近景】
【85mm｜小萤一件一件掰手指｜常速定机｜焦点锁手指再锁嘴】
【音效】船板脚步、远处讨糖喊声。
祝小萤（一件一件数，认真，声音亮）：“亲事是九岁定的。”

【镜头3·自己跑出来 / 近景】
【85mm｜她挺胸，眼睛睁大认真｜常速定机｜焦点锁她】
【音效】红绸猎猎，岸上鞭炮远炸一下。
祝小萤（大声，得意）：“小萤自己跑出来坐船，就是去找他。”

【镜头4·未婚妻？ / 近景】
【85mm｜崔姑娘抓住她，眼睛睁大｜常速硬切｜焦点锁崔姑娘】
【音效】锣钹一记，人群起哄推到远处。
崔姑娘（不敢信，拔高）：“你是……徐大人的未婚妻？”

【镜头5·不是徐是许 / 近景】
【85mm｜小萤用力摇头｜常速定机｜焦点锁她】
【音效】鼓点不停。
祝小萤（用力摇头，字咬死）：“不是徐大人。是许大人。”

【镜头6·怎么可能逃婚 / 近景收尾】
【85mm｜她挺起小胸脯｜常速轻推｜焦点锁眼睛】
【音效】唢呐拔高半度，仍不压过人声。
祝小萤（挺胸，声音又甜又硬）：“小萤那么喜欢他，怎么可能逃婚呢。”

[镜头语言]
你说什么 → 九岁定的 → 自己跑出来 → 未婚妻？ → 不是徐是许 → 怎么可能逃婚。

${STYLE}`,
  },
  {
    code: '5-1B', duration: 15,
    assets: ['boat', 'xy', 'cui', 'crowd', 'bundle'],
    voices: ['xyVoice', 'cuiVoice'],
    title: '你叫什么·许非墨',
    prompt: `[分镜编号]：5-1B｜你叫什么·许非墨
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一喜船船角。背景力夫走动喊喜。禁止空船。${PINK}

[人物、动作与台词]
【镜头1·你叫什么 / 近景】
【50mm｜崔姑娘猛抓住她｜常速硬切｜焦点锁抓住的手再锁崔姑娘】
【音效】钹一记，船板吱呀。
崔姑娘（急，抓住她，声音发冲）：“你叫什么？”

【镜头2·祝小萤 / 近景】
【85mm｜拍小萤｜常速定机｜焦点锁嘴】
【音效】远处「大喜——」。
祝小萤（答得干脆，亮）：“祝小萤。”

【镜头3·徐大人叫什么 / 近景】
【85mm｜崔姑娘凑近｜常速定机｜焦点锁崔姑娘】
【音效】唢呐不断。
崔姑娘（急着，一字顶一句）：“那我问你，徐大人叫什么？”

【镜头4·许非墨呀 / 近景】
【85mm｜小萤想了想抬头｜常速定机｜焦点锁她】
【音效】鼓点轻一点，让出她的认真。
祝小萤（认真想了想，然后很确定）：“……许非墨呀。”

【镜头5·再说一遍 / 近景】
【85mm｜崔姑娘眼睛睁更大｜常速硬切｜焦点锁崔姑娘】
【音效】锣边一记。
崔姑娘（急，几乎喊出来）：“你再说一遍，他叫什么。”

【镜头6·许非墨 / 特写收尾】
【100mm｜小萤慢慢说，每个字口型撑开｜常速轻推｜焦点锁嘴】
【音效】人声起哄压低，只留鼓点。
祝小萤（慢慢地，一字一顿，认真）：“许、非、墨。”

[镜头语言]
你叫什么 → 祝小萤 → 徐大人叫什么 → 许非墨呀 → 再说一遍 → 许非墨。

${STYLE}`,
  },
  {
    code: '5-1C', duration: 15,
    assets: ['boat', 'xy', 'cui', 'crowd', 'laborA'],
    voices: ['xyVoice', 'cuiVoice'],
    title: '徐风清？·破涕为笑',
    prompt: `[分镜编号]：5-1C｜徐风清？·破涕为笑
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一喜船。岸上热闹不能断。禁止空船。${PINK}

[人物、动作与台词]
【镜头1·徐风清？ / 近景】
【85mm｜崔姑娘愣住｜常速定机｜焦点锁崔姑娘】
【音效】鼓点顿半拍。
崔姑娘（愣，气声）：“徐风清？”

【镜头2·不是许非墨 / 近景】
【85mm｜小萤用力摇头｜常速硬切｜焦点锁她】
【音效】钹补一记。
祝小萤（用力摇头，大声）：“不是。是许非墨。”

【镜头3·是了 / 近景】
【85mm｜崔姑娘盯她半晌忽然破涕为笑｜常速轻推｜焦点锁眼泪转成笑】
【音效】金鼓唢呐突然亮起来，岸上起哄。
崔姑娘（破涕为笑，又哭又笑，声音发颤又亮）：“是了！九岁定亲，曲州上任的徐大人！”

【镜头4·对嘛 / 近景】
【85mm｜小萤也点头笑｜常速定机｜焦点锁小萤】
【音效】散糖纸响，有人喊讨糖。
祝小萤（也点头，笑出声）：“对嘛！”

【镜头5·对着笑 / 中近景收尾】
【50mm｜两个人对着笑，笑出眼泪，背景红绸人来人往｜常速定机｜焦点锁两人】
【音效】唢呐拔高、人群笑声、水面拍舷，热闹拉满。
两个人对着笑，笑得眼泪都出来了。不要空镜。

[镜头语言]
徐风清？ → 不是许非墨 → 是了 → 对嘛 → 对着笑。

${STYLE}`,
  },
  {
    code: '5-2A', duration: 15,
    assets: ['boat', 'xy', 'xyRed', 'cui', 'crowd', 'bundle'],
    voices: ['xyVoice', 'cuiVoice'],
    title: '快走·换衣服',
    prompt: `[分镜编号]：5-2A｜快走·换衣服
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
喜船舱内红绸喜箱，舱门仍见水面与人影。第一帧崔姑娘已经拉她进舱，不许空舱巡游。${SWAP}

[人物、动作与台词]
【镜头1·别谢我快走 / 近景】
【85mm｜小萤摆手｜常速硬切｜焦点锁小萤】
【音效】舱外唢呐透过船板轰轰响。
祝小萤（摆手，急，好心）：“别谢我。你快走吧。”

【镜头2·认得我的脸 / 近景】
【85mm｜崔姑娘急，手已经去解嫁衣｜常速定机｜焦点锁崔姑娘】
【音效】布料窸窣 + 岸上「大喜」。
崔姑娘（急，压低却冲）：“他们认得我的脸！”

【镜头3·替我上船 / 近景】
【85mm｜拍崔姑娘｜常速定机｜焦点锁嘴】
【音效】鼓点密一档。
崔姑娘（急）：“你替我上船，我从小路走。”

【镜头4·换衣服？ / 近景】
【85mm｜小萤愣住眼睛睁大｜常速硬切｜焦点锁她】
【音效】锣一记。
祝小萤（愣，声音发飘）：“换……换衣服？”

【镜头5·套上嫁衣 / 中近景】
【50mm｜崔姑娘把大红嫁衣往她身上套｜常速硬切｜焦点锁红衣罩下来再锁小萤脸】
【音效】厚绸罩下的闷响，舱外金鼓不停。
崔姑娘（把嫁衣往她身上套，哭着求）：“妹妹，你救我一条命。”

【镜头6·要还给你 / 近景收尾】
【85mm｜小萤被红嫁衣罩住僵着｜常速定机｜脸必须是祝小萤｜焦点锁她】
【音效】带子一勒，唢呐仍在。
祝小萤（僵着不敢动，小声）：“这个……要还给你的。”

[镜头语言]
快走 → 认得脸 → 替我上船 → 换衣服？ → 套上救我 → 要还给你。

${STYLE}`,
  },
  {
    code: '5-2B', duration: 15,
    assets: ['boat', 'xyRed', 'cui', 'crowd', 'bundle'],
    voices: ['xyVoice', 'cuiVoice'],
    title: '送你了·跳船',
    prompt: `[分镜编号]：5-2B｜送你了·跳船
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
喜船舱到船舷。祝小萤已是大红金绣嫁衣，同一张脸。崔姑娘红绣中衣。舱外热闹不能断。${RED}

[人物、动作与台词]
【镜头1·送你了 / 近景】
【85mm｜崔姑娘一边系带子｜常速定机｜焦点锁崔姑娘】
【音效】系带抽紧，舱外鼓点。
崔姑娘（一边系带子，咬着笑）：“不用还了，送你了。”

【镜头2·不行不能要 / 近景】
【85mm｜小萤急得摇头，红嫁衣晃｜常速硬切｜焦点锁小萤】
【音效】红绸猎猎。
祝小萤（急，连声）：“不行不行。你的衣服，小萤不能要。”

【镜头3·遇上好人 / 近景】
【85mm｜崔姑娘手停，眼圈又红｜常速轻推｜焦点锁眼泪】
【音效】鼓点略收，仍有水面拍舷。
崔姑娘（低声，发颤）：“……你这样的姑娘，可得遇上个好人。”

【镜头4·记一辈子 / 中近景】
【50mm｜她拉起小萤的手重重一拜｜常速硬切｜焦点锁两人】
【音效】拜下去衣料一响，岸上鞭炮远炸。
崔姑娘（一拜，每个字都沉）：“祝小萤，我记你一辈子。”

【镜头5·心上人 / 近景】
【85mm｜正反打｜常速定机｜焦点锁嘴】
【音效】人声起哄仍在船外。
祝小萤（被套着衣服，小声关心）：“姐姐，你心上人在哪呀？”
崔姑娘（抹泪）：“在隔壁县。他不知道我在这儿。”
祝小萤（认真地）：“那你去找他。”

【镜头6·这就去·跳船 / 中景收尾】
【35mm｜她塞荷包，跳下船钻进芦苇｜常速硬切｜焦点锁跳下再锁小萤】
【音效】「扑通」落水、芦苇哗啦、金鼓立刻盖回来。
崔姑娘（重重点头，已经迈腿）：“这就去。”

[镜头语言]
送你了 → 不能要 → 遇上好人 → 记一辈子 → 心上人 → 跳船。

${STYLE}`,
  },
  {
    code: '5-3A', duration: 15,
    assets: ['boat', 'xyRed', 'bridesmaid', 'crowd', 'bundle', 'candy'],
    voices: ['xyVoice', 'bridesmaidVoice'],
    title: '好红啊·留给夫君',
    prompt: `[分镜编号]：5-3A｜好红啊·留给夫君
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
喜船甲板，红绸金鼓，力夫来回喊喜散糖。第一帧小萤已穿着大红嫁衣低头看自己。脸必须是祝小萤。${RED}

[人物、动作与台词]
【镜头1·好红啊 / 近景】
【85mm｜她低头看自己袖口｜常速硬切｜焦点锁红袖再锁她】
【音效】唢呐近，红绸猎猎。
祝小萤（小声，发愣，带一点傻笑）：“……好红啊。”

【镜头2·包袱呢 / 中近景】
【50mm｜她拉住喜娘｜常速硬切｜焦点锁她】
【音效】人群「讨糖——」，船板脚步。
祝小萤（拉住喜娘，急）：“姐姐，我的包袱呢？”

【镜头3·在这儿 / 近景】
【85mm｜喜娘把碎花包袱递过来，笑｜常速定机｜焦点锁喜娘】
【音效】喜娘笑声盖过半拍鼓。
喜娘（高声笑）：“在这儿呢。”

【镜头4·还好没丢 / 近景】
【85mm｜小萤翻出红纸喜糖松口气｜常速定机｜焦点锁糖再锁她】
【音效】糖纸窸窣。
祝小萤（翻出喜糖，松一口气，声音亮回来）：“还好没丢。”

【镜头5·惦记糖 / 近景】
【85mm｜拍喜娘｜常速定机｜焦点锁喜娘】
【音效】散糖、岸上起哄。
喜娘（笑，大声调侃）：“新娘子还惦记糖。”

【镜头6·留给夫君 / 近景收尾】
【85mm｜她把糖收紧，认真｜常速轻推｜焦点锁眼睛】
【音效】鼓点稳住，不压这句。
祝小萤（认真地，像交代大事）：“这是留给夫君的。”

[镜头语言]
好红啊 → 包袱呢 → 在这儿 → 还好没丢 → 惦记糖 → 留给夫君。

${STYLE}`,
  },
  {
    code: '5-3B', duration: 12,
    assets: ['boat', 'xyRed', 'bridesmaid', 'crowd', 'veil'],
    voices: ['xyVoice', 'bridesmaidVoice'],
    title: '坐上喜船啦',
    prompt: `[分镜编号]：5-3B｜坐上喜船啦
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
喜船甲板要掉头。力夫撑篙，岸上人喊大喜。禁止空船。盖头底下仍要看见祝小萤的眼睛在笑；眼睛必须是正常人眼，禁止瞳孔金光、禁止发光。${RED}

[人物、动作与台词]
【镜头1·坐稳了 / 中近景】
【50mm｜喜娘拎红盖头一把罩下｜常速硬切｜焦点锁盖头罩下再锁喜娘】
【音效】红绸罩下闷响，紧接金鼓拉满、钹连砸。
喜娘（笑着扶她，嗓门拉满）：“新娘子，坐稳了！”

【镜头2·许非墨 / 特写】
【100mm｜盖头半透，她眨眼，嘴在盖头下张合｜常速定机｜焦点锁盖头下的嘴和眼】
【音效】鼓点贴着她的气声。
祝小萤（盖头底下，小声却清楚，甜）：“许非墨。”

【镜头3·坐上喜船啦 / 近景】
【85mm｜盖头底下她越说越高兴，眼睛弯了｜常速轻推｜焦点锁弯起来的眼】
【音效】唢呐拔高，岸上「大喜——」齐喊。
祝小萤（越说越高兴，声音拔高，笑出声）：“小萤坐上喜船啦。”

【镜头4·掉头钩子 / 中景收尾】
【35mm｜喜船掉头，红绸猎猎，她盖头底下笑｜常速定机｜焦点锁她再锁掉头的船】
【音效】金鼓唢呐拉满、橹入水、鞭炮远炸、人群起哄，热闹到满。
盖头底下，祝小萤笑得眼睛都弯了。钩子必须听清：她一心以为，这是去许家。不要黑场。

[镜头语言]
坐稳了 → 许非墨 → 坐上喜船啦 → 掉头。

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
      return row ? { ...s, id: row.id, status: row.status } : s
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
    console.log('skip', shot.code, 'already', existing.id, existing.status)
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
    episode_number: 5,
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
  if (row.provider !== 'jimeng_web') throw new Error(`expected jimeng_web, got ${row.provider}`)
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true, drama_id: DRAMA_ID, episode_id: ep.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL, resolution: RESOLUTION, aspect_ratio: ASPECT,
  hei: HEI_PATH, voices: true, submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status).join(' '))
