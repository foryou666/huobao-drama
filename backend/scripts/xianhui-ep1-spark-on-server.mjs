/**
 * 《我发誓做一个贤惠女人》第1集：admin + 通道10新 Seedance 2.0 480p 9:16 仿真人。
 * 在线上 backend 目录运行：npx tsx scripts/xianhui-ep1-spark-on-server.mjs
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import Database from 'better-sqlite3'

const APP = process.env.XIANHUI_APP || '/opt/hongguoduanju'
const API = process.env.XIANHUI_API || 'http://127.0.0.1:5679/api/v1'
const TITLE = '我发誓做一个贤惠女人'
const LIVE_STATE = path.join(APP, 'data/tmp/xianhui-live-gen-state.json')
const D3_STATE = path.join(APP, 'data/tmp/xianhui-gen-state.json')
const OUT = process.env.XIANHUI_EP1_OUT || path.join(APP, 'data/tmp/xianhui-ep1-spark-jobs.json')
const MODEL = 'doubao_seedance_2'
const RESOLUTION = '480p'
const ASPECT = '9:16'
const DURATION = 15
const WAIT_MS = Number(process.env.XIANHUI_SHOT_WAIT_MS || 62000)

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

function loadState(p) {
  if (!fs.existsSync(p)) return { items: {} }
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    return { items: {} }
  }
}

function pathFromGen(id) {
  const row = db.prepare('SELECT local_path, image_url FROM image_generations WHERE id=?').get(id)
  const raw = String(row?.local_path || row?.image_url || '').trim().replace(/^\/+/, '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('static/')) return raw
  return `static/${raw.replace(/^static\//, '')}`
}

function resolveCode(code) {
  const live = loadState(LIVE_STATE).items?.[code]
  if (live?.status === 'ok' && live.generation_id) {
    const url = pathFromGen(live.generation_id)
    if (url) return { url, src: 'live', code, generation_id: live.generation_id }
  }
  const old = loadState(D3_STATE).items?.[code]
  if (old?.status === 'ok' && old.generation_id) {
    const url = pathFromGen(old.generation_id)
    if (url) return { url, src: '3d', code, generation_id: old.generation_id }
  }
  return null
}

const ASSET_CODES = {
  huizhen: 'C03',
  father: 'C09',
  mother: 'C10',
  guigong: 'C12',
  men: 'C13',
  gate: 'S05',
  hall: 'S04',
  rag: 'P03',
  silver: 'P05',
}

const ASSETS = {}
for (const [key, code] of Object.entries(ASSET_CODES)) {
  const hit = resolveCode(code)
  ASSETS[key] = hit
  console.log('asset', key, code, hit ? `${hit.src} ${hit.url}` : 'MISSING')
}

const required = ['huizhen', 'father', 'mother', 'guigong', 'men', 'gate', 'hall']
const missing = required.filter((k) => !ASSETS[k]?.url)
if (missing.length) throw new Error('缺少资产: ' + missing.join(','))

const LABELS = {
  huizhen: '林惠贞',
  father: '林父',
  mother: '林母',
  guigong: '龟公',
  men: '南风馆门口浓妆男子',
  gate: '南风馆门口',
  hall: '林家内堂',
  rag: '麻绳与抹布',
  silver: '碎银',
}

function refs(...keys) {
  return keys.filter((k) => ASSETS[k]?.url).map((key, i) => ({
    type: 'image',
    role: 'reference_image',
    label: LABELS[key],
    url: ASSETS[key].url,
    index: i + 1,
  }))
}

function headerOf(keys) {
  return keys.filter((k) => ASSETS[k]?.url).map((key, i) => {
    const extra = key === 'gate' || key === 'hall'
      ? '（场景锁定，只用空间陈设，不要把正反打拼图格子带进成片）'
      : (key === 'huizhen' || key === 'father' || key === 'mother' || key === 'guigong' || key === 'men')
        ? '（人物身份锁定，只用五官与服装，不要把三视图格子带进成片）'
        : '（道具参考）'
    return `@图片${i + 1}是${LABELS[key]}${extra}。`
  }).join('')
}

const STYLE = `[视觉特效/UI]
无 UI、无字幕。无特效。无BGM。台词只出声，屏幕上不许出现任何文字。

[光影氛围]
明清乡土写实。南风馆门口是白日硬光、红漆门反光、石阶尘土；内堂是油灯一豆、稀粥热气、墙根阴暗。皮肤毛孔真实，布料补丁真实，禁止塑料脸。

[风格]
好莱坞电影级写实、仿真人竖屏9:16、明清古装短剧、男频黑色幽默、高级克制、镜头语言叙事优先。单人正反打，50/85/100mm 为主。禁止3D、CG、动漫、卡通、横屏、风景空镜、无台词气氛镜头。每个镜头必须有台词或立刻接台词。角色五官身份锁定参考图，渲染成真人电影角色。林惠贞是年轻村女，不是幼童。南风馆只表现门口与衣着花哨的男子，禁止暴露、禁止床戏、禁止低俗特写。`

const SHOTS = [
  {
    code: '1-1A',
    duration: 15,
    assets: ['gate', 'huizhen', 'father', 'rag'],
    title: '门口抱爹·送您享福',
    prompt: `[分镜编号]：1-1A｜门口抱爹·送您享福
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
日，外景，南风馆门口。红漆大门、两级石阶、褪色红绸灯笼。第一帧林惠贞已抱着被反缚的林父在哭，不许空镜逛街。

[人物站位与轴线]
林惠贞：年轻村女，补丁交领布裙，草鞋沾泥，黑发中分垂肩，跪在石阶上死死抱着林父。
林父：削瘦秀才，洗旧青灰长衫，双臂被麻绳反缚，嘴里塞着旧抹布，跪坐石阶，脸涨红。
轴线：石阶—红漆门—父女正反打，硬切。

[人物、动作与台词]
【镜头1·抱爹哭 / 中近景】
【50mm｜微俯拍林惠贞｜常速定机｜前景红漆门虚化，中景她把脸埋进林父肩头哭｜焦点锁林惠贞】
林惠贞（哭，喘）：“爹，是女儿没用。”

【镜头2·抬脸送享福 / 近景】
【85mm｜正面偏侧拍林惠贞｜常速轻推｜泪还挂着，眼神却认真｜焦点锁眼睛】
林惠贞：“只能送您来这儿享福了。”

【镜头3·林父呜呜 / 近景】
【85mm｜拍林父｜常速定机｜抹布堵嘴，眼瞪圆，发不出整句｜焦点锁林父】

【镜头4·别怪抛弃 / 中近景】
【50mm｜侧机位拍林惠贞仍抱着他｜常速定机｜她拍林父后背，像送人去享清福｜焦点锁林惠贞】
林惠贞（抽泣，真诚）：“您放心，我和娘断不会怪您抛弃我们去过好日子的。”

【镜头5·爹怎么不说话 / 近景】
【85mm｜拍林惠贞｜常速定机｜她凑近林父脸，真以为他感动｜焦点锁嘴与泪】
林惠贞：“爹，您怎么不说话？是太感动了吗？”

【镜头6·这是应该的 / 特写收尾】
【100mm｜拍林惠贞｜常速慢推｜泪还在，语气更乖｜焦点锁林惠贞】
林惠贞：“这是女儿应该做的。”

[镜头语言]
抱哭 → 送享福 → 爹呜呜 → 不怪抛弃 → 怎么不说话 → 应该做的。

${STYLE}`,
  },
  {
    code: '1-1B',
    duration: 15,
    assets: ['gate', 'huizhen', 'father', 'rag'],
    title: '吐抹布·畜生贱丫头',
    prompt: `[分镜编号]：1-1B｜吐抹布·畜生贱丫头
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
同一南风馆门口石阶。抹布刚从林父嘴里吐出。节奏立刻拔高，禁止空镜。

[人物站位与轴线]
林父跪直，吐抹布破口大骂。林惠贞往后缩，抹泪，仍跪着。
轴线：父女正反打，最后收在石阶上的湿抹布。

[人物、动作与台词]
【镜头1·吐抹布 / 近景】
【85mm｜拍林父嘴｜常速硬切｜他拼命把旧抹布吐到石阶上，唾沫星子｜焦点锁嘴与抹布】

【镜头2·脸色紫红 / 特写】
【100mm｜拍林父｜常速定机｜脸紫红，目眦欲裂｜焦点锁眼】
林父（破口）：“畜生！”

【镜头3·林惠贞抹泪往后 / 中近景】
【50mm｜侧拍林惠贞｜常速定机｜她抹一把眼泪，膝盖往石阶下挪半寸｜焦点锁林惠贞】

【镜头4·贱丫头 / 近景】
【85mm｜微仰拍林父｜常速定机｜他挣麻绳，颈筋暴起｜焦点锁林父】
林父：“你这个贱丫头！”

【镜头5·自卖为奴 / 近景】
【85mm｜拍林父｜常速轻推｜字字砸下来｜焦点锁嘴】
林父：“我是说让你和你娘自卖为奴！”

【镜头6·惠贞唯诺退 / 中近景收尾】
【50mm｜拍林惠贞｜常速定机｜她点头又摇头，哭腔却软｜焦点锁林惠贞】

[镜头语言]
吐抹布 → 畜生 → 往后缩 → 贱丫头 → 自卖为奴 → 惠贞唯诺。

${STYLE}`,
  },
  {
    code: '1-1C',
    duration: 15,
    assets: ['gate', 'huizhen', 'father', 'men'],
    title: '谁伺候您·指浓妆男子',
    prompt: `[分镜编号]：1-1C｜谁伺候您·指浓妆男子
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
南风馆门口。红漆门半开一线，门内站着两名衣着花哨、浓脂粉的成年男子，只作身份点题，禁止暴露。

[人物站位与轴线]
林惠贞跪石阶，认真讲道理。林父被缚坐着听。门缝里的男子作背景。
轴线：惠贞—林父正反打，再切门内男子，再回到惠贞手指。

[人物、动作与台词]
【镜头1·那哪儿行 / 近景】
【85mm｜拍林惠贞｜常速定机｜泪还在，语气却像在讲家规｜焦点锁林惠贞】
林惠贞（怯，认真）：“那哪儿行啊？”

【镜头2·谁伺候您 / 近景】
【85mm｜拍林惠贞｜常速轻推｜她摊手，真心着急｜焦点锁眼睛】
林惠贞：“要是女儿和娘自卖了，您一个人在家，谁伺候您？谁给您做饭洗衣？”

【镜头3·林父怔一下 / 特写】
【100mm｜拍林父｜常速定机｜骂声卡住半秒，难以置信｜焦点锁林父】

【镜头4·野男人苦日子 / 中近景】
【50mm｜拍林惠贞｜常速定机｜她摇头，像怕爹受委屈｜焦点锁林惠贞】
林惠贞：“我和娘亲可不能叫你像家里没女人的野男人一样过苦日子。”

【镜头5·手指门内 / 中景】
【50mm｜侧机位｜常速硬切｜她抬手指向红漆门缝｜焦点锁手指再锁门】

【镜头6·门内浓妆男子 / 中近景】
【85mm｜从门外往门缝打｜常速定机｜两名花哨男子倚门，脂粉明显，不看镜头调情，只作点题｜焦点锁男子】

【镜头7·还是送您来这儿 / 近景收尾】
【85mm｜拍林惠贞｜常速慢推｜真诚到残忍｜焦点锁林惠贞】
林惠贞（真诚）：“还是送您来这儿好。这里吃得饱，穿得好。”

[镜头语言]
那哪儿行 → 谁伺候 → 爹怔住 → 野男人苦日子 → 手指门 → 门内男子 → 送您来这儿。

${STYLE}`,
  },
  {
    code: '1-1D',
    duration: 15,
    assets: ['gate', 'huizhen', 'father'],
    title: '这福你怎么不来享',
    prompt: `[分镜编号]：1-1D｜这福你怎么不来享
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
同一门口。诗词歌赋的反讽要落在台词上，不要空镜写字。

[人物站位与轴线]
林惠贞跪着讲完享福；林父炸了；她把头摇成拨浪鼓。
轴线：父女正反打，硬切。

[人物、动作与台词]
【镜头1·叔叔伯伯陪谈 / 近景】
【85mm｜拍林惠贞｜常速定机｜她点头，像在替爹选了最好的去处｜焦点锁林惠贞】
林惠贞：“您平日里最爱谈论诗词歌赋，这里多的是叔叔伯伯陪您谈，多享福啊。”

【镜头2·林父目眦欲裂 / 特写】
【100mm｜微仰拍林父｜常速硬切｜颈筋暴起｜焦点锁眼】
林父（怒吼）：“这福你怎么不来享！”

【镜头3·拨浪鼓摇头 / 中近景】
【50mm｜拍林惠贞｜常速定机｜她把头摇得飞快，双手乱摆｜焦点锁林惠贞】
林惠贞（惶恐）：“可不敢，可不敢。”

【镜头4·福气男人先享 / 近景】
【85mm｜拍林惠贞｜常速轻推｜她背书一样，越乖越狠｜焦点锁嘴】
林惠贞：“爹您教过我，家里的福气得男人先享。”

【镜头5·吃糠咽菜 / 近景】
【85mm｜拍林惠贞｜常速定机｜她指自己再指远处的家的方向｜焦点锁林惠贞】
林惠贞：“我和娘命贱，在家吃糠咽菜就好了。”

【镜头6·林父张嘴说不出 / 特写收尾】
【100mm｜拍林父｜常速定机｜他张嘴，气结，下一秒还要骂｜焦点锁林父】

[镜头语言]
陪谈享福 → 这福你怎么不来享 → 可不敢 → 男人先享 → 吃糠咽菜 → 爹气结。

${STYLE}`,
  },
  {
    code: '1-1E',
    duration: 15,
    assets: ['gate', 'huizhen', 'father', 'guigong', 'rag', 'silver'],
    title: '塞抹布·二两银不亏',
    prompt: `[分镜编号]：1-1E｜塞抹布·二两银不亏
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
门口成交。龟公从门旁阴影里出来，不耐烦。碎银扔进林惠贞手里。

[人物站位与轴线]
龟公站石阶上，林父在下，林惠贞跪接银。
轴线：龟公—林父—惠贞，三角硬切。

[人物、动作与台词]
【镜头1·龟公不耐烦 / 中近景】
【50mm｜拍龟公｜常速硬切｜青黑短褂，三角眼，从门旁走出来｜焦点锁龟公】

【镜头2·捡抹布 / 近景】
【85mm｜拍手｜常速快切｜他从石阶捡起那块湿抹布｜焦点锁抹布】

【镜头3·塞回嘴里 / 中近景】
【50mm｜侧机位｜常速定机｜反手把抹布塞回林父嘴里，林父唔一声｜焦点锁嘴】

【镜头4·扔碎银 / 近景】
【85mm｜拍手｜常速硬切｜袖里摸出二两碎银扔给林惠贞｜焦点锁银子】

【镜头5·读过书皮肉细 / 近景】
【85mm｜拍龟公｜常速定机｜精明，像在讲行情｜焦点锁龟公】
龟公：“你爹虽年纪大了点，但胜在读过书，皮肉也细嫩。”

【镜头6·二两不亏 / 近景】
【85mm｜拍龟公｜常速轻推｜他扬下巴｜焦点锁嘴】
龟公：“二两银子，不亏你的。”

【镜头7·惠贞点头热泪 / 特写收尾】
【100mm｜拍林惠贞｜常速慢推｜她点头，眼含热泪，把碎银攥进掌心｜焦点锁林惠贞】

[镜头语言]
龟公出场 → 捡抹布 → 塞嘴 → 扔银 → 读过书 → 二两不亏 → 惠贞点头。

${STYLE}`,
  },
  {
    code: '1-1F',
    duration: 15,
    assets: ['gate', 'huizhen', 'father', 'guigong'],
    title: '目送红漆门·好好享福',
    prompt: `[分镜编号]：1-1F｜目送红漆门·好好享福
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
红漆大门开合。林父被拖进去。林惠贞跪在阶下挥手送行。收在门环合上。

[人物站位与轴线]
龟公拖林父进门。林惠贞跪在街面仰望大门。
轴线：拖进门 → 惠贞挥手 → 门合上。

[人物、动作与台词]
【镜头1·拖进门槛 / 中景】
【50mm｜侧低机位｜常速硬切｜前景石阶，中景龟公架着林父往红漆门里拖｜焦点锁两人】

【镜头2·林父回头唔唔 / 近景】
【85mm｜拍林父｜常速定机｜嘴里仍是抹布，回头瞪女儿｜焦点锁林父】

【镜头3·惠贞挥手 / 中近景】
【50mm｜微仰拍林惠贞｜常速定机｜她跪着挥手，泪还在笑｜焦点锁林惠贞】
林惠贞（喊）：“爹，您在里面好好享福，千万别记挂我们！”

【镜头4·大门合上 / 中景】
【50mm｜正打红漆门｜常速定机｜门环撞上，红绸灯笼晃一下｜焦点锁门】

【镜头5·攥银入口袋 / 近景】
【85mm｜拍手｜常速快切｜她把二两碎银塞进布裙口袋｜焦点锁口袋】

【镜头6·抬头看门 / 特写收尾】
【100mm｜拍林惠贞｜常速慢推｜她抬头看紧闭的红漆门，哭完了，像办完一件正经事｜焦点锁眼睛】

[镜头语言]
拖进门 → 爹回头 → 好好享福 → 门合上 → 银子入袋 → 抬头看门。

${STYLE}`,
  },
  {
    code: '1-2A',
    duration: 15,
    assets: ['hall', 'huizhen', 'mother'],
    title: '稀粥咸菜·送他享福是对的',
    prompt: `[分镜编号]：1-2A｜稀粥咸菜·送他享福是对的
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
夜，内景，林家内堂。油灯一豆，方桌两碗稀粥、发黑咸菜。禁止空镜转场过长。

[人物站位与轴线]
林母与林惠贞对坐。林母叹气，林惠贞低头喝粥。
轴线：母女正反打。

[人物、动作与台词]
【镜头1·两碗稀粥 / 中景】
【50mm｜侧机位｜常速定机｜油灯，稀粥热气，母女对坐｜焦点锁桌】

【镜头2·娘叹气 / 近景】
【85mm｜拍林母｜常速定机｜圆中带苦的脸，眼眶红｜焦点锁林母】
林母（叹气）：“惠贞，你说得对。”

【镜头3·衣来伸手 / 近景】
【85mm｜拍林母｜常速轻推｜她放下筷子｜焦点锁嘴】
林母：“你爹这辈子衣来伸手饭来张口，若没了我们，他连饭都吃不进嘴里。”

【镜头4·送他享福是对的 / 近景】
【85mm｜拍林母｜常速定机｜她点头，像在说服自己｜焦点锁林母】
林母：“送他去享福，是对的。”

【镜头5·惠贞低头应 / 近景】
【85mm｜拍林惠贞｜常速定机｜她乖乖点头，喝一口粥｜焦点锁林惠贞】

【镜头6·女人没用 / 特写收尾】
【100mm｜拍林母｜常速慢推｜眼红，自责｜焦点锁林母】
林母：“哎，终究是我这女人没用，苦了你爹了。”

[镜头语言]
稀粥 → 你说得对 → 衣来伸手 → 送他享福是对的 → 惠贞点头 → 女人没用。

${STYLE}`,
  },
  {
    code: '1-2B',
    duration: 15,
    assets: ['hall', 'huizhen', 'mother'],
    title: '发誓做贤惠女人',
    prompt: `[分镜编号]：1-2B｜发誓做贤惠女人
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏｜仿真人

[场景空间]
同一内堂，临睡。油灯更暗。林母拉着女儿的手。本集钩子落在最后一句誓言。

[人物站位与轴线]
林母拉林惠贞的手。最后推到林惠贞正面誓言。
轴线：母女手—林母叮嘱—惠贞发誓。

[人物、动作与台词]
【镜头1·拉手 / 近景】
【85mm｜拍手｜常速定机｜中年村妇的茧手握住女儿｜焦点锁手】

【镜头2·前车之鉴 / 近景】
【85mm｜拍林母｜常速定机｜语重心长｜焦点锁林母】
林母：“惠贞，你可千万要把娘当成前车之鉴。没用的女人，留不住男人。”

【镜头3·惠贞点头 / 近景】
【85mm｜拍林惠贞｜常速定机｜她乖巧点头｜焦点锁林惠贞】
林惠贞：“放心吧娘。”

【镜头4·算什么女人 / 近景】
【85mm｜拍林惠贞｜常速轻推｜眼神清、语气正｜焦点锁眼睛】
林惠贞：“不能让家里男人享福的女人，算什么女人？”

【镜头5·誓言 / 特写】
【100mm｜正面拍林惠贞｜常速慢推｜油灯光在眼里，像立誓｜焦点锁林惠贞】
林惠贞：“我以后，一定会做个让丈夫享一辈子福的贤惠女人。”

【镜头6·油灯一豆 / 中近景收尾】
【50mm｜微退｜常速定机｜母女对面坐着，灯芯跳一下，黑场前停在她脸上｜焦点锁林惠贞】

[镜头语言]
拉手 → 前车之鉴 → 放心吧娘 → 算什么女人 → 发誓贤惠 → 油灯收。

${STYLE}`,
  },
]

const EP1_SCRIPT = `第1集　卖爹进南风馆

十三岁那年林州大旱。林惠贞不忍爹跟着挨饿，把爹卖进南风馆享福。

1-1A 南风馆门口　抱爹哭：「只能送您来这儿享福了。」
1-1B 林父吐出抹布：「畜生！我是说让你和你娘自卖为奴！」
1-1C 惠贞：「谁伺候您？」手指门内浓妆男子：「还是送您来这儿好。」
1-1D 林父：「这福你怎么不来享！」惠贞：「家里的福气得男人先享。」
1-1E 龟公塞抹布，扔二两银：「读过书，皮肉细嫩，不亏你的。」
1-1F 目送爹被拖进红漆大门：「您在里面好好享福。」
1-2A 家内堂稀粥。林母：「送他去享福，是对的。」
1-2B 临睡拉手。惠贞发誓：「我以后一定会做个让丈夫享一辈子福的贤惠女人。」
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

const row = db.prepare("SELECT id, title FROM dramas WHERE title LIKE '%贤惠女人%' AND (deleted_at IS NULL OR deleted_at='') ORDER BY id DESC LIMIT 1").get()
const dramaId = row?.id
if (!dramaId) throw new Error('找不到剧：' + TITLE)
console.log('drama_row', JSON.stringify(row))
const drama = await req(`/dramas/${dramaId}?workbench=1`, { token })
const ep = (drama.episodes || []).find((e) => Number(e.episode_number) === 1)
if (!ep) throw new Error('missing episode 1')
console.log('drama', dramaId, 'episode', ep.id, drama.title)

await req(`/episodes/${ep.id}`, {
  method: 'PUT',
  token,
  body: { title: '第1集 · 卖爹进南风馆', content: EP1_SCRIPT, script_content: EP1_SCRIPT },
})
console.log('updated ep1 script', EP1_SCRIPT.length)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')
console.log('spark config', configId, 'models', (opts.models || []).map((m) => m.id || m).join(','))

if (Number(admin.credits_balance || 0) < 1680 * SHOTS.length) {
  console.warn('credits may be tight', admin.credits_balance, 'need', 1680 * SHOTS.length)
}

function normPath(p) {
  return String(p || '').trim().replace(/^\/+/, '')
}

function fileKey(p) {
  return normPath(p).split('/').pop() || ''
}

function parseOutfits(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed.filter((x) => x && x.outfit_id) : []
  } catch {
    return []
  }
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

const CHAR_FOR_ASSET = {
  huizhen: '林惠贞',
  father: '林父',
  mother: '林母',
  guigong: '龟公',
  men: '南风馆浓妆男人群像',
}

async function certifySparkHubPortraits() {
  console.log('certify spark hub portraits for photoreal refs')
  for (const [assetKey, name] of Object.entries(CHAR_FOR_ASSET)) {
    const url = ASSETS[assetKey]?.url
    if (!url) continue
    const charRow = db.prepare(`
      SELECT id, name, reference_images, image_url, local_path, spark_hub_asset_id, spark_hub_asset_status
      FROM characters
      WHERE drama_id=? AND name=? AND (deleted_at IS NULL OR deleted_at='')
      ORDER BY id LIMIT 1
    `).get(dramaId, name)
    if (!charRow) throw new Error('找不到角色 ' + name)
    const outfit = findOutfitForUrl(charRow, url)
    const body = { provider: 'spark_hub', force: false }
    if (outfit?.outfit_id) body.outfit_id = outfit.outfit_id
    console.log('certify', name, 'char', charRow.id, 'outfit', outfit?.outfit_id || 'primary', 'img', url)
    let result
    try {
      result = await req(`/portraits/characters/${charRow.id}/sync-asset`, { method: 'POST', token, body })
    } catch (err) {
      console.log('certify_error', name, String(err?.message || err))
      throw err
    }
    let status = String(result.spark_hub_asset_status || result.status || '').toLowerCase()
    console.log('certify_result', name, 'status', status, 'asset', result.spark_hub_asset_id || result.asset_id, 'skipped', result.skipped)
    for (let i = 0; i < 40 && (status === 'processing' || status === 'pending'); i++) {
      await sleep(4000)
      const st = await req(`/portraits/characters/${charRow.id}/asset-status?provider=spark_hub${outfit?.outfit_id ? `&outfit_id=${encodeURIComponent(outfit.outfit_id)}` : ''}`, { token })
      status = String(st.spark_hub_asset_status || st.status || '').toLowerCase()
      console.log('certify_poll', name, status, st.spark_hub_asset_id || st.asset_id)
      if (status === 'active' || status === 'failed') break
    }
    if (status !== 'active') {
      throw new Error(`${name} 通道10人像认证未通过：${status}`)
    }
  }
}

await certifySparkHubPortraits()

function existingShotRow(code) {
  return db.prepare(`
    SELECT id, status, provider, model, resolution, aspect_ratio, duration, config_id, prompt
    FROM video_generations
    WHERE drama_id=? AND user_id=?
      AND (deleted_at IS NULL OR deleted_at='')
      AND prompt LIKE ?
    ORDER BY id DESC LIMIT 1
  `).get(dramaId, admin.id, `%${code}｜%`)
}

function loadSubmitted() {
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

const submitted = loadSubmitted()
const doneCodes = new Set(submitted.map((s) => s.code))
for (const shot of SHOTS) {
  if (doneCodes.has(shot.code)) {
    console.log('skip', shot.code, 'already in jobs json id', submitted.find((s) => s.code === shot.code)?.id)
    continue
  }
  const existing = existingShotRow(shot.code)
  if (existing && ['pending', 'processing', 'queued', 'completed'].includes(String(existing.status || '').toLowerCase())) {
    if (!doneCodes.has(shot.code)) {
      submitted.push({
        code: shot.code,
        title: shot.title,
        id: existing.id,
        status: existing.status,
        provider: existing.provider,
        config_id: existing.config_id,
        model: existing.model,
        resolution: existing.resolution,
        aspect_ratio: existing.aspect_ratio,
        duration: existing.duration,
        refs: shot.assets.map((k) => LABELS[k]),
        reused: true,
      })
      doneCodes.add(shot.code)
      fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, episode_id: ep.id, submitted }, null, 2))
    }
    console.log('skip', shot.code, 'already', existing.id, existing.status)
    continue
  }
  const contentRefs = refs(...shot.assets)
  if (!contentRefs.length) throw new Error(shot.code + ' 无参考图')
  const body = {
    prompt: `${headerOf(shot.assets)}\n${shot.prompt}`,
    spark_hub: true,
    config_id: configId,
    model: MODEL,
    resolution: RESOLUTION,
    duration: shot.duration,
    aspect_ratio: ASPECT,
    drama_id: dramaId,
    episode_id: ep.id,
    episode_number: 1,
    reference_mode: 'multiple',
    reference_image_urls: contentRefs.map((r) => r.url),
    content_refs: contentRefs,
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
    refs: contentRefs.map((r) => r.label),
  })
  doneCodes.add(shot.code)
  console.log('submitted', shot.code, 'id', row.id, 'status', row.status, 'provider', row.provider, 'config', row.config_id, 'prompt_len', body.prompt.length)
  if (row.provider !== 'spark_hub') {
    throw new Error(`expected spark_hub, got ${row.provider} config=${row.config_id}`)
  }
  fs.writeFileSync(OUT, JSON.stringify({ drama_id: dramaId, episode_id: ep.id, submitted }, null, 2))
}

console.log('jobs', submitted)

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 22 * 60 * 1000
while (Date.now() < deadline) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  const line = rows.map((r) => `#${r.id}:${r.status}`).join(' ')
  console.log(new Date().toISOString(), line)
  if (rows.every((r) => r.status === 'completed' || r.status === 'failed' || r.status === 'cancelled')) {
    for (const r of rows) {
      console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    }
    fs.writeFileSync(OUT, JSON.stringify({
      drama_id: dramaId,
      episode_id: ep.id,
      submitted,
      final: rows.map((r) => ({ id: r.id, status: r.status, error: r.error_msg, url: r.video_url })),
    }, null, 2))
    break
  }
}

db.close()
console.log('done')
