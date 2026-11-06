/**
 * 《错嫁有喜》续集 81–83：Seedance 2.0 / 480p
 * 全镜挂三维角色 + 音色；洛子戏强制挂同心络道具。
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.CUOJIA_APP || '/opt/hongguoduanju'
const API = process.env.CUOJIA_API || 'http://127.0.0.1:5679/api/v1'
const DRAMA_ID = 44
const MODEL = 'jimeng-video-seedance-2.0'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const WAIT_MS = 62000
const HEI_PATH = 'static/system/jimeng-s25-discount-ref.mp4'
const LUOZI = 'static/props/490a89fa-1484-4fb4-81c2-740b722831b5.jpg'
const OUT = path.join(APP, 'data/tmp/cuojia-ep81-83.json')

process.chdir(path.join(APP, 'backend'))
function loadEnvFile(p) {
  if (!fs.existsSync(p)) return
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
    if (!m) continue
    let v = m[2].replace(/^["']|["']$/g, '').trim()
    if (!(m[1] in process.env) || !String(process.env[m[1]] || '').trim()) process.env[m[1]] = v
  }
}
loadEnvFile(path.join(APP, 'backend/.env'))
loadEnvFile(path.join(APP, 'deploy/.env'))

const { signUserToken } = await import(pathToFileURL(path.join(APP, 'backend/src/middleware/auth.ts')).href)
const db = new Database(path.join(APP, 'data/huobao_drama.db'))
const admin = db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE username='admin' AND role='admin' LIMIT 1").get()
  || db.prepare("SELECT id, username, display_name, role, credits_balance FROM users WHERE role='admin' ORDER BY id LIMIT 1").get()
if (!admin) throw new Error('找不到 admin')

function urlOf(row) {
  const raw = String(row?.local_path || row?.url || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/') || raw.startsWith('asset://')) return raw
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
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function pickVoice(name) {
  const row = db.prepare("SELECT id, name, url, local_path FROM assets WHERE drama_id=? AND type='voice' AND name=? AND deleted_at IS NULL LIMIT 1").get(DRAMA_ID, name)
  if (!row || !urlOf(row)) return null
  return { ...row, url: urlOf(row) }
}
function parseOutfits(raw) {
  if (!raw) return []
  try {
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    return Array.isArray(j) ? j : []
  } catch { return [] }
}
function sparkRewrite(url) {
  const raw = String(url || '').trim()
  if (!raw || raw.startsWith('asset://')) return raw
  const base = raw.split('/').pop()
  const chars = db.prepare("SELECT reference_images FROM characters WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')").all(DRAMA_ID)
  for (const ch of chars) {
    for (const outfit of parseOutfits(ch.reference_images)) {
      const candidates = [outfit, ...(outfit.candidates || [])]
      for (const c of candidates) {
        const u = String(c.url || c.spark_hub_certified_url || '')
        const aid = c.spark_hub_asset_id || outfit.spark_hub_asset_id
        const st = String(c.spark_hub_asset_status || outfit.spark_hub_asset_status || '').toLowerCase()
        if (!aid || (st && st !== 'active')) continue
        if (u === raw || u.endsWith(base) || raw.endsWith(path.posix.basename(u))) return `asset://${aid}`
      }
    }
  }
  return raw
}
function ensureEpisode(num, title, body) {
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19)
  let ep = db.prepare('SELECT id, episode_number, title FROM episodes WHERE drama_id=? AND episode_number=? AND deleted_at IS NULL').get(DRAMA_ID, num)
  const full = `第${num}集 ${title}\n${body}`.trim()
  if (!ep) {
    const info = db.prepare(`INSERT INTO episodes (drama_id, episode_number, title, content, script_content, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)`).run(DRAMA_ID, num, `第${num}集 ${title}`, full, full, now, now)
    ep = { id: Number(info.lastInsertRowid), episode_number: num, title: `第${num}集 ${title}` }
    console.log('created episode', ep.id, num)
  } else {
    db.prepare('UPDATE episodes SET content=?, script_content=?, title=?, updated_at=? WHERE id=?').run(full, full, `第${num}集 ${title}`, now, ep.id)
  }
  return ep
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕、无花字、无水印。无特效。无BGM压过人声。台词只出声，屏幕上不许出现任何文字。
禁止眼睛发光、禁止瞳孔闪金光。眼睛正常人眼。

[画风]
红果竖屏三维CG短剧。角色必须是三维渲染模型：皮肤光滑细腻带高光，五官精致立体略美型，有轮廓光。
禁止真人实拍，禁止二次元卡通，禁止Q版。竖屏9:16、正反打硬切。
禁止横屏，禁止风景空镜。每个镜头第一帧就要有人在说话，或0.3秒内立刻接上台词。

[强制一致]
同一人物全镜必须跟对应参考图同一张脸、同一套衣。禁止换脸。
许非墨≠徐风清≠管家。红雪≠祝小萤。洒墨是男小厮。
洛子必须跟同心络道具参考同一编法外形；半只旧洛子只是缺半边、线头起毛，禁止换成香囊绣球。
禁止两人对白机械复读同一句（如甲说不苦乙再说不苦）。

[强制情绪]
禁止播音腔，禁止面无表情念词，禁止闭嘴配音。口型对准正在说的那一句。有@音频则跟音色。一句一镜。

[强制音效]
每镜必须有环境音效。`

const xy = pickCostume('祝小萤·立春月白·三维短剧')
const xfq = pickCostume('徐风清·知府常服·三维短剧')
const xfm = pickCostume('许非墨·三维短剧')
const hx = pickCostume('红雪·定妆·三维短剧')
const sm = pickCostume('洒墨·定妆·三维短剧')
const gj = pickCostume('管家·定妆·三维短剧')
const gm = pickCostume('徐老夫人·定妆·三维短剧')

const scRoom = pickScene('新房', '夜') || pickScene('徐家内室', '夜')
const scLang = pickScene('徐府廊下', '白日')
const scGate = pickScene('徐府门口', '白日')
const scHall = pickScene('徐府正堂', '白日')
const scEast = pickScene('徐府东院', '夜') || pickScene('徐府东院', '白日')

const vXy = pickVoice('祝小萤的声音')
const vXfq = pickVoice('徐风清的声音')
const vXfm = pickVoice('许非墨的声音')
const vHx = pickVoice('红雪的声音')
const vSm = pickVoice('洒墨的声音')
const vGj = pickVoice('管家的声音')
const vGm = pickVoice('徐老夫人的声音')

const A = {
  xy: { key: 'xy', label: '祝小萤·立春月白·三维短剧', url: sparkRewrite(xy.url), who: '祝小萤', desc: '十八岁女主，立春月白交领长裙；脸服装必须跟参考图同一人；心智已稳但仍口吻直白认物' },
  xfq: { key: 'xfq', label: '徐风清·知府常服·三维短剧', url: sparkRewrite(xfq.url), who: '徐风清', desc: '二十八岁曲州知府，深青织金常服温润；不是许非墨；必须男声' },
  xfm: { key: 'xfm', label: '许非墨·三维短剧', url: sparkRewrite(xfm.url), who: '许非墨', desc: '深黑官常服冷清；不是徐风清；必须男声' },
  hx: { key: 'hx', label: '红雪·定妆·三维短剧', url: sparkRewrite(hx.url), who: '红雪', desc: '豆沙红丫鬟装；不是祝小萤' },
  sm: { key: 'sm', label: '洒墨·定妆·三维短剧', url: sparkRewrite(sm.url), who: '洒墨', desc: '蓝灰短褐小厮男；禁止女声' },
  gj: { key: 'gj', label: '管家·定妆·三维短剧', url: sparkRewrite(gj.url), who: '管家', desc: '青灰长袍总管；不是许家族叔' },
  gm: { key: 'gm', label: '徐老夫人·定妆·三维短剧', url: sparkRewrite(gm.url), who: '徐老夫人', desc: '七十岁银白发髻金钗深褐织金；嘴凶心软' },
  luozi: { key: 'luozi', label: '同心络', url: LUOZI, who: '洛子', desc: '手工丝线同心结洛子；成片必须是这只外形' },
  scRoom: scRoom ? { key: 'scRoom', label: `${scRoom.location}·${scRoom.time}`, url: scRoom.url, who: '场景', desc: '新房空间陈设' } : null,
  scLang: scLang ? { key: 'scLang', label: `${scLang.location}·${scLang.time}`, url: scLang.url, who: '场景', desc: '廊下空间' } : null,
  scGate: scGate ? { key: 'scGate', label: `${scGate.location}·${scGate.time}`, url: scGate.url, who: '场景', desc: '门口空间' } : null,
  scHall: scHall ? { key: 'scHall', label: `${scHall.location}·${scHall.time}`, url: scHall.url, who: '场景', desc: '正堂空间' } : null,
  scEast: scEast ? { key: 'scEast', label: `${scEast.location}·${scEast.time}`, url: scEast.url, who: '场景', desc: '东院空间' } : null,
}

for (const [k, v] of Object.entries(A)) {
  if (!v) continue
  if (['xy', 'xfq', 'xfm', 'hx', 'sm', 'gj', 'gm'].includes(k) && !String(v.url).startsWith('asset://')) {
    throw new Error('未认证: ' + k + ' ' + v.url)
  }
}
console.log('assets ok', Object.fromEntries(Object.entries(A).filter(([, v]) => v).map(([k, v]) => [k, v.url])))
console.log('credits', admin.credits_balance, 'model', MODEL)

const epBodies = {
  81: '你别走\n新房五更怕再被扔下；廊下喂粥摸耳朵。',
  82: '墙外有人\n许非墨还半只洛子认输；小萤当众揭旧伤不跟人走。',
  83: '这次没认错\n祖母正堂；东院若又傻了；新房压名吹灯。',
}
const epRows = {
  81: ensureEpisode(81, '你别走', epBodies[81]),
  82: ensureEpisode(82, '墙外有人', epBodies[82]),
  83: ensureEpisode(83, '这次没认错', epBodies[83]),
}

const V = { xy: vXy, xfq: vXfq, xfm: vXfm, hx: vHx, sm: vSm, gj: vGj, gm: vGm }

const SHOTS = [
  {
    ep: 81, code: '81-1A', title: '你又走了', duration: 18,
    cast: ['xy', 'xfq', 'scRoom'], voices: ['xy', 'xfq'], first: '祝小萤',
    space: '五更将亮，新房。第一句必须祝小萤先开口。徐风清端热水进门。禁止空镜。',
    body: `【镜头1·夫君你又走了 / 近景】
【85mm｜祝小萤急坐起抓空枕｜常速硬切｜焦点锁祝小萤】
祝小萤（急）：“夫君？你又走了？”

【镜头2·打水没出屋 / 近景】
【85mm｜徐风清低声，端盆｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“打水。没出屋。”

【镜头3·上次也这么说 / 近景】
【85mm｜祝小萤哑声盯他｜常速硬切｜焦点锁祝小萤】
祝小萤（哑声）：“上次也这么说。”

【镜头4·说完走了一夜 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（盯着他）：“说完，你就走了一夜。”

【镜头5·那一晚是我错 / 近景】
【85mm｜徐风清蹲下｜常速硬切｜焦点锁徐风清】
徐风清（哑声）：“那一晚是我错。今日你要什么。”

【镜头6·不要认错只要袖子 / 近景收尾】
【85mm｜祝小萤抓住他袖口｜常速硬切｜焦点锁袖口与手】
祝小萤（认真地）：“小萤不要你认错。”
祝小萤（伸手抓住他袖口）：“小萤要你把袖子留下。”`,
  },
  {
    ep: 81, code: '81-1B', title: '绕死结', duration: 15,
    cast: ['xy', 'xfq', 'scRoom'], voices: ['xy', 'xfq'], first: '徐风清',
    space: '新房。袖口缠腕。禁止空镜。禁止对白复读同一句。',
    body: `【镜头1·只留袖子 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（顿）：“只留袖子？”

【镜头2·人就不能溜 / 近景】
【85mm｜祝小萤摇头缠袖｜常速硬切｜焦点锁祝小萤】
祝小萤（摇头）：“袖子在，人就不能溜。”
祝小萤（缠紧）：“缠住了。你自己解不开。”

【镜头3·解不开就解不开 / 近景】
【85mm｜徐风清看缠在一起的布｜常速硬切｜焦点锁两人手腕】
徐风清（看着缠在一起的布）：“好。解不开就解不开。”

【镜头4·天亮也不许走 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（小声）：“天亮了也不许走。粥都要一起喝。”

【镜头5·我添糖 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“那就一起。我添糖。”

【镜头6·用箱子堵门 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（抬眼）：“你要是再消失——”
祝小萤（想了想）：“小萤用箱子堵门。自己坐在门槛上。”

【镜头7·换我等你醒 / 近景收尾】
【85mm｜徐风清拨开额发｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“这次换我等你醒。你睡着，我都不踏出门槛。”`,
  },
  {
    ep: 81, code: '81-2A', title: '心跳得乱', duration: 17,
    cast: ['xy', 'xfq', 'hx', 'sm', 'scLang'], voices: ['xy', 'xfq', 'sm'], first: '洒墨',
    space: '清晨徐府廊下。祝小萤腕上缠着徐风清半截衣袖。禁止空镜。',
    body: `【镜头1·大人还剩半条命 / 近景】
【85mm｜洒墨挤眉｜常速硬切｜焦点锁洒墨】
洒墨（挤眉）：“夫人醒了？大人还剩半条命吗。”

【镜头2·闭嘴送粥 / 近景】
【85mm｜红雪瞪｜常速硬切｜焦点锁红雪】
红雪（瞪）：“闭嘴送粥！”

【镜头3·命还在 / 近景】
【85mm｜祝小萤认真，袖口缠腕入画｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“命还在。心跳得乱。”

【镜头4·听得见心跳 / 近景】
【85mm｜洒墨愣｜常速硬切｜焦点锁洒墨】
洒墨（愣）：“您听得见心跳？”

【镜头5·贴着袖口听 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（点头）：“贴着袖口听的。比鼓还响。”

【镜头6·先喝凉了不好 / 近景】
【85mm｜徐风清耳根红｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“先喝。凉了不好。”

【镜头7·你先咽下去 / 近景收尾】
【85mm｜祝小萤喂他一口粥｜常速硬切｜焦点先锁勺再锁嘴】
祝小萤（舀了一勺喂到他嘴边）：“你先。小萤看你咽下去。”`,
  },
  {
    ep: 81, code: '81-2B', title: '摸耳朵', duration: 12,
    cast: ['xy', 'xfq', 'hx', 'sm', 'scLang'], voices: ['xy', 'xfq', 'sm'], first: '洒墨',
    space: '廊下。禁止复读。',
    body: `【镜头1·捂进蜜罐 / 近景】
【85mm｜洒墨后退｜常速硬切｜焦点锁洒墨】
洒墨（小声）：“完了完了，大人被捂进蜜罐里了。”

【镜头2·蜜罐好 / 近景】
【85mm｜红雪踹他｜常速硬切｜焦点锁红雪】
红雪（踹他）：“蜜罐好！比宿州那破罐子强！”

【镜头3·什么罐子 / 近景】
【85mm｜祝小萤回头｜常速硬切｜焦点锁祝小萤】
祝小萤（回头）：“什么罐子。”

【镜头4·酱罐 / 近景】
【85mm｜徐风清立刻｜常速硬切｜焦点锁徐风清】
徐风清（立刻）：“酱罐。厨房新到的。”

【镜头5·耳朵又红了 / 近景】
【85mm｜祝小萤盯耳朵｜常速硬切｜焦点锁徐风清耳根】
祝小萤（盯着他耳朵）：“夫君，你耳朵又红了。”
祝小萤（认真地）：“红的时候，多半在瞒小萤。”

【镜头6·摸得见热 / 近景收尾】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
徐风清（哑声）：“你从哪学的。”
祝小萤（想）：“昨夜里学的。灯灭了，摸得见热。”
祝小萤（补一句）：“以后你瞒我，小萤就摸耳朵。”`,
  },
  {
    ep: 82, code: '82-1A', title: '还洛子', duration: 16,
    cast: ['xfm', 'gj', 'luozi', 'scGate'], voices: ['xfm', 'gj'], first: '许非墨',
    space: '白日徐府门口。案头石墩。必须出现@图片同心络外形的半只旧洛子（线头起毛）。第一句许非墨开口。',
    body: `【镜头1·该还的还了 / 近景】
【85mm｜许非墨哑声下车攥洛子｜常速硬切｜焦点锁许非墨】
许非墨（哑声）：“停。我把该还的还了就走。”

【镜头2·管家为难 / 近景】
【85mm｜管家行礼｜常速硬切｜焦点锁管家】
管家（行礼）：“许大人……喜日喧哗，怕是——”

【镜头3·不进门 / 近景】
【85mm｜许非墨把洛子放石墩｜常速硬切｜焦点锁洛子】
许非墨（把洛子放上石墩）：“不进门。麻烦交给她。”

【镜头4·夫人从前 / 近景】
【85mm｜管家看清｜常速硬切｜焦点锁管家】
管家（看清那半只）：“这不是夫人从前——？”

【镜头5·藏了十年 / 近景收尾】
【85mm｜许非墨松开手｜常速硬切｜焦点锁许非墨】
许非墨（低声）：“她打的。另一半我藏了十年。”
许非墨（松开手）：“整只都该归她。我没资格再捏着。”`,
  },
  {
    ep: 82, code: '82-1B', title: '认输', duration: 15,
    cast: ['xfm', 'xfq', 'gj', 'luozi', 'scGate'], voices: ['xfm', 'xfq'], first: '徐风清',
    space: '门口。徐风清拦门槛。洛子在石墩上。禁止换脸。',
    body: `【镜头1·道喜还是旧账 / 近景】
【85mm｜徐风清平声｜常速硬切｜焦点锁徐风清】
徐风清（平声）：“许大人远来，道喜？还是旧账。”

【镜头2·认输 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁许非墨】
许非墨（抬眼）：“认输。”

【镜头3·输什么 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（顿）：“输什么。”

【镜头4·你把她当命 / 近景】
【85mm｜许非墨笑得很淡｜常速硬切｜焦点锁许非墨】
许非墨（笑得很淡）：“输在我把她当累赘。你把她当命。”

【镜头5·怕黑怕走 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁许非墨】
许非墨（看着徐风清）：“她怕黑，怕人一走就不回，怕碗里是苦的。”

【镜头6·我自己会记住 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“这些，我自己会记住。”

【镜头7·别拿错袖口 / 近景收尾】
【85mm｜许非墨更哑｜常速硬切｜焦点锁许非墨】
许非墨（更哑）：“她认物不认脸。你别让她再拿错一张袖口。”`,
  },
  {
    ep: 82, code: '82-2A', title: '廊柱后的声音', duration: 19,
    cast: ['xy', 'xfm', 'xfq', 'hx', 'luozi', 'scGate'], voices: ['xy', 'xfm'], first: '祝小萤',
    space: '门口。小萤出场捧洛子。洛子必须跟道具同一外形。禁止复读。',
    body: `【镜头1·谁把洛子吹风 / 近景】
【85mm｜祝小萤认真伸手摸洛子｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“谁把小萤的洛子放外边吹风？”

【镜头2·廊柱后的声音 / 近景】
【85mm｜祝小萤抬头看许非墨｜常速硬切｜焦点锁祝小萤】
祝小萤（想了很久）：“你是廊柱后头那个声音。”

【镜头3·小萤 / 近景】
【85mm｜许非墨手指蜷紧｜常速硬切｜焦点锁许非墨】
许非墨（手指蜷紧）：“小萤。”

【镜头4·像狗丢人 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（点头）：“叫许非墨。说过小萤像狗，还说过带出去丢人。”

【镜头5·跪也赎不清 / 近景】
【85mm｜许非墨脸色白｜常速硬切｜焦点锁许非墨】
许非墨（脸色发白）：“那两句，我跪也赎不清。”

【镜头6·洛子收下人不递 / 近景收尾】
【85mm｜祝小萤举洛子｜常速硬切｜焦点锁洛子与脸】
祝小萤（举起洛子）：“洛子小萤收下。人，小萤不往回递。”`,
  },
  {
    ep: 82, code: '82-2B', title: '不跟你走', duration: 18,
    cast: ['xy', 'xfm', 'xfq', 'luozi', 'scGate'], voices: ['xy', 'xfm', 'xfq'], first: '许非墨',
    space: '门口对峙。禁止换脸。',
    body: `【镜头1·不是来要人 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁许非墨】
许非墨（哑声）：“我不是来要人的。”

【镜头2·夫君在这儿 / 近景】
【85mm｜祝小萤看向徐风清｜常速硬切｜焦点锁祝小萤】
祝小萤（看向徐风清）：“那就对了。小萤的夫君在这儿。”
祝小萤（一字一顿）：“徐风清。三个字。比你那两个字，好写。”

【镜头3·待你怎样 / 近景】
【85mm｜许非墨｜常速硬切｜焦点锁许非墨】
许非墨（很轻）：“他待你怎样。”

【镜头4·比青梅还稳 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（想）：“他五更打水都不出门槛。粥里放糖。袖口有小萤绣的虫。”
祝小萤（抬眼）：“比青梅、比甜汤，都稳。”

【镜头5·那就够了 / 近景】
【85mm｜许非墨声线裂开｜常速硬切｜焦点锁许非墨】
许非墨（闭眼再睁，声线裂开）：“那就够了。”
许非墨（对徐风清拱手）：“许某告辞。珍重。”

【镜头6·十八岁对不住 / 近景】
【85mm｜许非墨背影停｜常速硬切｜焦点锁背影】
许非墨（没有回头）：“十八岁那天，酒杯砸在你脚边——对不住。”

【镜头7·不跟你走 / 近景收尾】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“小萤不记仇。可也不跟你走。”
祝小萤（补一句）：“路，小萤自己认得了。”`,
  },
  {
    ep: 82, code: '82-3A', title: '留着后悔', duration: 14,
    cast: ['xy', 'xfq', 'luozi', 'scGate', 'scLang'], voices: ['xy', 'xfq'], first: '祝小萤',
    space: '烟尘远去后廊下。洛子入画。',
    body: `【镜头1·补全洛子 / 中近景】
【50mm｜祝小萤追出门两步扬声｜常速硬切｜焦点锁祝小萤】
祝小萤（大声）：“你那一半自己留着！留着后悔！小萤会把这半只补全！”

【镜头2·塞进掌心 / 近景】
【85mm｜祝小萤把洛子塞进徐风清掌心｜常速硬切｜焦点锁手】
祝小萤（把洛子塞进他掌心）：“那你收着。”

【镜头3·旧声音新袖口 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“还手颤吗。”
祝小萤（摇头）：“不颤。他是旧声音，你是新袖口。”

【镜头4·跟谁过 / 近景收尾】
【85mm｜祝小萤盯他｜常速硬切｜焦点锁祝小萤】
祝小萤（盯着他）：“你先说清楚——小萤姓什么，跟谁过。”
徐风清（一字一顿）：“祝小萤。跟我过。徐府的人。”
祝小萤（把洛子按进他掌纹里）：“收紧了，才不会再弄丢。”`,
  },
  {
    ep: 83, code: '83-1A', title: '破线头也是宝', duration: 17,
    cast: ['xy', 'gm', 'xfq', 'hx', 'luozi', 'scHall'], voices: ['xy', 'gm', 'xfq'], first: '徐老夫人',
    space: '黄昏正堂。洛子在祖母手里。',
    body: `【镜头1·破线头 / 近景】
【85mm｜徐老夫人哼｜常速硬切｜焦点锁徐老夫人】
徐老夫人（哼）：“破线头，也敢进正堂。”

【镜头2·是宝 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“破的也是小萤打的。是宝。”

【镜头3·许家踹门 / 近景】
【85mm｜徐老夫人｜常速硬切｜焦点锁徐老夫人】
徐老夫人（抬眼）：“许家的人踹过门？”

【镜头4·放下就走 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“来过。把东西放下就走了。”

【镜头5·敲他膝盖 / 近景】
【85mm｜徐老夫人冷笑｜常速硬切｜焦点锁徐老夫人】
徐老夫人（冷笑）：“走得倒快。省得我拿拐杖敲他膝盖。”

【镜头6·当年瞎 / 近景】
【85mm｜徐老夫人看小萤｜常速硬切｜焦点锁徐老夫人】
祝小萤（想）：“奶奶敲他做什么。”
徐老夫人（看她）：“敲他当年瞎。把你扔在院子里给人笑。”

【镜头7·提鞋都不配 / 近景收尾】
【85mm｜徐老夫人敲念珠｜常速硬切｜焦点锁徐老夫人】
红雪（小声）：“老夫人，气坏身子……”
徐老夫人（敲念珠）：“我气的是——嫌她傻的人，今日连提鞋都不配。”`,
  },
  {
    ep: 83, code: '83-1B', title: '抓死结', duration: 14,
    cast: ['xy', 'gm', 'xfq', 'scHall'], voices: ['xy', 'gm'], first: '祝小萤',
    space: '正堂。镯子推紧。',
    body: `【镜头1·不傻了 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“小萤现在不傻。苦药吃完了，字也会写了。”

【镜头2·眼睛像灯 / 近景】
【85mm｜徐老夫人拉近盯眼｜常速硬切｜焦点锁两人】
徐老夫人（低声）：“亮了。像灯。”

【镜头3·谁该留 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（点头）：“亮了才看得清，谁该留、谁该走。”

【镜头4·再讨不给 / 近景】
【85mm｜徐老夫人｜常速硬切｜焦点锁徐老夫人】
徐老夫人（忽然压低）：“再有人来讨，你怎么答。”
祝小萤（立刻）：“不给。”

【镜头5·念三个字 / 近景】
【85mm｜祝小萤掰手指｜常速硬切｜焦点锁祝小萤】
徐老夫人（追一句）：“若你自己又糊涂了呢。”
祝小萤（掰手指）：“先摸袖口。再摸镯子。再念三个字——徐、风、清。”

【镜头6·抓死结 / 近景收尾】
【85mm｜徐老夫人推紧镯子｜常速硬切｜焦点锁镯子】
徐老夫人（哑声）：“掉了，打断你腿。听见没有。”
祝小萤（认真地）：“听见。小萤这回抓死结，不抓活套。”`,
  },
  {
    ep: 83, code: '83-2A', title: '刚刚好', duration: 18,
    cast: ['xy', 'xfq', 'luozi', 'scEast'], voices: ['xy', 'xfq'], first: '祝小萤',
    space: '夜，东院。门框挂补全洛子，外形锁道具。几点萤火。',
    body: `【镜头1·问一句狠的 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（认真地）：“夫君，小萤问一句狠的。”
徐风清（低声）：“问。”

【镜头2·又傻了还要吗 / 近景】
【85mm｜祝小萤｜常速硬切｜焦点锁祝小萤】
祝小萤（想）：“若小萤有一天又变傻——你还要不要。”

【镜头3·九岁也该有人要 / 近景】
【85mm｜徐风清哑声｜常速硬切｜焦点锁徐风清】
徐风清（哑声）：“要。你九岁那会儿，也该有人要。”
徐风清（看她）：“只是那个人来晚了。晚了十八年，又晚了一乘花轿。”

【镜头4·不晚 / 近景】
【85mm｜祝小萤摇头｜常速硬切｜焦点锁祝小萤】
祝小萤（摇头）：“不晚。”
祝小萤（认真地）：“早一点，小萤还在等错的人；晚一点，小萤就找不到曲州的门。”

【镜头5·自己爬上轿 / 近景】
【85mm｜祝小萤贴袖口｜常速硬切｜焦点锁袖口】
祝小萤（贴上他袖口）：“所以撞上你，刚刚好。”
徐风清（低声）：“你自己爬上去的。没人抬。”

【镜头6·别再松 / 近景收尾】
【85mm｜徐风清扣紧手指｜常速硬切｜焦点锁手】
祝小萤（点头）：“对。小萤自己选的轿。自己选的门。自己选的袖口。”
徐风清（一字一字）：“那就别再松。松了，我找遍宿州曲州。”
祝小萤（小声）：“找得到。小萤会在门上挂洛子。”`,
  },
  {
    ep: 83, code: '83-3A', title: '换我先抓紧', duration: 15,
    cast: ['xy', 'xfq', 'scRoom'], voices: ['xy', 'xfq'], first: '祝小萤',
    space: '新房夜。合卺空盏。禁止空镜拖时长。',
    body: `【镜头1·苦在舌尖 / 近景】
【85mm｜祝小萤看着空盏｜常速硬切｜焦点锁祝小萤】
祝小萤（看着盏）：“昨晚那口酒，苦在舌尖，甜在后头。”

【镜头2·后头很长 / 近景】
【85mm｜徐风清｜常速硬切｜焦点锁徐风清】
徐风清（低声）：“后头还有很长。”

【镜头3·压一辈子 / 近景】
【85mm｜祝小萤压纸进枕下｜常速硬切｜焦点锁纸与手】
祝小萤（把写着名字的纸压进枕下）：“徐风清三个字，小萤压在枕头下。压一辈子。”

【镜头4·写到你嫌烦 / 近景】
【85mm｜两人｜常速硬切｜焦点锁祝小萤】
徐风清（顿）：“不怕压皱？”
祝小萤（笑）：“皱了再写。写到你嫌烦为止。”
徐风清（哑声）：“嫌不了。”

【镜头5·闭眼也找得到 / 近景】
【85mm｜祝小萤抓他的手｜常速硬切｜焦点锁手】
祝小萤（吹灯前抓住他的手）：“灯灭了也没关系。小萤闭着眼，跟着热、跟着袖口走。”

【镜头6·没有认错 / 近景收尾】
【85mm｜灯灭后近｜常速硬切｜焦点锁侧脸轮廓】
祝小萤（很轻）：“徐风清——小萤这回，没有认错。”
徐风清（额抵额，低声）：“好。这一次，换我先抓紧。”`,
  },
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const token = await signUserToken({
  id: admin.id,
  username: admin.username,
  displayName: admin.display_name || admin.username,
  role: 'admin',
})

async function req(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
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

async function waitThrottle() {
  const last = db.prepare(`
    SELECT id, created_at FROM video_generations
    WHERE user_id=? AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id DESC LIMIT 1
  `).get(admin.id)
  if (!last?.created_at) return
  const raw = String(last.created_at)
  const t = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T') + (raw.includes('Z') ? '' : 'Z'))
  const wait = Number.isFinite(t) ? t + WAIT_MS - Date.now() + 2000 : WAIT_MS
  if (wait > 0) {
    console.log('wait', Math.ceil(wait / 1000), 's after', last.id)
    await sleep(wait)
  }
}

function buildPrompt(shot) {
  const imgs = []
  const header = []
  let idx = 1
  for (const key of shot.cast) {
    const a = A[key]
    if (!a) continue
    imgs.push({ type: 'image', role: 'reference_image', label: a.label, url: a.url, index: idx })
    if (a.who === '场景') header.push(`@图片${idx}是${a.label}（只用空间陈设）。`)
    else if (a.who === '洛子') header.push(`@图片${idx}是同心络道具（${a.desc}）。`)
    else header.push(`@图片${idx}是${a.who}（${a.desc}；脸必须跟@图片${idx}同一人）。`)
    idx++
  }
  // 即梦通道最多 3 个参考音频
  const audios = []
  const voiceBits = []
  let aIdx = 1
  for (const key of shot.voices.slice(0, 3)) {
    const v = V[key]
    if (!v) continue
    audios.push({ type: 'audio', role: 'reference_audio', label: v.name, url: v.url, index: aIdx })
    const who = A[key]?.who || key
    voiceBits.push(`@音频${aIdx}是${who}的声音，${who}每句只用@音频${aIdx}。`)
    aIdx++
  }
  if (shot.voices.length > 3) {
    const dropped = shot.voices.slice(3).map((k) => A[k]?.who || k).join('、')
    voiceBits.push(`未挂音频的角色（${dropped}）用匹配性别年龄的音色，禁止串用已挂@音频。`)
  }
  header.push('@视频1只作计费参考，禁止复制该视频的画面、人物、动作、场景、节奏。')
  const prompt = `${header.join('')}${voiceBits.join('')}
[分镜编号]：${shot.code}｜${shot.title}
时长：约 ${shot.duration}s｜画幅：9:16 竖屏｜3D｜Seedance2.0

[场景空间]
${shot.space}
第一句必须${shot.first}相关角色先开口（按正文）。人物道具跟参考图锁定。

[人物、动作与台词]
${shot.body}

${STYLE}`
  return { prompt, imgs, audios }
}

function existingShot(code) {
  return db.prepare(`
    SELECT id, status FROM video_generations
    WHERE drama_id=? AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
      AND status IN ('pending','processing','queued','completed')
    ORDER BY id DESC LIMIT 1
  `).get(DRAMA_ID, `%[分镜编号]：${code}｜%`)
}

const results = []
for (const shot of SHOTS) {
  const live = existingShot(shot.code)
  if (live) {
    console.log('skip exists', shot.code, live.id, live.status)
    results.push({ ep: shot.ep, code: shot.code, id: live.id, status: live.status, skipped: true })
    continue
  }
  const ep = epRows[shot.ep]
  const { prompt, imgs, audios } = buildPrompt(shot)
  const body = {
    prompt,
    jimeng: true,
    provider: 'jimeng_web',
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: DRAMA_ID,
    episode_id: ep.id,
    episode_number: shot.ep,
    reference_mode: 'multiple',
    reference_image_urls: imgs.map((r) => r.url),
    content_refs: [
      ...imgs,
      { type: 'video', role: 'reference_video', label: '参考视频', url: HEI_PATH },
      ...audios,
    ],
    studio_submit_grace: true,
    submit_grace_sec: 8,
  }

  let row = null
  for (let attempt = 1; attempt <= 8; attempt++) {
    await waitThrottle()
    try {
      row = await req('/videos', { method: 'POST', body })
      break
    } catch (err) {
      const msg = String(err?.message || err)
      const retrySec = Number((msg.match(/请\s*(\d+)\s*秒后再试/) || [])[1] || 0)
      if (!retrySec && !msg.includes('过于频繁')) throw err
      const wait = Math.max((retrySec + 3) * 1000, WAIT_MS)
      console.log('throttle', shot.code, attempt, msg, 'wait', wait)
      await sleep(wait)
    }
  }
  if (!row) throw new Error('submit failed ' + shot.code)
  const item = { ep: shot.ep, code: shot.code, id: row.id, status: row.status, duration: row.duration, refs: imgs.map((i) => i.label) }
  results.push(item)
  console.log('SUBMITTED', JSON.stringify(item))
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify({ ok: true, model: MODEL, results }, null, 2))
console.log('DONE', results.length, OUT)
