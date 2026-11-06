/**
 * 从剧本自动切镜：对白全收 + 关键动作保留 + 快节奏模板
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { CABIN_LOCK, FAST_STYLE, resolveCharName, SCENE_ALIAS } from './_kongcheng_spark_lib.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SCRIPT = fs.readFileSync(path.join(root, 'backend/scripts/_kongcheng_script.txt'), 'utf8').split(/\r?\n/)

const CHAR_KEY = {
  苏然: 'suran',
  周晓: 'zhouxiao',
  周岚: 'zhoulan',
  王翠兰: 'wang',
  林姐: 'lin',
  过道吃瓜乘客: 'passer',
  王翠兰同伴: 'companion',
  乘务同事: 'crew',
  郑主任: 'zheng',
  顾明远: 'gu',
  李广发: 'li',
  李经理: 'li', // 剧本「李经理」= 客舱部李广发
  刘总: 'liu',
  张总: 'zhang',
  老板: 'zhang', // 剧本「老板（电话）」= 明昇张总
  工作人员: 'front',
  方小雨: 'fang',
  何主管: 'he',
  陈棒: 'chen',
  同事小吴: 'wu',
  客户前台: 'front',
  网约车司机: 'driver',
}

function isKnownSpeaker(whoRaw) {
  const who = resolveCharName(whoRaw)
  if (CHAR_KEY[who]) return true
  // 允许「苏然（打字）」「郑主任（消息）」等
  const base = String(whoRaw || '').replace(/[（(].*/, '').trim()
  return !!CHAR_KEY[resolveCharName(base)] || !!CHAR_KEY[base]
}

const VOICEABLE = new Set(['suran', 'zhouxiao'])

function parseEpisodes() {
  const eps = []
  let cur = null
  for (let i = 0; i < SCRIPT.length; i++) {
    const m = SCRIPT[i].match(/^第\s*(\d+)\s*集\s*$/)
    if (m) {
      if (cur) eps.push(cur)
      cur = { n: +m[1], lines: [] }
      continue
    }
    if (!cur) continue
    const line = SCRIPT[i]
    const sm = line.match(/^(\d+)、(.+?)\s+(内|外)\/(日|夜|晨)/)
    if (sm) {
      cur.lines.push({ kind: 'scene', text: line, loc: sm[2].trim(), tod: sm[4] })
      continue
    }
    if (line.startsWith('出场人物')) {
      cur.lines.push({ kind: 'cast', text: line })
      continue
    }
    // △动作行里也可能夹带「角色（打字/消息）：台词」——必须收进对白，禁止漏剧情
    const stripped = line.startsWith('△') ? line.slice(1).trim() : line
    const d = stripped.match(/^(.+?)：(.+)$/)
    if (d && isKnownSpeaker(d[1].trim())) {
      const whoRaw = d[1].trim()
      const who = resolveCharName(whoRaw)
      cur.lines.push({ kind: 'dlg', who, whoRaw, line: d[2].trim(), text: line })
      continue
    }
    if (line.startsWith('△')) {
      cur.lines.push({ kind: 'action', text: stripped })
    }
  }
  if (cur) eps.push(cur)
  return eps
}

function chunkEpisode(ep) {
  const chunks = []
  let buf = []
  let scene = { loc: '客机客舱', tod: '日' }
  const flush = () => {
    if (!buf.length) return
    const dlgs = buf.filter((x) => x.kind === 'dlg')
    const acts = buf.filter((x) => x.kind === 'action')
    if (!dlgs.length && acts.length < 2) {
      buf = []
      return
    }
    chunks.push({ scene: { ...scene }, items: buf })
    buf = []
  }
  for (const item of ep.lines) {
    if (item.kind === 'scene') {
      flush()
      scene = { loc: item.loc, tod: item.tod }
      continue
    }
    if (item.kind === 'cast') continue
    buf.push(item)
    const dlgCount = buf.filter((x) => x.kind === 'dlg').length
    if (dlgCount >= 6) flush()
  }
  flush()
  const merged = []
  for (const c of chunks) {
    const dlgN = c.items.filter((x) => x.kind === 'dlg').length
    if (dlgN === 0 && merged.length) merged[merged.length - 1].items.push(...c.items)
    else merged.push(c)
  }
  return merged
}

