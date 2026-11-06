/**
 * 《错嫁有喜》第4集：admin + 通道4 Seedance 2.5 480p 9:16。
 * 情绪加浓；服装锁藕粉旧衣；带 hei.mp4 打 7 折。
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
const OUT = process.env.CUOJIA_EP4_OUT || path.join(APP, 'data/tmp/cuojia-ep4-jobs.json')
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
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=4 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第4集不存在')
console.log('drama', drama.id, drama.title, 'episode', ep.id, ep.title)

const EP4_SCRIPT = `第4集 喜船
【场景 1】外. 曲州码头 · 白日　出场：祝小萤、衙役
△ 小萤跳下船，一路小跑，站到一个衙役面前。
祝小萤（仰头）："大哥，许大人在哪住？"
△ 衙役愣住。
衙役："许大人？"
祝小萤（用力点头）："嗯！许大人！"
△ 衙役挠了挠头，回头看看同伴。
衙役："咱们曲州衙门里，没有姓许的大人啊。"
△ 小萤的笑僵在脸上。
祝小萤（小声）："没有……姓许的？"
△ 她低下头，把手指一根一根掰开。
祝小萤（认真地）："有的。就是徐大人。"
衙役（笑）："徐大人有，今日就要办喜事！"
△ 小萤原地愣住。
祝小萤（抓住衙役的袖子）："大哥，他今日成亲？"
衙役（笑）："今日办。满城都知道。"
祝小萤（小声）："哦。"
衙役："姑娘你找谁？"
祝小萤（摇头）："小萤……小萤不知道了。"
△ 衙役上下打量了她两眼。
衙役："姑娘从哪来？"
祝小萤："从北边来的。坐了一天一夜的船。"
衙役："一个人？"
祝小萤（点头）："一个人。"
衙役（摇头）："家里也不管？"
祝小萤（想了想）："没人管小萤。"
【场景 2】外. 运河水面 · 白日　出场：祝小萤、崔姑娘、喜娘、力夫甲
△ 吹打声由远及近。一艘披红挂绿的喜船贴了过来。
力夫甲（把手拢在嘴边）："大喜大喜！讨两块喜糖！"
△ 喜娘逢人就散喜糖，两船一片喜气洋洋。
祝小萤（凑过去）："姐姐，徐大人娶的是谁呀？"
喜娘（笑）："崔家的姑娘。"
祝小萤（点头）："哦。"
△ 她低头，把手里那块糖又捏了捏。
△ 船角那新娘子蒙着红盖头，垂着头，膝上的裙子洇湿了一团。
△ 来来往往的人没有一个哄她。
祝小萤（看了很久，小声）："姐姐，嫁人这么开心的事，你为什么哭呀。"
△ 新娘不理她。
祝小萤（凑近一点）："姐姐，你要是不想嫁，就跟他们说呀。"
崔姑娘（摇头）："说了也没用。族长的话，谁敢不听。"
祝小萤（认真地）："那你就一直哭？"
崔姑娘（哽咽）："哭了半个月了。"
△ 小萤掏了掏小花包袱，掏出一枚同心洛子，塞进她手心。
祝小萤："这个送给你呀，你不要哭啦。"
【场景 3】外. 运河水面 · 白日　出场：祝小萤、崔姑娘
△ 新娘盯着那枚洛子，眼泪掉得更凶。
崔姑娘（抽噎）："我……我不想嫁他。"
祝小萤（慌了）："那那怎么办啊。"
崔姑娘（一把抓住她的袖子）："我跟你说实话，妹妹。"
崔姑娘："我不是徐大人的未婚妻。"
△ 小萤愣住。
崔姑娘："他未婚妻逃婚了，族长叫我顶上来。"
祝小萤（小声）："逃婚……"
崔姑娘（哭出声）："可谁问过我，有没有心上人……"
△ 小萤看看她，又低头看看自己怀里的包袱。
祝小萤（认真地）："姐姐，你先别哭。"
祝小萤："这个事，小萤好像能帮你。"
钩子：小萤凑到她耳边——"你哭错啦。曲州许大人，是我的未婚夫呀。"
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP4_SCRIPT, EP4_SCRIPT, '第4集 喜船', now, ep.id)
console.log('updated ep4 script', EP4_SCRIPT.length)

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

const ASSETS = {
  dock: pickScene('曲州码头', null),
  boat: pickScene('运河水面·喜船', '白日'),
  xy: pickCostume('祝小萤·许家藕粉旧衣'),
  yamen: pickChar('衙役'),
  cui: pickChar('崔姑娘'),
  bridesmaid: pickChar('喜娘'),
  laborA: pickChar('力夫甲'),
  bundle: pickProp('碎花包'),
  knot: pickProp('同心络'),
  candy: pickProp('喜糖'),
}

const LABELS = {
  dock: '曲州码头·白日',
  boat: '运河水面·喜船·白日',
  xy: '祝小萤（始终同一套浅藕粉交领旧裙，米白里衣，双丫髻，十八岁；禁止换装，禁止加泥，禁止鹅黄）',
  yamen: '衙役',
  cui: '崔姑娘（大红嫁衣，红盖头掀到鼻上，嘴和眼泪必须可见，不是祝小萤）',
  bridesmaid: '喜娘（佣人短袄围裙，不是新娘）',
  laborA: '力夫甲',
  bundle: '碎花包袱',
  knot: '红色同心洛子',
  candy: '红纸喜糖',
}

const CHAR_KEYS = new Set(['xy', 'yamen', 'cui', 'bridesmaid', 'laborA'])
const SCENE_KEYS = new Set(['dock', 'boat'])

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
function contentRefs(...keys) {
  return [
    ...imageRefs(...keys),
    { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
  ]
}
function headerOf(keys) {
  const imgs = keys.map((key, i) => {
    const extra = SCENE_KEYS.has(key)
      ? '（3D场景锁定，只用空间陈设与建筑，不要把设定图画幅带进成片）'
      : CHAR_KEYS.has(key)
        ? '（人物身份锁定，只用左侧正面半身的五官与服装；禁止把白底四视图、全身三视图格子带进成片）'
        : '（道具参考，白底图只取物件本身）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
  return `${imgs}@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。`
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。

[光影氛围]
曲州码头白日硬光、石埠货船；喜船红绸金鼓、水面碎金。禁止恐怖片打光。

[强制情绪·不准平]
禁止播音腔，禁止所有人同一音量同一语速，禁止面无表情念词，禁止闭嘴配音。
每句必须有明显情绪起伏：音量、气口、尾音、眉毛眼睛嘴巴一起动。
祝小萤：认真、急、懵、委屈里还带一点傻笑；高兴时眼神更专注、声音拔高，失落时气声变小尾音发虚。禁止眼睛发光、禁止瞳孔闪金光。
衙役：先愣后笑，嗓门偏粗，不耐烦里带看热闹。
喜娘：热闹高声，逢人就笑。
崔姑娘：哭着说话，抽噎、破音、尾音断开，不是安静掉两滴泪。
力夫甲：喊喜糖时扯着嗓子，喜气。
口型必须对准正在说的那一句。

[风格]
三维CG写实古装短剧、竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
【服装锁定】祝小萤从头到尾只穿这一套浅藕粉交领旧裙。禁止换装，禁止鹅黄，禁止大红嫁衣套在她身上，禁止往裙子上加泥。崔姑娘才穿红嫁衣。喜娘不是新娘。
禁止真人实拍，禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头。每个镜头必须有台词，或在0.4秒内立刻接上台词。
念白里只说洛子、同心洛子。`

const SHOTS = [
  {
    code: '4-1A', duration: 15,
    assets: ['dock', 'xy', 'yamen', 'bundle'],
    title: '许大人在哪住',
    prompt: `[分镜编号]：4-1A｜许大人在哪住
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，外景，曲州码头。第一帧她已跳下船跑到衙役面前，不许空码头起幅。同一套藕粉旧裙，抱碎花包袱。

[人物站位与轴线]
祝小萤仰头问，眼睛亮；衙役愣住挠头。正反打硬切。

[人物、动作与台词]
【镜头1·跑来问 / 中近景】
【50mm｜微仰拍她跑停｜常速硬切｜气还没喘匀｜焦点锁嘴】
祝小萤（仰头，大声，急切，认真）：“大哥，许大人在哪住？”

【镜头2·许大人？ / 近景】
【85mm｜拍衙役愣住眉毛上挑｜常速定机｜焦点锁衙役】
衙役（愣，拔高，拖长）：“许大人？”

【镜头3·嗯许大人 / 近景】
【85mm｜她用力点头，笑得露出牙｜常速定机｜焦点锁她】
祝小萤（用力点头，声音又亮又甜）：“嗯！许大人！”

【镜头4·没有姓许的 / 近景】
【85mm｜衙役挠头，回头看一眼又转回来｜常速定机｜焦点锁衙役】
衙役（挠头，带着点好笑）：“咱们曲州衙门里，没有姓许的大人啊。”

【镜头5·笑僵 / 特写】
【100mm｜她的笑瞬间僵住，眼睛还睁着｜常速轻推｜焦点锁眼睛】
祝小萤（气声变小，尾音发虚）：“没有……姓许的？”

【镜头6·就是徐大人 / 近景收尾】
【85mm｜她低头掰手指，又猛地抬头认真｜常速定机｜焦点锁嘴】
祝小萤（认真地，像突然想通，声音重新稳住）：“有的。就是徐大人。”

[镜头语言]
急问 → 愣住反问 → 用力点头 → 没有姓许 → 笑僵 → 就是徐大人。

${STYLE}`,
  },
  {
    code: '4-1B', duration: 15,
    assets: ['dock', 'xy', 'yamen', 'bundle'],
    title: '今日成亲·不知道了',
    prompt: `[分镜编号]：4-1B｜今日成亲·不知道了
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一曲州码头。她刚改口说徐大人。禁止空码头。同一套藕粉旧裙。

[人物、动作与台词]
【镜头1·今日办喜事 / 近景】
【85mm｜拍衙役笑着扬声｜常速定机｜焦点锁衙役】
衙役（笑，嗓门大，像报喜）：“徐大人有，今日就要办喜事！”

【镜头2·抓住袖子 / 中近景】
【50mm｜她愣半秒猛抓住他袖子｜常速硬切｜眼睛睁大｜焦点锁她】
祝小萤（抓住袖子，声音发紧、发急）：“大哥，他今日成亲？”

【镜头3·满城都知道 / 近景】
【85mm｜衙役仍在笑｜常速定机｜焦点锁衙役】
衙役（笑，理所当然）：“今日办。满城都知道。”

【镜头4·哦 / 特写】
【100mm｜她手还抓着袖子，声音一下子瘪下去｜常速定机｜焦点锁嘴】
祝小萤（小声，像被堵住，尾音掉下去）：“哦。”

【镜头5·找谁 / 近景】
【85mm｜衙役低头看她｜常速定机｜焦点锁衙役再锁她】
衙役（放轻一点，仍带着疑问）：“姑娘你找谁？”
祝小萤（摇头，眼睛发红但不哭出声，声音发虚）：“小萤……小萤不知道了。”

【镜头6·没人管 / 近景收尾】
【85mm｜正反打，她抱紧包袱｜常速定机｜焦点锁她】
衙役（上下打量，摇头）：“姑娘从哪来？一个人？家里也不管？”
祝小萤（想了想，认真却委屈）：“从北边来的。坐了一天一夜的船。一个人。没人管小萤。”

[镜头语言]
办喜事 → 抓住袖子急问 → 满城都知道 → 哦 → 不知道了 → 没人管。

${STYLE}`,
  },
  {
    code: '4-2A', duration: 15,
    assets: ['boat', 'xy', 'bridesmaid', 'laborA', 'cui', 'candy', 'bundle'],
    title: '大喜讨糖·崔家的姑娘',
    prompt: `[分镜编号]：4-2A｜大喜讨糖·崔家的姑娘
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，外景，运河喜船贴过来，红绸金鼓。第一帧力夫甲已经拢嘴喊，不许空水面起幅。祝小萤仍是藕粉旧裙。喜娘短袄围裙，不是新娘。崔姑娘大红嫁衣在船角，先作背景。

[人物、动作与台词]
【镜头1·大喜大喜 / 中近景】
【50mm｜力夫甲把手拢在嘴边喊｜常速硬切｜焦点锁力夫甲】
力夫甲（扯着嗓子，喜气，音量拉满）：“大喜大喜！讨两块喜糖！”

【镜头2·散糖 / 中近景】
【50mm｜喜娘笑着抛红纸喜糖｜常速定机｜焦点锁喜娘】
喜娘（高声，逢人就笑）：“吃糖！吃糖！”

【镜头3·娶的是谁 / 近景】
【85mm｜小萤凑过去，声音亮｜常速定机｜焦点锁她】
祝小萤（凑过去，急着问，眼睛还亮）：“姐姐，徐大人娶的是谁呀？”

【镜头4·崔家的姑娘 / 近景】
【85mm｜拍喜娘｜常速定机｜焦点锁喜娘】
喜娘（笑，大声）：“崔家的姑娘。”

【镜头5·哦·捏糖 / 近景收尾】
【85mm｜她点头，笑浅下去，低头捏手里那块糖｜常速轻推｜焦点锁她再锁糖】
祝小萤（点头，声音一下子小了）：“哦。”

[镜头语言]
喊大喜 → 散糖 → 娶的是谁 → 崔家的姑娘 → 哦。

${STYLE}`,
  },
  {
    code: '4-2B', duration: 15,
    assets: ['boat', 'xy', 'cui', 'knot', 'bundle'],
    title: '你为什么哭·送给你洛子',
    prompt: `[分镜编号]：4-2B｜你为什么哭·送给你洛子
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
喜船船角。崔姑娘红盖头掀到鼻上，嘴和眼泪可见，膝上裙子洇湿。旁人来来往往没有人哄她。禁止空船。祝小萤同一套藕粉旧裙。念洛子。

[人物、动作与台词]
【镜头1·为什么哭 / 近景】
【85mm｜小萤看了她很久，小声凑近｜常速定机｜焦点锁小萤】
祝小萤（看了很久，小声，真心不懂，带着心疼）：“姐姐，嫁人这么开心的事，你为什么哭呀。”

【镜头2·不理她 / 近景】
【85mm｜崔姑娘垂头，肩在抖，先不说话｜常速定机｜焦点锁崔姑娘眼泪】
祝小萤（更凑近一点，声音软下来）：“姐姐，你要是不想嫁，就跟他们说呀。”

【镜头3·说了也没用 / 近景】
【85mm｜崔姑娘摇头，抽了一下｜常速定机｜焦点锁嘴】
崔姑娘（摇头，哽咽，尾音断开）：“说了也没用。族长的话，谁敢不听。”

【镜头4·一直哭 / 近景】
【85mm｜拍小萤认真皱眉｜常速定机｜焦点锁她】
祝小萤（认真地，有点急）：“那你就一直哭？”

【镜头5·哭了半个月 / 特写】
【100mm｜崔姑娘抬眼，眼泪砸下来｜常速定机｜焦点锁眼睛和嘴】
崔姑娘（哽咽，破音，哭着说）：“哭了半个月了。”

【镜头6·送给你洛子 / 近景收尾】
【50mm｜小萤掏出红色同心洛子塞进她手心｜常速硬切｜焦点锁洛子再锁小萤】
祝小萤（认真，声音忽然亮起来，像送宝贝）：“这个送给你呀，你不要哭啦。”

[镜头语言]
为什么哭 → 跟他们说 → 说了也没用 → 一直哭？ → 哭了半个月 → 送洛子。

${STYLE}`,
  },
  {
    code: '4-3A', duration: 15,
    assets: ['boat', 'xy', 'cui', 'knot', 'bundle'],
    title: '我不想嫁·逃婚顶上',
    prompt: `[分镜编号]：4-3A｜我不想嫁·逃婚顶上
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一喜船船角。崔姑娘盯着洛子哭得更凶。祝小萤慌。同一套藕粉旧裙。盖头掀到鼻上，嘴必须张合。

[人物、动作与台词]
【镜头1·不想嫁 / 特写】
【100mm｜她盯着洛子，眼泪掉得更凶｜常速轻推｜焦点锁崔姑娘】
崔姑娘（抽噎，破音）：“我……我不想嫁他。”

【镜头2·那怎么办 / 近景】
【85mm｜小萤慌了，手抬起来又不知道往哪放｜常速定机｜焦点锁小萤】
祝小萤（慌了，连声，声音发飘）：“那那怎么办啊。”

【镜头3·说实话 / 中近景】
【50mm｜崔姑娘一把抓住她袖子｜常速硬切｜焦点锁抓住的手再锁崔姑娘】
崔姑娘（一把抓住袖子，哭着压低声音，急）：“我跟你说实话，妹妹。”

【镜头4·不是未婚妻 / 近景】
【85mm｜拍崔姑娘｜常速定机｜焦点锁嘴】
崔姑娘（哭着说，每个字都挤）：“我不是徐大人的未婚妻。”

【镜头5·逃婚 / 近景】
【85mm｜小萤愣住，崔姑娘继续往外倒｜常速硬切｜焦点锁两人】
祝小萤（小声，发懵）：“逃婚……”
崔姑娘（抽气）：“他未婚妻逃婚了，族长叫我顶上来。”

【镜头6·有没有心上人 / 特写收尾】
【100mm｜崔姑娘哭出声｜常速定机｜焦点锁眼泪】
崔姑娘（哭出声，尾音发颤）：“可谁问过我，有没有心上人……”

[镜头语言]
不想嫁 → 那怎么办 → 说实话 → 不是未婚妻 → 逃婚顶上 → 心上人。

${STYLE}`,
  },
  {
    code: '4-3B', duration: 12,
    assets: ['boat', 'xy', 'cui', 'bundle'],
    title: '小萤能帮你·你哭错啦',
    prompt: `[分镜编号]：4-3B｜小萤能帮你·你哭错啦
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一喜船船角，两个人贴得很近。禁止空船。同一套藕粉旧裙。钩子必须听清。

[人物、动作与台词]
【镜头1·先别哭 / 近景】
【85mm｜小萤看看她，又低头看怀里包袱，再抬头｜常速定机｜焦点锁小萤】
祝小萤（认真地，声音忽然稳住，带着一点亮）：“姐姐，你先别哭。”

【镜头2·能帮你 / 近景】
【85mm｜她凑近一点，眼睛认真发亮｜常速轻推｜焦点锁眼睛】
祝小萤（认真，像想到一件大事）：“这个事，小萤好像能帮你。”

【镜头3·凑到耳边 / 近景】
【85mm｜她凑到崔姑娘耳边，几乎咬耳朵｜常速定机｜焦点锁小萤侧脸】
祝小萤（凑到耳边，小声却清楚，尾音上扬）：“你哭错啦。”

【镜头4·是我的未婚夫 / 特写收尾】
【100mm｜她眼神亮，崔姑娘眼泪还挂着愣住｜常速定机｜焦点锁小萤嘴】
祝小萤（认真，一字一字，带一点得意的傻笑）：“曲州许大人，是我的未婚夫呀。”

[镜头语言]
先别哭 → 能帮你 → 你哭错啦 → 是我的未婚夫。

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
  const refsAll = contentRefs(...shot.assets)
  const body = {
    prompt: `${headerOf(shot.assets)}\n${shot.prompt}`,
    jimeng: true,
    provider: 'jimeng_web',
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: ep.id,
    episode_number: 4,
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
    refs: shot.assets.map((k) => LABELS[k]),
  })
  doneCodes.add(shot.code)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', hei: true, submitted }, null, 2))
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length, 'credits', row.credit_cost || row.credits || '')
  if (row.provider !== 'jimeng_web') throw new Error(`expected jimeng_web, got ${row.provider}`)
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true, drama_id: DRAMA_ID, episode_id: ep.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL, resolution: RESOLUTION, aspect_ratio: ASPECT,
  outfit: '祝小萤·许家藕粉旧衣', hei: HEI_PATH, submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status).join(' '))
