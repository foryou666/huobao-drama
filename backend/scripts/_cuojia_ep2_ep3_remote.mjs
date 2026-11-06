/**
 * 《错嫁有喜》第2–3集：admin + 通道4 Seedance 2.5 480p 9:16。
 * 服装统一藕粉旧衣；台词「络子」改「洛子」。
 * 线上：cd /opt/hongguoduanju/backend && npx tsx scripts/_cuojia_ep2_ep3_remote.mjs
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
const OUT = process.env.CUOJIA_EP23_OUT || path.join(APP, 'data/tmp/cuojia-ep2-ep3-jobs.json')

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

const drama = db.prepare('SELECT id, title FROM dramas WHERE id=? AND deleted_at IS NULL').get(DRAMA_ID)
if (!drama) throw new Error('drama 44 不存在')
function epOf(n) {
  const row = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=? AND deleted_at IS NULL').get(DRAMA_ID, n)
  if (!row) throw new Error('第' + n + '集不存在')
  return row
}
const ep2 = epOf(2)
const ep3 = epOf(3)
console.log('drama', drama.id, drama.title, 'ep2', ep2.id, 'ep3', ep3.id)

const EP2_SCRIPT = `第2集 渡口
【场景 1】外. 渡口 · 清晨　出场：祝小萤、船夫
△ 船夫把桨往地上一杵。
船夫（不耐烦）："去哪？"
△ 小萤抱着包袱，仰头看了看桅杆。
祝小萤（掰着手指）："宿州？曲州？苏州？"
△ 船夫翻了个白眼，抬手要推她。
△ 小萤一缩，赶紧把银子塞过去，讨好地点头。
祝小萤（大声）："曲州！是要去曲州嘞！"
船夫（掂了掂银子）："上船。"
△ 小萤爬上跳板，走两步又回头。
祝小萤（小声）："大哥，曲州是不是有个许大人？"
船夫（没回头）："许大人？没听说过。"
祝小萤（认真地）："有的。他要去当官的。"
船夫（把桨一撑）："当官的在州衙，你上了岸往北走。"
祝小萤（用力点头）："小萤记住了！"
船夫（嗤笑）："当官的？"
祝小萤（用力点头）："嗯！他很厉害的。"
船夫（撑桨）："坐好，别掉水里。"
△ 她抱着包袱，一屁股坐在船角。船离了岸。
【场景 2】内. 客船船舱 · 白日　出场：祝小萤、力夫甲、力夫乙
△ 鸭蛋红的夕阳落到水面上，船推开的涟漪碎成一片金子。
△ 小萤打着半只洛子，看着水，慢慢停了手。
祝小萤（小声）："好看。"
△ 炉边一碟五香毛豆配酒，两个力夫揣着手闲聊。
力夫甲："咱们曲州的父母官徐大人，还没娶妻，急死个人！"
△ 小萤把耳朵往那边偏了偏。
祝小萤（小声重复）："徐大人……"
力夫乙："谁说没娶？徐大人有幼时定下的未婚妻，喜事将近呢。"
祝小萤（小声）："幼时定下的未婚妻……"
△ 她偷偷抿起嘴，脚尖在裙下轻轻点了两下。
力夫甲："图什么呢，非守着个幼时定的亲事。"
力夫乙："徐大人重情，不肯背弃罢了。"
△ 小萤跟着念了一遍，认真点头。
力夫甲（凑过来）："姑娘也是去曲州喝喜酒的？"
祝小萤（认真地）："不去。小萤是去成亲的。"
力夫甲（一愣）："成亲？跟谁？"
祝小萤（挺起小胸脯）："跟许大人。"
力夫甲（追问）："许大人？哪个许大人？"
祝小萤（认真地）："就是要当官的那个。"
力夫乙（插话）："曲州当官的是徐大人。"
祝小萤（摆手）："一样的，一样的。"
力夫乙（笑）："姑娘，你可别是走错了门。"
祝小萤（认真地）："没走错。小萤问过路的。"
力夫甲："问的谁？"
祝小萤（想了想）："问的是……是个船夫。"
△ 力夫甲看看力夫乙，两个人一起笑出了声。
△ 小萤也跟着笑，笑得很认真。
【场景 3】内. 客船船舱 · 夜　出场：祝小萤
△ 舱里的人都睡了。小萤就着一点灯，把洛子的最后一针收好。
△ 她把洛子举到灯前，眯着眼看。
祝小萤（内心OS）："从前许非墨最喜欢小萤打的洛子。"
祝小萤（内心OS）："他说，小萤的手最巧了。"
△ 她把洛子塞进小花包袱，抱在胸口。
祝小萤（自言自语）："打一串最好看的，挂他门上。"
△ 灯芯一跳，灭了。黑暗里她很快睡着了。
钩子：她在梦里把那个称呼念了一遍又一遍——"徐大人，就是许大人呀。"
`

const EP3_SCRIPT = `第3集 徐大人
【场景 1】内. 客船船舱 · 白日　出场：祝小萤、力夫乙
△ 小萤趴在船窗边，掰着手指，嘴里念念有词。
祝小萤（一遍一遍）："徐大人，就是许大人。"
祝小萤（重重点头）："嗯。就是许大人。"
△ 力夫乙端着碗路过，听见了。
力夫乙（笑）："姑娘，徐大人和许大人，那是两个人。"
祝小萤（认真地）："是一个人。"
力夫乙："一个姓徐，一个姓许，怎么会是一个人？"
祝小萤（想了想）："……那是小萤听岔了。"
祝小萤（改口）："是一个'州'字的人。"
△ 力夫乙被逗乐了，摇摇头走了。
力夫乙（回头）："那你说，徐大人姓什么？"
祝小萤（答得干脆）："姓许。"
力夫乙（无语）："……行。姓许。"
△ 小萤把手指又掰回来，重新念了一遍。
祝小萤（很坚定）："徐大人，就是许大人。"
【场景 2】内. 客船船舱 · 白日　出场：祝小萤、力夫甲
△ 力夫甲从怀里摸出两块喜糖，塞给小萤。
力夫甲："甜不甜？"
祝小萤（眼睛亮）："甜！"
力夫甲（笑）："曲州糖多。徐大人要办喜事，满城都散糖。"
祝小萤（认真地）："那我要把糖留一块。"
力夫甲："留给谁？"
祝小萤："留给许非墨呀。他没吃过这种。"
△ 力夫甲的笑脸僵了一下。
力夫甲（低声）："姑娘，你家里人不着急？"
祝小萤（摇头）："小萤没有娘了。爹也不大管小萤。"
力夫甲（皱眉）："那这亲事……"
祝小萤（抢着说）："是九岁定的。"
祝小萤（认真地）："许非墨自己说的，等小萤十八岁就娶。"
力夫甲（叹气）："你自己跑出来的？"
祝小萤（点头）："是小萤自己要去的。"
祝小萤："小萤不麻烦他。"
力夫甲（皱眉）："姑娘，你叫什么名字？"
祝小萤（认真地）："小萤叫祝小萤。"
力夫甲（想了想）："祝家……没听说过。"
祝小萤（认真地）："小萤家是小门小户。"
祝小萤："许非墨以前说，小门小户也不要紧。"
【场景 3】内. 客船船舱 · 白日　出场：祝小萤、力夫甲、力夫乙
力夫甲（回头喊）："老六，你听见没有？"
力夫乙："听见了。"
力夫甲："这姑娘一个人跑去成亲，你说她——"
△ 小萤忽然把手里的洛子举起来。
祝小萤（认真地）："你们看。"
△ 洛子上是一只打得很精巧的同心结。
祝小萤："这个叫同心洛子。"
祝小萤（小声）："是要给夫君的。"
△ 舱里静了一下。
力夫乙（板起脸）："看什么看，人家姑娘手艺好。"
力夫甲（点头）："手巧。巧得很。"
力夫甲（凑近看）："这是给谁的？"
祝小萤（认真地）："给夫君的。"
力夫乙（小声）："她连人家叫什么都不知道。"
力夫甲（瞪他）："少说两句。"
△ 小萤把洛子收好，很宝贝地压在包袱底下。
祝小萤（内心OS）："许非墨，小萤来了。这次小萤比你还早呢。"
钩子：船头喊了一声——"曲州到了！"
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP2_SCRIPT, EP2_SCRIPT, '第2集 渡口', now, ep2.id)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(EP3_SCRIPT, EP3_SCRIPT, '第3集 徐大人', now, ep3.id)
console.log('updated ep2/ep3 scripts')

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
  dock: pickScene('渡口', '清晨'),
  cabinDay: pickScene('客船船舱', '白日'),
  cabinNight: pickScene('客船船舱', '夜'),
  xy: pickCostume('祝小萤·许家藕粉旧衣'),
  boatman: pickChar('船夫'),
  laborA: pickChar('力夫甲'),
  laborB: pickChar('力夫乙'),
  bundle: pickProp('碎花包'),
  knot: pickProp('同心络'),
  candy: pickProp('喜糖'),
}

const LABELS = {
  dock: '渡口·清晨',
  cabinDay: '客船船舱·白日',
  cabinNight: '客船船舱·夜',
  xy: '祝小萤（始终同一套浅藕粉交领旧裙，米白里衣，双丫髻，十八岁；禁止换装，禁止加泥，禁止鹅黄）',
  boatman: '船夫',
  laborA: '力夫甲',
  laborB: '力夫乙',
  bundle: '碎花包袱',
  knot: '红色同心洛子',
  candy: '红纸喜糖',
}

const CHAR_KEYS = new Set(['xy', 'boatman', 'laborA', 'laborB'])
const SCENE_KEYS = new Set(['dock', 'cabinDay', 'cabinNight'])

for (const [k, v] of Object.entries(ASSETS)) {
  console.log('asset', k, v.name || v.location, v.url)
}

function refs(...keys) {
  return keys.map((key, i) => ({
    type: 'image',
    role: 'reference_image',
    label: LABELS[key],
    url: ASSETS[key].url,
    index: i + 1,
  }))
}
function headerOf(keys) {
  return keys.map((key, i) => {
    const extra = SCENE_KEYS.has(key)
      ? '（3D场景锁定，只用空间陈设与建筑，不要把设定图画幅带进成片）'
      : CHAR_KEYS.has(key)
        ? '（人物身份锁定，只用左侧正面半身的五官与服装；禁止把白底四视图、全身三视图格子带进成片）'
        : '（道具参考，白底图只取物件本身）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。

[光影氛围]
明清运河写实三维CG。渡口清晨薄雾冷光；船舱白日/夕阳从木窗打进来；夜舱一盏油灯。禁止恐怖片打光。

[风格]
三维CG写实古装短剧、竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。
【服装锁定】祝小萤从头到尾只穿这一套浅藕粉交领旧裙，与许家出走时相同。禁止换装，禁止鹅黄徐家装，禁止大红嫁衣，禁止往裙子袖口裙角上加泥。船夫、力夫甲、力夫乙面孔锁定参考图，互不相同，不要和许非墨撞脸。
禁止真人实拍，禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头，禁止慢动作抒情。每个镜头必须有台词，或在0.4秒内立刻接上台词。口型必须对准正在说的那一句。
念白里只说洛子、同心洛子。`

const SHOTS = [
  {
    code: '2-1A', episode: 2, duration: 15,
    assets: ['dock', 'xy', 'boatman', 'bundle'],
    title: '去哪·宿州曲州苏州',
    prompt: `[分镜编号]：2-1A｜去哪·宿州曲州苏州
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
清晨，外景，运河渡口。木跳板、客船桅杆、薄雾。第一帧船夫已经把桨杵在石阶上问话，不许空码头起幅。

[人物站位与轴线]
船夫：晒黑短褐，不耐烦，立在跳板口。
祝小萤：同一套浅藕粉交领旧裙，抱碎花包袱，仰头看桅杆。禁止泥裙，禁止换装。
轴线：桨—船夫—小萤正反打。

[人物、动作与台词]
【镜头1·去哪 / 近景】
【50mm｜微俯拍船夫杵桨｜常速硬切｜焦点锁船夫】
船夫（不耐烦）：“去哪？”

【镜头2·三个州 / 近景】
【85mm｜拍祝小萤掰手指，抱着包袱｜常速定机｜焦点锁手指再锁嘴】
祝小萤（掰着手指）：“宿州？曲州？苏州？”

【镜头3·塞银子曲州 / 中近景】
【50mm｜船夫抬手要推，她一缩把碎银塞过去｜常速硬切｜焦点锁她嘴】
祝小萤（大声，讨好）：“曲州！是要去曲州嘞！”

【镜头4·上船 / 近景】
【85mm｜拍船夫掂银子｜常速定机｜焦点锁船夫】
船夫（掂了掂银子）：“上船。”

【镜头5·许大人 / 近景】
【50mm｜她已在跳板上回头｜常速定机｜不要无声爬船｜焦点锁祝小萤】
祝小萤（小声）：“大哥，曲州是不是有个许大人？”

【镜头6·没听说过 / 近景收尾】
【85mm｜拍船夫没回头｜常速定机｜焦点锁船夫】
船夫（没回头）：“许大人？没听说过。”

[镜头语言]
去哪 → 三个州 → 塞银子喊曲州 → 上船 → 有个许大人 → 没听说过。

${STYLE}`,
  },
  {
    code: '2-1B', episode: 2, duration: 15,
    assets: ['dock', 'xy', 'boatman', 'bundle'],
    title: '当官的·坐好',
    prompt: `[分镜编号]：2-1B｜当官的·坐好
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一渡口清晨，她已在船头/船角。禁止空江面航拍。服装仍是同一套藕粉旧裙。

[人物站位与轴线]
祝小萤抱包袱回头说；船夫撑桨不看她。最后她坐船角，船离岸——离岸必须叠台词。

[人物、动作与台词]
【镜头1·要去当官 / 近景】
【85mm｜拍祝小萤认真｜常速定机｜焦点锁她】
祝小萤（认真地）：“有的。他要去当官的。”

【镜头2·州衙往北 / 近景】
【85mm｜拍船夫撑桨｜常速定机｜焦点锁船夫】
船夫（把桨一撑）：“当官的在州衙，你上了岸往北走。”

【镜头3·记住了 / 近景】
【85mm｜拍她用力点头｜常速定机｜焦点锁祝小萤】
祝小萤（用力点头）：“小萤记住了！”

【镜头4·当官的？ / 近景】
【85mm｜拍船夫嗤笑｜常速定机｜焦点锁船夫】
船夫（嗤笑）：“当官的？”

【镜头5·他很厉害 / 近景】
【85mm｜拍她再点头｜常速定机｜焦点锁她】
祝小萤（用力点头）：“嗯！他很厉害的。”

【镜头6·坐好 / 中近景收尾】
【50mm｜她抱包袱一屁股坐船角，船离岸｜常速硬切｜焦点锁她】
船夫（撑桨）：“坐好，别掉水里。”

[镜头语言]
要去当官 → 州衙往北 → 记住了 → 当官的？ → 很厉害 → 坐好离岸。

${STYLE}`,
  },
  {
    code: '2-2A', episode: 2, duration: 15,
    assets: ['cabinDay', 'xy', 'laborA', 'laborB', 'knot'],
    title: '好看·徐大人没娶妻',
    prompt: `[分镜编号]：2-2A｜好看·徐大人没娶妻
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
客船船舱，木窗可见河面，夕阳把涟漪打成金色。第一帧她已在窗边打半只红色同心洛子，不许空舱巡游。同一套藕粉旧裙。

[人物站位与轴线]
祝小萤靠窗。炉边力夫甲乙闲聊。她侧耳。

[人物、动作与台词]
【镜头1·好看 / 近景】
【85mm｜拍她看水面，手里半只洛子停住｜常速定机｜焦点锁嘴】
祝小萤（小声）：“好看。”

【镜头2·没娶妻 / 近景】
【85mm｜拍力夫甲｜常速定机｜焦点锁力夫甲】
力夫甲：“咱们曲州的父母官徐大人，还没娶妻，急死个人！”

【镜头3·徐大人 / 近景】
【85mm｜她把耳朵往那边偏｜常速轻推｜焦点锁祝小萤】
祝小萤（小声重复）：“徐大人……”

【镜头4·喜事将近 / 近景】
【85mm｜拍力夫乙｜常速定机｜焦点锁力夫乙】
力夫乙：“谁说没娶？徐大人有幼时定下的未婚妻，喜事将近呢。”

【镜头5·未婚妻 / 近景收尾】
【85mm｜拍她小声跟着念，脚尖在裙下点两下｜常速定机｜焦点锁嘴】
祝小萤（小声）：“幼时定下的未婚妻……”

[镜头语言]
好看 → 没娶妻 → 徐大人 → 喜事将近 → 未婚妻。

${STYLE}`,
  },
  {
    code: '2-2B', episode: 2, duration: 15,
    assets: ['cabinDay', 'xy', 'laborA', 'laborB', 'bundle'],
    title: '去成亲·跟许大人',
    prompt: `[分镜编号]：2-2B｜去成亲·跟许大人
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一客船船舱夕阳。力夫甲凑过来问。禁止空舱。同一套藕粉旧裙。

[人物、动作与台词]
【镜头1·图什么 / 近景】
【85mm｜拍力夫甲｜常速定机｜焦点锁力夫甲】
力夫甲：“图什么呢，非守着个幼时定的亲事。”

【镜头2·重情 / 近景】
【85mm｜拍力夫乙｜常速定机｜焦点锁力夫乙】
力夫乙：“徐大人重情，不肯背弃罢了。”

【镜头3·喝喜酒？ / 近景】
【50mm｜力夫甲凑向小萤｜常速定机｜焦点锁力夫甲再锁她】
力夫甲（凑过来）：“姑娘也是去曲州喝喜酒的？”

【镜头4·去成亲 / 近景】
【85mm｜拍祝小萤认真｜常速定机｜焦点锁她】
祝小萤（认真地）：“不去。小萤是去成亲的。”

【镜头5·跟许大人 / 近景】
【85mm｜正反打｜常速硬切｜焦点锁嘴】
力夫甲（一愣）：“成亲？跟谁？”
祝小萤（挺起胸）：“跟许大人。”

【镜头6·要当官的那个 / 近景收尾】
【85mm｜拍她｜常速定机｜焦点锁祝小萤】
力夫甲（追问）：“许大人？哪个许大人？”
祝小萤（认真地）：“就是要当官的那个。”

[镜头语言]
图什么 → 重情 → 喝喜酒 → 去成亲 → 跟许大人 → 要当官的那个。

${STYLE}`,
  },
  {
    code: '2-2C', episode: 2, duration: 12,
    assets: ['cabinDay', 'xy', 'laborA', 'laborB'],
    title: '一样的·问的船夫',
    prompt: `[分镜编号]：2-2C｜一样的·问的船夫
时长：约 12s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一客船船舱。笑声收尾。同一套藕粉旧裙，禁止换装。

[人物、动作与台词]
【镜头1·曲州是徐大人 / 近景】
【85mm｜拍力夫乙｜常速定机｜焦点锁力夫乙】
力夫乙（插话）：“曲州当官的是徐大人。”

【镜头2·一样的 / 近景】
【85mm｜她摆手｜常速定机｜焦点锁祝小萤】
祝小萤（摆手）：“一样的，一样的。”

【镜头3·走错门 / 近景】
【85mm｜拍力夫乙笑｜常速定机｜焦点锁力夫乙】
力夫乙（笑）：“姑娘，你可别是走错了门。”

【镜头4·问过路的 / 近景】
【85mm｜拍她认真｜常速定机｜焦点锁她】
祝小萤（认真地）：“没走错。小萤问过路的。”
力夫甲：“问的谁？”
祝小萤（想了想）：“问的是……是个船夫。”

【镜头5·跟着笑 / 中近景收尾】
【50mm｜两个力夫笑出声，她也认真地跟着笑｜常速定机｜焦点锁三人，必须有笑声｜不要空舱】

[镜头语言]
徐大人 → 一样的 → 走错门 → 问的船夫 → 跟着笑。

${STYLE}`,
  },
  {
    code: '2-3A', episode: 2, duration: 15,
    assets: ['cabinNight', 'xy', 'knot', 'bundle'],
    title: '洛子挂门上·徐大人就是许大人',
    prompt: `[分镜编号]：2-3A｜洛子挂门上·徐大人就是许大人
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
客船船舱夜，一盏油灯，窗外河面反光。第一帧她已举着红色同心洛子对灯，不许空舱睡景。同一套藕粉旧裙。

[人物、动作与台词]
【镜头1·最喜欢洛子 / 近景】
【85mm｜洛子举到灯前｜常速定机｜焦点锁洛子再锁嘴｜口型清楚，念「洛子」不要念「络子」】
祝小萤（小声，像心里话）：“从前许非墨最喜欢小萤打的洛子。”

【镜头2·手最巧 / 近景】
【85mm｜拍她眯眼看｜常速定机｜焦点锁眼睛】
祝小萤：“他说，小萤的手最巧了。”

【镜头3·挂他门上 / 近景】
【50mm｜她把洛子塞进碎花包袱抱在胸口｜常速定机｜焦点锁她】
祝小萤（自言自语）：“打一串最好看的，挂他门上。”

【镜头4·梦里念 / 特写】
【100mm｜灯芯一跳将灭，她闭眼｜常速轻推｜焦点锁嘴】
祝小萤（梦里，一遍一遍）：“徐大人，就是许大人呀。”

【镜头5·再念一遍收尾 / 近景】
【85mm｜黑暗里她睡着，尾音还在｜常速定机｜不要黑场空舱】
祝小萤（极轻）：“徐大人，就是许大人呀。”

[镜头语言]
洛子 → 手最巧 → 挂门上 → 梦里念 → 再念一遍。

${STYLE}`,
  },
  {
    code: '3-1A', episode: 3, duration: 15,
    assets: ['cabinDay', 'xy', 'laborB'],
    title: '徐大人就是许大人',
    prompt: `[分镜编号]：3-1A｜徐大人就是许大人
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
客船船舱白日。第一帧祝小萤已趴在船窗边掰手指念，不许空窗风景。同一套藕粉旧裙。

[人物、动作与台词]
【镜头1·念 / 近景】
【85mm｜拍她掰手指｜常速定机｜焦点锁嘴】
祝小萤（认真，一遍一遍）：“徐大人，就是许大人。嗯。就是许大人。”

【镜头2·两个人 / 近景】
【50mm｜力夫乙端碗路过停下｜常速硬切｜焦点锁力夫乙】
力夫乙（笑）：“姑娘，徐大人和许大人，那是两个人。”

【镜头3·是一个人 / 近景】
【85mm｜拍她认真摇头又点头｜常速定机｜焦点锁祝小萤】
祝小萤（认真地）：“是一个人。”

【镜头4·姓徐姓许 / 近景】
【85mm｜拍力夫乙｜常速定机｜焦点锁力夫乙】
力夫乙：“一个姓徐，一个姓许，怎么会是一个人？”

【镜头5·听岔了 / 近景收尾】
【85mm｜她想了想改口｜常速定机｜焦点锁她】
祝小萤（想了想）：“那是小萤听岔了。是一个州字的人。”

[镜头语言]
念徐大人就是许大人 → 两个人 → 是一个人 → 姓徐姓许 → 一个州字。

${STYLE}`,
  },
  {
    code: '3-1B', episode: 3, duration: 12,
    assets: ['cabinDay', 'xy', 'laborB'],
    title: '徐大人姓许',
    prompt: `[分镜编号]：3-1B｜徐大人姓许
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一客船船舱白日。力夫乙回头问。同一套藕粉旧裙，禁止换装。

[人物、动作与台词]
【镜头1·姓什么 / 近景】
【85mm｜拍力夫乙回头｜常速定机｜焦点锁力夫乙】
力夫乙（回头）：“那你说，徐大人姓什么？”

【镜头2·姓许 / 近景】
【85mm｜拍她答得干脆｜常速定机｜焦点锁祝小萤】
祝小萤（答得干脆）：“姓许。”

【镜头3·行姓许 / 近景】
【85mm｜拍力夫乙无语｜常速定机｜焦点锁力夫乙】
力夫乙（无语）：“……行。姓许。”

【镜头4·再念一遍 / 近景收尾】
【85mm｜她把手指掰回来认真再念｜常速轻推｜焦点锁她】
祝小萤（很坚定）：“徐大人，就是许大人。”

[镜头语言]
姓什么 → 姓许 → 行姓许 → 再念一遍。

${STYLE}`,
  },
  {
    code: '3-2A', episode: 3, duration: 15,
    assets: ['cabinDay', 'xy', 'laborA', 'candy'],
    title: '喜糖留给许非墨',
    prompt: `[分镜编号]：3-2A｜喜糖留给许非墨
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
客船船舱白日。第一帧力夫甲已经把红纸喜糖塞到她手里，不许空舱。同一套藕粉旧裙。

[人物、动作与台词]
【镜头1·甜不甜 / 近景】
【50mm｜喜糖塞进她手｜常速硬切｜焦点锁糖再锁力夫甲】
力夫甲：“甜不甜？”

【镜头2·甜 / 近景】
【85mm｜她眼睛亮｜常速定机｜焦点锁祝小萤】
祝小萤（眼睛亮）：“甜！”

【镜头3·满城散糖 / 近景】
【85mm｜拍力夫甲笑｜常速定机｜焦点锁力夫甲】
力夫甲（笑）：“曲州糖多。徐大人要办喜事，满城都散糖。”

【镜头4·留一块 / 近景】
【85mm｜她把一颗糖收紧｜常速定机｜焦点锁她】
祝小萤（认真地）：“那我要把糖留一块。”
力夫甲：“留给谁？”

【镜头5·留给许非墨 / 近景】
【85mm｜拍她｜常速定机｜焦点锁嘴】
祝小萤：“留给许非墨呀。他没吃过这种。”

【镜头6·家里人不着急 / 近景收尾】
【85mm｜力夫甲笑脸僵住｜常速定机｜焦点锁力夫甲再锁她】
力夫甲（低声）：“姑娘，你家里人不着急？”
祝小萤（摇头）：“小萤没有娘了。爹也不大管小萤。”

[镜头语言]
甜不甜 → 甜 → 散糖 → 留一块 → 许非墨 → 没有娘。

${STYLE}`,
  },
  {
    code: '3-2B', episode: 3, duration: 15,
    assets: ['cabinDay', 'xy', 'laborA'],
    title: '九岁定的·祝小萤',
    prompt: `[分镜编号]：3-2B｜九岁定的·祝小萤
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一客船船舱。同一套藕粉旧裙，禁止换装加泥。

[人物、动作与台词]
【镜头1·九岁定的 / 近景】
【85mm｜力夫甲皱眉，她抢着说｜常速硬切｜焦点锁她】
力夫甲（皱眉）：“那这亲事……”
祝小萤（抢着说）：“是九岁定的。”

【镜头2·十八岁就娶 / 近景】
【85mm｜拍她认真｜常速定机｜焦点锁祝小萤】
祝小萤（认真地）：“许非墨自己说的，等小萤十八岁就娶。”

【镜头3·自己要去 / 近景】
【85mm｜正反打｜常速定机｜焦点锁嘴】
力夫甲（叹气）：“你自己跑出来的？”
祝小萤（点头）：“是小萤自己要去的。小萤不麻烦他。”

【镜头4·叫什么 / 近景】
【85mm｜拍力夫甲｜常速定机｜焦点锁力夫甲】
力夫甲（皱眉）：“姑娘，你叫什么名字？”
祝小萤（认真地）：“小萤叫祝小萤。”

【镜头5·没听说过 / 近景】
【85mm｜拍力夫甲｜常速定机｜焦点锁力夫甲】
力夫甲（想了想）：“祝家……没听说过。”

【镜头6·小门小户 / 近景收尾】
【85mm｜拍她｜常速轻推｜焦点锁祝小萤】
祝小萤（认真地）：“小萤家是小门小户。许非墨以前说，小门小户也不要紧。”

[镜头语言]
九岁定的 → 十八岁就娶 → 自己要去 → 祝小萤 → 没听说过 → 小门小户。

${STYLE}`,
  },
  {
    code: '3-3A', episode: 3, duration: 15,
    assets: ['cabinDay', 'xy', 'laborA', 'laborB', 'knot'],
    title: '同心洛子给夫君',
    prompt: `[分镜编号]：3-3A｜同心洛子给夫君
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
客船船舱白日。第一帧力夫甲已回头喊老六，她接着举起红色同心洛子。不许空舱。同一套藕粉旧裙。念「洛子」，不要念「络子」。

[人物、动作与台词]
【镜头1·老六听见没有 / 近景】
【50mm｜力夫甲回头喊｜常速硬切｜焦点锁力夫甲】
力夫甲（回头喊）：“老六，你听见没有？”
力夫乙：“听见了。”

【镜头2·一个人跑去成亲 / 近景】
【85mm｜拍力夫甲｜常速定机｜焦点锁力夫甲】
力夫甲：“这姑娘一个人跑去成亲，你说她——”

【镜头3·你们看 / 近景】
【85mm｜她举起洛子｜常速硬切｜焦点锁洛子再锁嘴】
祝小萤（认真地）：“你们看。这个叫同心洛子。”

【镜头4·给夫君的 / 近景】
【85mm｜拍她小声｜常速定机｜焦点锁她】
祝小萤（小声）：“是要给夫君的。”

【镜头5·手艺好 / 近景】
【50mm｜力夫乙板脸，力夫甲点头｜常速定机｜焦点锁力夫乙再锁力夫甲】
力夫乙（板起脸）：“看什么看，人家姑娘手艺好。”
力夫甲（点头）：“手巧。巧得很。这是给谁的？”

【镜头6·给夫君的 / 近景收尾】
【85mm｜拍她｜常速定机｜焦点锁祝小萤】
祝小萤（认真地）：“给夫君的。”

[镜头语言]
老六 → 跑去成亲 → 同心洛子 → 给夫君 → 手艺好 → 给夫君的。

${STYLE}`,
  },
  {
    code: '3-3B', episode: 3, duration: 12,
    assets: ['cabinDay', 'xy', 'laborA', 'laborB', 'knot', 'bundle'],
    title: '比你还早·曲州到了',
    prompt: `[分镜编号]：3-3B｜比你还早·曲州到了
时长：约 12s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一客船船舱。她把洛子宝贝地压进碎花包袱。最后船头喊曲州到了。同一套藕粉旧裙。

[人物、动作与台词]
【镜头1·少说两句 / 近景】
【85mm｜力夫乙小声，力夫甲瞪他｜常速定机｜焦点锁两人】
力夫乙（小声）：“她连人家叫什么都不知道。”
力夫甲（瞪他）：“少说两句。”

【镜头2·小萤来了 / 近景】
【85mm｜她把洛子压进包袱底下｜常速定机｜焦点锁她嘴】
祝小萤（小声，像心里话）：“许非墨，小萤来了。这次小萤比你还早呢。”

【镜头3·曲州到了 / 中近景】
【50mm｜窗外船头方向，她抬头｜常速硬切｜焦点锁她听声】
船头（大喊，画外）：“曲州到了！”

【镜头4·她笑着抱包袱 / 近景收尾】
【85mm｜她抱紧碎花包袱，眼睛亮｜常速轻推｜不要空江面｜焦点锁祝小萤】
祝小萤（轻轻接一句）：“到了。”

[镜头语言]
少说两句 → 比你还早 → 曲州到了 → 到了。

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

const EP_MAP = { 2: ep2, 3: ep3 }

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
  const ep = EP_MAP[shot.episode]
  if (doneCodes.has(shot.code)) {
    console.log('skip', shot.code, 'already', submitted.find((s) => s.code === shot.code)?.id)
    continue
  }
  const existing = existingShotRow(shot.code)
  if (existing && ['pending', 'processing', 'queued', 'completed'].includes(String(existing.status || '').toLowerCase())) {
    submitted.push({
      code: shot.code, title: shot.title, episode: shot.episode,
      id: existing.id, status: existing.status, provider: existing.provider,
      model: existing.model, resolution: existing.resolution,
      aspect_ratio: existing.aspect_ratio, duration: existing.duration, reused: true,
    })
    doneCodes.add(shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, user: 'admin', submitted }, null, 2))
    console.log('skip', shot.code, 'already', existing.id, existing.status)
    continue
  }
  const contentRefs = refs(...shot.assets)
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
    episode_number: shot.episode,
    reference_mode: 'multiple',
    reference_image_urls: contentRefs.map((r) => r.url),
    content_refs: contentRefs,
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
    code: shot.code,
    title: shot.title,
    episode: shot.episode,
    id: row.id,
    status: row.status,
    provider: row.provider,
    model: row.model,
    resolution: row.resolution,
    aspect_ratio: row.aspect_ratio,
    duration: row.duration,
    config_id: row.config_id,
    prompt_len: body.prompt.length,
    refs: shot.assets.map((k) => LABELS[k]),
  })
  doneCodes.add(shot.code)
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, user: 'admin', submitted }, null, 2))
  console.log('submitted', shot.code, 'ep', shot.episode, 'id', row.id, 'status', row.status, 'provider', row.provider, 'prompt_len', body.prompt.length)
  if (row.provider !== 'jimeng_web') throw new Error(`expected jimeng_web, got ${row.provider}`)
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true,
  drama_id: DRAMA_ID,
  episode_ids: { 2: ep2.id, 3: ep3.id },
  user: { id: admin.id, username: admin.username },
  model: MODEL,
  resolution: RESOLUTION,
  aspect_ratio: ASPECT,
  outfit: '祝小萤·许家藕粉旧衣',
  submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status).join(' '))