function sceneAssetKey(loc) {
  const alias = SCENE_ALIAS[loc] || { location: '客机客舱', time: '日' }
  if (alias.location === '客机客舱') return 'cabin'
  if (alias.location === '客机客舱过道') return 'aisle'
  if (alias.location === '客机洗手间') return 'bathroom'
  if (alias.location.includes('行李')) return 'sc_baggage'
  if (alias.location === '机场到达厅') return 'sc_arrival_hall'
  if (alias.location.includes('到达')) return 'sc_arrival'
  if (alias.location.includes('网约')) return 'sc_ride'
  if (alias.location.includes('会议') || alias.location.includes('客户')) return 'sc_meeting'
  if (alias.location.includes('酒店')) return 'sc_hotel'
  if (alias.location.includes('卧室')) return 'sc_bedroom'
  return 'cabin'
}

function isCabinLoc(loc) {
  return /客机|机舱/.test(loc)
}

function keepAction(text) {
  return /哭|划|血|拍|删|叉|锁|电话|录音|咖啡|壶|问卷|创可贴|闪光|英文|备忘|暗访|姐夫|证据|戳穿|揉|递|举|压鞋|反手|冷水|镜子|挂了|拨|发送|回了|白光|挡|屏/.test(
    text,
  )
}

function buildShotPrompt(epNo, chunk, code, title) {
  const dlgs = chunk.items.filter((x) => x.kind === 'dlg')
  const cabin = isCabinLoc(chunk.scene.loc)
  const lens = []
  let li = 0
  let actionKept = 0
  for (const item of chunk.items) {
    if (item.kind === 'action') {
      if (!keepAction(item.text) && actionKept >= 3) continue
      actionKept++
      li++
      lens.push(`【镜头${li}·动作 / 近景】
【50mm｜常速硬切｜${item.text}｜焦点锁动作｜无字幕｜≤0.3秒】
（动作快切）`)
      continue
    }
    if (item.kind === 'dlg') {
      li++
      const tag = /打字|消息/.test(item.whoRaw) ? '念出屏幕内容' : '张嘴'
      lens.push(`【镜头${li}·${item.who} / 近景】
【85mm｜只拍${item.who}单人近景｜常速硬切｜语速偏快${tag}｜焦点锁${item.who}五官｜无字幕｜禁止串脸】
${item.whoRaw}（快）：“${item.line}”`)
    }
  }
  if (!lens.length) {
    lens.push(`【镜头1·情节 / 近景】
【50mm｜常速硬切｜推进本场关键情节｜无字幕】`)
  }

  const identityBits = []
  if (dlgs.some((d) => d.who === '林姐')) identityBits.push('林姐是唯一可抱婴儿的人；苏然禁止抱娃。')
  if (dlgs.some((d) => d.who === '苏然')) identityBits.push('苏然脸跟参考图。')
  if (dlgs.some((d) => d.who === '周晓')) identityBits.push('周晓脸跟参考图。')
  if (dlgs.some((d) => d.who === '周岚')) identityBits.push('周岚乘务长制服，脸跟参考图。')
  if (dlgs.some((d) => d.who === '王翠兰')) identityBits.push('王翠兰=中年大姐，禁止换成苏然脸。')
  if (dlgs.some((d) => d.who === '过道吃瓜乘客')) identityBits.push('过道吃瓜乘客=起哄男乘客，禁止串脸。')

  return `[分镜编号]：${code}｜${title}
时长：约 14-15s｜镜头数：${lens.length} 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。原剧本第${epNo}集对白/剧情不得删减。

【身份死锁】${identityBits.join(' ') || '角色脸必须跟各自参考图，禁止串脸。'}

[场景空间]
${chunk.scene.tod || '日'}，${chunk.scene.loc}。禁止空镜拖时长。语速偏快、节奏硬。

${cabin ? CABIN_LOCK : '[空间]跟参考场景图；人物站位清晰；禁止对坐空镜。'}

[人物、动作与台词]
${lens.join('\n\n')}

[镜头语言]
${dlgs.map((d) => d.line.slice(0, 12)).join(' → ') || '动作推进'}。

${FAST_STYLE}`
}

