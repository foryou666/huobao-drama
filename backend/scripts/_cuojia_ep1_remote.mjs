/**
 * 《错嫁有喜》第1集：admin + 通道4 Seedance 2.5 480p 9:16。
 * 王斌分镜语法 + 台词驱动，禁止空镜。
 * 线上：cd /opt/hongguoduanju/backend && npx tsx scripts/_cuojia_ep1_remote.mjs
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
const OUT = process.env.CUOJIA_EP1_OUT || path.join(APP, 'data/tmp/cuojia-ep1-jobs.json')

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
const ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=1 AND deleted_at IS NULL').get(DRAMA_ID)
if (!ep) throw new Error('第1集不存在')
console.log('drama', drama.id, drama.title, 'episode', ep.id, ep.title)

const EP1_SCRIPT = `第1集 傻子
【场景 1】外. 许家后院 · 白日　出场：祝小萤、许非墨、宾客甲、宾客乙、满院宾客
△ 酒杯砸在青石板上，碎了一地。满院宾客齐刷刷回头。
△ 祝小萤站在月亮门口，裙角全是泥，笑得眼睛发亮。
祝小萤（大声）："许非墨！小萤十八岁了——"
许非墨（冷声）："闭嘴。"
△ 满院静了。有人低头，有人掩嘴。
宾客甲（低声）："这就是许家那个傻子未婚妻？"
宾客乙（更低）："九岁就傻了。许大人怎么可能娶她。"
祝小萤（认真地）："许非墨，小萤没有记错。"
祝小萤（掰着手指）："青梅熟一次，小萤记一次。熟了七次了。"
许非墨（一字一顿）："是等十八年。你记错了，傻子。"
祝小萤（摇头）："小萤没记错。小萤天天数。"
宾客甲（笑）："许大人，这傻子还认死理呢。"
宾客乙（跟着笑）："大人，这亲事该退了。"
祝小萤（认真地）："不退。"
△ 许非墨没接话，转身就走，袖角扫过她的手背。
祝小萤（追了半步）："许非墨，小萤——"
△ 宾客重新说笑起来，没有一个人看她。
祝小萤（小声）："……可小萤真的数过的。"
△ 她把衣角绞出了褶。
【场景 2】外. 许家廊下 · 黄昏　出场：祝小萤、许非墨、随从
△ 灯影初上。小萤抱着褪了色的小花包袱，缩在廊柱后。
随从（压低声音）："大人，宿州的事，要不要跟祝姑娘说一声？"
许非墨（头也没回）："跟她说？"
许非墨（冷笑）："她像条狗，会闻着味跟到宿州去。"
随从（忍不住）："姑娘盼了您十八年。"
许非墨（顿）："我没让她盼。"
△ 包袱角被攥出五道褶。
随从（小心）："那祝姑娘……"
许非墨："让她在许家待着。"
许非墨（补一句）："带出去，丢人。"
随从（不敢再问）："是。"
△ 许非墨走了。小萤从廊柱后慢慢走出来。
祝小萤（小声）："宿州。"
【场景 3】内. 祝小萤的屋子 · 夜　出场：祝小萤
△ 小花包袱摊在床上。络子、剪刀、碎布，一样一样塞进去。
祝小萤（一样一样数）："络子带上了——"
祝小萤（举起来看了看）："小萤打的络子，是最好看的。"
△ 她掀开枕头，底下压着一只小银锁，边角烧黑了一块，也塞进包袱最底下。
△ 她把包袱往背上一甩，回头看了看屋子。
祝小萤（认真地）："这里的东西，都不是小萤的。"
△ 她转身就跑。空屋子的门，在身后咣当撞开。
【场景 4】外. 许家角门 · 夜　出场：祝小萤、门房
△ 小萤一路小跑，廊下的灯笼被她撞得直晃。
门房（探头出来）："祝姑娘？您上哪去？"
祝小萤（回头摆手）："我去宿州啦！"
门房（愣住）："宿州？大人在家啊——"
祝小萤（已经跑远）："他不在！他要去宿州的！"
△ 她跑出角门，步子一路轻快。
祝小萤（越想越高兴）："这次是小萤先走的。"
祝小萤（笑得眼睛弯了）："等你到了宿州，看见小萤早就在那儿——"
祝小萤："你一定傻眼。"
△ 她的背影消失在巷口。
祝小萤（内心OS）："没关系的。小萤有很多时间，都可以拿来等你呀。"
钩子：渡口。船夫问她去哪，她掰着手指念了三遍，念出一个字——"州"。
`

const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(
  EP1_SCRIPT, EP1_SCRIPT, '第1集 傻子', now, ep.id,
)
console.log('updated ep1 script', EP1_SCRIPT.length)

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}

function pickCostume(name) {
  const row = db.prepare(`
    SELECT id, name, url, local_path FROM assets
    WHERE drama_id=? AND type='costume' AND name=? AND deleted_at IS NULL LIMIT 1
  `).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('costume missing: ' + name)
  return { ...row, url: urlOf(row) }
}

function pickChar(name) {
  const row = db.prepare(`
    SELECT id, name, image_url, local_path FROM characters
    WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1
  `).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('character missing: ' + name)
  return { ...row, url: urlOf(row) }
}

function pickScene(location, time) {
  const row = db.prepare(`
    SELECT id, location, time, image_url, local_path FROM scenes
    WHERE drama_id=? AND location=? AND deleted_at IS NULL
      AND (? IS NULL OR time=?)
    LIMIT 1
  `).get(DRAMA_ID, location, time || null, time || null)
    || db.prepare(`
      SELECT id, location, time, image_url, local_path FROM scenes
      WHERE drama_id=? AND location=? AND deleted_at IS NULL LIMIT 1
    `).get(DRAMA_ID, location)
  if (!row || !urlOf(row)) throw new Error('scene missing: ' + location)
  return { ...row, url: urlOf(row) }
}

function pickProp(name) {
  const row = db.prepare(`
    SELECT id, name, image_url, local_path FROM props
    WHERE drama_id=? AND name=? AND deleted_at IS NULL LIMIT 1
  `).get(DRAMA_ID, name)
  if (!row || !urlOf(row)) throw new Error('prop missing: ' + name)
  return { ...row, url: urlOf(row) }
}

const ASSETS = {
  yard: pickScene('许家后院', '白日'),
  corridor: pickScene('许家廊下', '黄昏'),
  room: pickScene('祝小萤的屋子', null),
  gate: pickScene('许家角门', '夜'),
  xyMud: pickCostume('祝小萤·许家藕粉沾泥'),
  xyOld: pickCostume('祝小萤·许家藕粉旧衣'),
  xfm: pickCostume('许非墨·青年官员常服'),
  guestA: pickChar('宾客甲'),
  guestB: pickChar('宾客乙'),
  crowd: pickCostume('满院宾客·群像'),
  servant: pickChar('随从'),
  porter: pickChar('门房'),
  bundle: pickProp('碎花包'),
  knot: pickProp('同心络'),
  lock: pickProp('小银锁'),
}

const LABELS = {
  yard: '许家后院·白日',
  corridor: '许家廊下·黄昏',
  room: '祝小萤的屋子',
  gate: '许家角门·夜',
  xyMud: '祝小萤（藕粉交领长裙，裙角袖口沾泥，十八岁，双丫髻）',
  xyOld: '祝小萤（藕粉旧衣，洗旧褪色，十八岁，双丫髻）',
  xfm: '许非墨（青年官员常服，冷薄）',
  guestA: '宾客甲',
  guestB: '宾客乙',
  crowd: '满院宾客',
  servant: '随从',
  porter: '门房',
  bundle: '碎花包袱',
  knot: '红色同心络',
  lock: '边角烧黑的小银锁',
}

const CHAR_KEYS = new Set(['xyMud', 'xyOld', 'xfm', 'guestA', 'guestB', 'crowd', 'servant', 'porter'])
const SCENE_KEYS = new Set(['yard', 'corridor', 'room', 'gate'])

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
明清中等人家宅院，三维CG写实，虚幻引擎级材质：青石、灰瓦、旧绸、泥土。白日硬光；廊下黄昏灯笼暖光；屋子与角门是夜，一盏油灯/灯笼，不要恐怖片打光。

[风格]
三维CG写实古装短剧、竖屏9:16、红果短剧节奏、台词驱动、正反打硬切。角色必须长成参考图里的同一个人：祝小萤十八岁清秀痴气不是幼童，许非墨冷薄青年官员。禁止真人实拍，禁止二次元大眼，禁止横屏，禁止风景空镜，禁止无台词气氛镜头，禁止慢动作抒情，禁止走路过场不说话。每个镜头必须有台词，或在0.4秒内立刻接上台词。口型必须对准正在说的那一句。宾客甲乙面孔锁定参考图，不要和许非墨撞脸。`

const SHOTS = [
  {
    code: '1-1A',
    duration: 15,
    assets: ['yard', 'xyMud', 'xfm', 'guestA', 'guestB', 'crowd'],
    title: '砸杯·十八岁·闭嘴',
    prompt: `[分镜编号]：1-1A｜砸杯·十八岁·闭嘴
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
日，外景，许家后院。青石板、月亮门、灰瓦白墙、中等人家酒宴。第一帧酒杯已经砸碎，不许院子空镜起幅。

[人物站位与轴线]
祝小萤：十八岁，藕粉交领长裙裙角全是泥，站在月亮门口，笑得眼睛发亮。
许非墨：青年官员常服，立于酒桌前，冷、薄、不看她。
宾客甲乙与满院宾客围桌，听见砸杯齐刷刷回头。
轴线：碎杯—小萤—许非墨正反打，硬切。

[人物、动作与台词]
【镜头1·砸杯喊十八岁 / 中近景】
【35mm｜低机位扫碎瓷再抬到小萤｜常速硬切｜前景碎杯，中景她站在月亮门，裙角沾泥｜焦点锁祝小萤嘴】
祝小萤（大声，口型张满）：“许非墨！小萤十八岁了——”

【镜头2·闭嘴 / 近景】
【85mm｜正面偏侧拍许非墨｜常速定机｜他连眼皮都懒得抬｜焦点锁许非墨】
许非墨（冷声，字短）：“闭嘴。”

【镜头3·傻子未婚妻 / 近景】
【85mm｜侧拍宾客甲对宾客乙耳语｜常速定机｜掩嘴，眼睛却盯小萤｜焦点锁宾客甲嘴】
宾客甲（低声，讥）：“这就是许家那个傻子未婚妻？”

【镜头4·九岁就傻了 / 近景】
【85mm｜拍宾客乙｜常速定机｜更低更损｜焦点锁宾客乙】
宾客乙（更低）：“九岁就傻了。许大人怎么可能娶她。”

【镜头5·没有记错 / 近景】
【85mm｜正面拍祝小萤｜常速轻推｜她认真，完全听不懂羞辱｜焦点锁眼睛】
祝小萤（认真地）：“许非墨，小萤没有记错。”

【镜头6·收在她沾泥裙角 / 中近景】
【50mm｜微俯，小萤站月亮门，身后宾客窃笑｜常速定机｜不给空院子｜焦点锁祝小萤】
她仍看着许非墨，下一句已经吸气要说——尾帧不停在风景。

[镜头语言]
砸杯喊十八岁 → 闭嘴 → 宾客甲讥 → 宾客乙损 → 没有记错 → 月亮门收。

${STYLE}`,
  },
  {
    code: '1-1B',
    duration: 15,
    assets: ['yard', 'xyMud', 'xfm', 'guestA', 'guestB', 'crowd'],
    title: '青梅七次·不退',
    prompt: `[分镜编号]：1-1B｜青梅七次·不退
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一许家后院白日。酒宴未散。节奏继续快，禁止端着杯子闲逛的空动作。

[人物站位与轴线]
祝小萤对许非墨掰手指；许非墨一字一顿训她；宾客甲乙起哄劝退。
轴线：小萤—许非墨正反打，宾客作为刺耳声源切入。

[人物、动作与台词]
【镜头1·青梅七次 / 近景】
【85mm｜拍祝小萤掰手指｜常速定机｜认真计数，不是卖萌｜焦点锁手指再锁嘴】
祝小萤（掰着手指）：“青梅熟一次，小萤记一次。熟了七次了。”

【镜头2·等十八年 / 特写】
【100mm｜拍许非墨｜常速定机｜薄唇，每个字砸下去｜焦点锁嘴与眼】
许非墨（一字一顿）：“是等十八年。你记错了，傻子。”

【镜头3·天天数 / 近景】
【85mm｜拍祝小萤摇头｜常速定机｜她不生气，只是否认｜焦点锁祝小萤】
祝小萤（摇头）：“小萤没记错。小萤天天数。”

【镜头4·认死理 / 近景】
【85mm｜拍宾客甲笑｜常速定机｜对着许非墨，不看小萤｜焦点锁宾客甲】
宾客甲（笑）：“许大人，这傻子还认死理呢。”

【镜头5·该退了 / 近景】
【85mm｜拍宾客乙跟着笑｜常速定机｜起哄｜焦点锁宾客乙】
宾客乙（跟着笑）：“大人，这亲事该退了。”

【镜头6·不退 / 特写收尾】
【100mm｜正面拍祝小萤｜常速轻推｜认真到发亮，没有哭｜焦点锁眼睛】
祝小萤（认真地）：“不退。”

[镜头语言]
青梅七次 → 等十八年 → 天天数 → 认死理 → 该退了 → 不退。

${STYLE}`,
  },
  {
    code: '1-1C',
    duration: 10,
    assets: ['yard', 'xyMud', 'xfm', 'guestA', 'crowd'],
    title: '袖扫·数过的',
    prompt: `[分镜编号]：1-1C｜袖扫·数过的
时长：约 10s｜镜头数：4 个｜画幅：9:16 竖屏｜3D

[场景空间]
同一许家后院。许非墨已经要走。禁止无声走路空镜，转身必须叠她的喊。

[人物站位与轴线]
许非墨从她身边擦过；祝小萤追半步；宾客重新说笑，没有人看她。
轴线：袖口擦手背 → 她的追喊 → 她被留下。

[人物、动作与台词]
【镜头1·袖扫追喊 / 中近景】
【50mm｜侧跟许非墨袖角扫过她手背｜常速硬切｜她追半步，口型已经张开｜焦点锁手背再锁她嘴】
祝小萤（追了半步）：“许非墨，小萤——”

【镜头2·没人看她 / 中景】
【35mm｜宾客重新说笑，背对她｜常速定机｜她停在画面中心，无人接话｜焦点锁祝小萤】
宾客甲（背对她，笑声里带过，不要特写空桌）：“哈哈……”

【镜头3·数过的 / 近景】
【85mm｜拍祝小萤｜常速轻推｜小声，像跟自己确认｜焦点锁嘴】
祝小萤（小声）：“……可小萤真的数过的。”

【镜头4·绞衣角 / 特写】
【100mm｜拍她把藕粉衣角绞出褶｜常速定机｜尾音还在｜焦点锁绞紧的手指】
她仍看着许非墨走掉的方向。不要黑场。

[镜头语言]
袖扫追喊 → 宾客不看她 → 数过的 → 绞衣角。

${STYLE}`,
  },
  {
    code: '1-2A',
    duration: 15,
    assets: ['corridor', 'xyOld', 'xfm', 'servant', 'bundle'],
    title: '廊下像条狗·宿州',
    prompt: `[分镜编号]：1-2A｜廊下像条狗·宿州
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏｜3D

[场景空间]
黄昏，外景，许家廊下。灯影初上，红灯笼，廊柱。第一帧随从已经贴着许非墨说话，不许空廊建立镜头。

[人物站位与轴线]
许非墨走在廊上，头也不回。随从侧后半步。祝小萤藕粉旧衣，抱着褪色碎花包袱，缩在廊柱后偷听。
轴线：随从—许非墨耳语正反打，最后切柱后小萤。

[人物、动作与台词]
【镜头1·要不要说 / 近景】
【85mm｜拍随从贴着大人｜常速定机｜压低声音｜焦点锁随从】
随从（压低声音）：“大人，宿州的事，要不要跟祝姑娘说一声？”

【镜头2·跟她说 / 近景】
【85mm｜拍许非墨后侧脸，头也不回｜常速定机｜焦点锁许非墨】
许非墨（头也没回）：“跟她说？”

【镜头3·像条狗 / 特写】
【100mm｜拍许非墨冷笑｜常速定机｜薄凉｜焦点锁嘴】
许非墨（冷笑）：“她像条狗，会闻着味跟到宿州去。”

【镜头4·盼了十八年 / 近景】
【85mm｜拍随从｜常速定机｜忍不住｜焦点锁随从】
随从（忍不住）：“姑娘盼了您十八年。”

【镜头5·没让她盼·丢人 / 近景】
【85mm｜拍许非墨｜常速定机｜顿一下再补刀，两句连着说完｜焦点锁许非墨】
许非墨（顿）：“我没让她盼。让她在许家待着。带出去，丢人。”

【镜头6·是 / 近景】
【50mm｜随从欠身，许非墨已经往前走｜常速硬切｜不要跟拍走路｜焦点锁随从】
随从（不敢再问）：“是。”

【镜头7·宿州 / 近景收尾】
【85mm｜廊柱后祝小萤抱碎花包袱走出来｜常速轻推｜包袱角被攥出褶｜焦点锁她嘴】
祝小萤（小声）：“宿州。”

[镜头语言]
要不要说 → 跟她说 → 像条狗 → 盼十八年 → 丢人 → 是 → 宿州。

${STYLE}`,
  },
  {
    code: '1-3A',
    duration: 15,
    assets: ['room', 'xyOld', 'bundle', 'knot', 'lock'],
    title: '络子银锁·都不是小萤的',
    prompt: `[分镜编号]：1-3A｜络子银锁·都不是小萤的
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏｜3D

[场景空间]
夜，内景，祝小萤的屋子。狭小空荡，木床木桌，一盏油灯。第一帧她已经在往碎花包袱里塞东西，不许空房间巡游。参考图若偏白天，改成夜、油灯，建筑陈设锁定。

[人物站位与轴线]
祝小萤一人，藕粉旧衣，床边打包。动作必须跟着她的数数台词，禁止无声整理蒙太奇。

[人物、动作与台词]
【镜头1·络子带上了 / 近景】
【50mm｜拍她把红色同心络塞进碎花包袱｜常速定机｜口型同步｜焦点锁络子与嘴】
祝小萤（一样一样数）：“络子带上了——”

【镜头2·最好看的 / 近景】
【85mm｜她举起络子看一眼再放下｜常速定机｜真心觉得好看｜焦点锁络子再锁眼睛】
祝小萤（举起来看了看）：“小萤打的络子，是最好看的。”

【镜头3·小银锁 / 特写】
【100mm｜掀枕头，边角烧黑的小银锁｜常速硬切｜她边塞边说话，不许哑巴塞东西｜焦点锁银锁】
祝小萤（认真，像交代自己）：“小锁也带上了。”

【镜头4·都不是小萤的 / 中近景】
【50mm｜她把包袱往背上一甩，回头看空屋子｜常速定机｜焦点锁她】
祝小萤（认真地）：“这里的东西，都不是小萤的。”

【镜头5·跑出门 / 中景收尾】
【35mm｜她转身就跑，空屋子的门在身后咣当撞开｜常速硬切｜尾句余音还在｜焦点锁门口】
不要黑场，不要空房间停留。

[镜头语言]
络子带上了 → 最好看的 → 银锁 → 都不是小萤的 → 跑出门。

${STYLE}`,
  },
  {
    code: '1-4A',
    duration: 15,
    assets: ['gate', 'xyOld', 'porter', 'bundle'],
    title: '角门去宿州·你一定傻眼',
    prompt: `[分镜编号]：1-4A｜角门去宿州·你一定傻眼
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜3D

[场景空间]
夜，外景，许家角门。灯笼，巷口青石。第一帧门房已经探头，小萤抱碎花包袱到了门口，禁止先跑一长段无声过场。

[人物站位与轴线]
门房从角门里探头。祝小萤边跑边回头说话，步子轻快，越说越高兴。
轴线：门房—小萤正反打，最后她背影进巷口。

[人物、动作与台词]
【镜头1·上哪去 / 中近景】
【50mm｜角门里门房探头｜常速硬切｜灯笼晃一下｜焦点锁门房】
门房（探头出来）：“祝姑娘？您上哪去？”

【镜头2·我去宿州啦 / 近景】
【85mm｜她回头摆手，包袱颠一下｜常速定机｜笑着跑｜焦点锁祝小萤】
祝小萤（回头摆手）：“我去宿州啦！”

【镜头3·大人在家 / 近景】
【85mm｜拍门房愣住｜常速定机｜焦点锁门房】
门房（愣住）：“宿州？大人在家啊——”

【镜头4·他要去宿州 / 中近景】
【50mm｜她已经跑远，回头喊｜常速硬切｜不要长段跟拍无声奔跑｜焦点锁她嘴】
祝小萤（已经跑远）：“他不在！他要去宿州的！”

【镜头5·小萤先走的 / 近景】
【85mm｜巷口侧拍她越跑越高兴｜常速轻推｜焦点锁笑眼】
祝小萤（越想越高兴）：“这次是小萤先走的。等你到了宿州，看见小萤早就在那儿——”

【镜头6·你一定傻眼 / 中景收尾】
【50mm｜她背影消失在巷口，灯笼还在晃｜常速定机｜口型收在最后一句｜焦点锁背影】
祝小萤：“你一定傻眼。”
（极轻内心OS叠在脚步里，不要另开空镜）：“没关系的。小萤有很多时间，都可以拿来等你呀。”
不要黑场。钩在「傻眼」和巷口消失。

[镜头语言]
上哪去 → 去宿州啦 → 大人在家 → 他要去宿州 → 小萤先走 → 你一定傻眼。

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
      code: shot.code,
      title: shot.title,
      id: existing.id,
      status: existing.status,
      provider: existing.provider,
      model: existing.model,
      resolution: existing.resolution,
      aspect_ratio: existing.aspect_ratio,
      duration: existing.duration,
      reused: true,
    })
    doneCodes.add(shot.code)
    fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', submitted }, null, 2))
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
    episode_number: 1,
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
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: DRAMA_ID, episode_id: ep.id, user: 'admin', submitted }, null, 2))
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'model', row.model, 'prompt_len', body.prompt.length)
  if (row.provider !== 'jimeng_web') {
    throw new Error(`expected jimeng_web, got ${row.provider}`)
  }
}

fs.writeFileSync(OUT, JSON.stringify({
  ok: true,
  drama_id: DRAMA_ID,
  episode_id: ep.id,
  user: { id: admin.id, username: admin.username },
  model: MODEL,
  resolution: RESOLUTION,
  aspect_ratio: ASPECT,
  submitted,
}, null, 2))
console.log('DONE shots', submitted.map((s) => s.code + '#' + s.id + ':' + s.status).join(' '))