function assetsForChunk(chunk) {
  const keys = new Set()
  const sk = sceneAssetKey(chunk.scene.loc)
  keys.add(sk)
  if (isCabinLoc(chunk.scene.loc) && sk === 'cabin') keys.add('aisle')
  for (const item of chunk.items) {
    if (item.kind !== 'dlg') continue
    const k = CHAR_KEY[item.who]
    if (k) keys.add(k)
  }
  const blob = chunk.items.map((x) => x.text || x.line || '').join('')
  if (/问卷|填/.test(blob)) keys.add('form')
  if (/手机|拍|备忘|录音|电话|相册|删|拨/.test(blob)) keys.add('phone')
  if (/便签|条子/.test(blob)) keys.add('note')
  if (/电脑|键盘/.test(blob)) keys.add('laptop')
  if (/咖啡壶|壶/.test(blob)) keys.add('pot')
  if (/咖啡/.test(blob)) keys.add('coffee')
  return [...keys]
}

function voicesForChunk(chunk) {
  const voices = []
  for (const item of chunk.items) {
    if (item.kind !== 'dlg') continue
    const k = CHAR_KEY[item.who]
    if (k && VOICEABLE.has(k) && !voices.includes(k)) voices.push(k)
  }
  return voices.slice(0, 2)
}

export function buildPackForEpisode(epNo) {
  const eps = parseEpisodes()
  const ep = eps.find((e) => e.n === epNo)
  if (!ep) throw new Error('no episode ' + epNo)
  const chunks = chunkEpisode(ep)
  const shots = chunks.map((chunk, i) => {
    const group = Math.floor(i / 4) + 1
    const sub = String.fromCharCode(65 + (i % 4))
    const shotCode = `${epNo}-${group}${sub}`
    const dlgs = chunk.items.filter((x) => x.kind === 'dlg')
    const title = (dlgs[0]?.line || chunk.items.find((x) => x.kind === 'action')?.text || '情节')
      .slice(0, 16)
      .replace(/[｜|]/g, '')
    return {
      code: shotCode,
      duration: 15,
      assets: assetsForChunk(chunk),
      voices: voicesForChunk(chunk),
      title: `${title}·快节奏v1`,
      prompt: buildShotPrompt(epNo, chunk, shotCode, `${title}·快节奏v1`),
    }
  })
  const required = ep.lines.filter((x) => x.kind === 'dlg').map((x) => x.line)
  const scenes = [...new Set(ep.lines.filter((x) => x.kind === 'scene').map((x) => x.loc))]
  return {
    episodeNo: epNo,
    title: `第${epNo}集 · 自动切镜快节奏`,
    script: `第${epNo}集（自动切镜·对白全收·快节奏）\n场景：${scenes.join(' / ')}`,
    requiredLines: required,
    shots,
  }
}

export function buildPacksRange(from, to) {
  const out = []
  for (let n = from; n <= to; n++) out.push(buildPackForEpisode(n))
  return out
}

const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  const from = Number(process.argv[2] || 6)
  const to = Number(process.argv[3] || from)
  for (const p of buildPacksRange(from, to)) {
    console.log(`ep${p.episodeNo} shots=${p.shots.length} dlg=${p.requiredLines.length}`)
    for (const s of p.shots) console.log(' ', s.code, s.assets.join(','), 'v:' + (s.voices.join('|') || '-'), s.title)
  }
}
