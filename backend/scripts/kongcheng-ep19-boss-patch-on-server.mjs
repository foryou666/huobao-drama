/**
 * 重提 #9733（19-1A）：老板电话整场对白此前被 auto-pack 漏掉（老板未入 CHAR_KEY）
 * 拆 19-1A / 19-1A2 / 19-1A3 三镜，全收场36对白+空着手/咖啡渍
 * 不挂 hei
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import {
  APP,
  DRAMA_ID,
  EPISODE_IDS,
  FAST_STYLE,
  MODEL,
  NO_HEI,
  buildRefHelpers,
  certifyNames,
  loadEnvFiles,
  makeAssetPickers,
  openDb,
  req,
  signAdminToken,
  sleep,
  submitShot,
} from './_kongcheng_spark_lib.mjs'

process.chdir(path.join(APP, 'backend'))
loadEnvFiles()
console.log('NO_HEI', NO_HEI, 'MODEL', MODEL)

const db = openDb()
const { admin, token } = await signAdminToken(db)
const { pickChar, pickScene, pickProp, pickVoice } = makeAssetPickers(db)

const ASSETS = {
  hall: pickScene('机场到达大厅', '日'),
  suran: pickChar('苏然'),
  phone: pickProp('手机'),
  coffee: pickProp('纸杯咖啡'),
  // 老板=张总：仅作音色参考，不出镜（电话）
  boss: pickChar('张总'),
}
const VOICES = {
  suran: pickVoice('苏然'),
  boss: pickVoice('张总'),
}
const LABELS = {
  hall: '机场到达大厅',
  suran: '苏然',
  phone: '手机',
  coffee: '袖口咖啡渍参考',
  boss: '老板张总',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

// 电话戏：图片不挂老板脸，只挂场景/苏然/道具；音频挂老板+苏然
function refsPhone(imageKeys, voiceKeys) {
  return contentRefs(imageKeys, voiceKeys)
}
function headerPhone(imageKeys, voiceKeys) {
  return (
    headerOf(imageKeys, voiceKeys) +
    '【电话死锁·最高优先级】老板只在电话那头，禁止老板真人出镜、禁止切到老板办公室；老板说话时画面只拍苏然听电话或手机贴耳；老板音色用对应@音频。'
  )
}

const IDENTITY = `【身份死锁】
- 苏然=年轻商务女性，便装，脸跟参考图；袖口可有干掉的咖啡渍；禁止空乘制服。
- 老板=电话男声（@音频），禁止任何男性脸出镜冒充老板。`

const PLACE = `【场景死锁】
日，机场到达大厅往出口方向。明亮玻璃幕墙。苏然拎包快步。禁止空镜风景。`

const SHOTS = [
  {
    code: '19-1A',
    duration: 15,
    assets: ['hall', 'suran', 'phone'],
    voices: ['suran', 'boss'],
    imageKeys: ['hall', 'suran', 'phone'],
    title: '接老板电话·落地催会·行李问题v2',
    prompt: null, // filled below with custom header
  },
  {
    code: '19-1A2',
    duration: 15,
    assets: ['hall', 'suran', 'phone', 'coffee'],
    voices: ['suran', 'boss'],
    imageKeys: ['hall', 'suran', 'phone', 'coffee'],
    title: '跟了半年·四十分钟·手上什么都没有v2',
    prompt: null,
  },
  {
    code: '19-1A3',
    duration: 12,
    assets: ['hall', 'suran', 'phone', 'coffee'],
    voices: ['suran', 'boss'],
    imageKeys: ['hall', 'suran', 'phone', 'coffee'],
    title: '东西在脑子里·你最好是真的v2',
    prompt: null,
  },
]

SHOTS[0].prompt = `[分镜编号]：19-1A｜接老板电话·落地催会·行李问题v2
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。重提原 #9733，补全老板电话对白。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·快步出口 / 近景】
【50mm｜拍苏然｜常速跟｜拎着包快步往出口走｜焦点锁苏然｜无字幕｜≤0.4秒】
（动作）

【镜头2·手机响·老板 / 特写】
【100mm｜拍手机屏｜常速硬切｜屏幕跳着两个字「老板」；她按下接听，贴到耳边｜焦点锁屏幕再锁耳边手机｜无字幕｜≤0.5秒｜屏幕只允许「老板」二字可读】
（动作：接听。）

【镜头3·落地了 / 听电话】
【85mm｜只拍苏然听电话｜常速定机｜手机贴耳，听那头说话；本人不张嘴｜焦点锁苏然｜无字幕】
老板（电话，男，快）：“小苏，我看航班管家提醒，飞机已经落地了。”

【镜头4·多久到 / 听电话】
【85mm｜只拍苏然｜常速硬切｜仍贴耳听；指节开始用力｜焦点锁苏然｜无字幕】
老板（电话，快）：“你大概多久能到客户这里？”

【镜头5·会议提前 / 听电话】
【85mm｜只拍苏然｜常速硬切｜握手机指节发白｜焦点锁手指与脸｜无字幕】
老板（电话，快）：“他们临时有项目要上线，会议提前开始。”

【镜头6·行李问题 / 近景】
【85mm｜只拍苏然｜常速定机｜贴耳张嘴，语速快｜焦点锁苏然｜无字幕】
苏然（快）：“行李出了点问题，我马上处理。”

【镜头7·行李有什么好处理 / 听电话收尾】
【85mm｜只拍苏然｜常速硬切｜听电话，眉心一紧｜焦点锁苏然｜无字幕】
老板（电话，快）：“行李？行李有什么好处理的？”

[镜头语言]
快步 → 来电老板 → 落地 → 多久到 → 会议提前 → 行李问题 → 有什么好处理。

${FAST_STYLE}
`

SHOTS[1].prompt = `[分镜编号]：19-1A2｜跟了半年·四十分钟·手上什么都没有v2
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。接 19-1A。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·跟了半年 / 听电话】
【85mm｜只拍苏然｜常速定机｜手机贴耳听；指节发白｜焦点锁苏然｜无字幕】
老板（电话，快）：“苏然，这一单我跟了半年才促成。”

【镜头2·别掉链子 / 听电话】
【85mm｜只拍苏然｜常速硬切｜仍贴耳｜焦点锁苏然｜无字幕】
老板（电话，压，快）：“你别在这个节骨眼上掉链子。”

【镜头3·四十分钟 / 近景】
【85mm｜只拍苏然｜常速定机｜贴耳张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“我四十分钟到。”

【镜头4·手上什么都没有 / 听电话】
【85mm｜只拍苏然｜常速硬切｜听电话，脚步放慢｜焦点锁苏然｜无字幕】
老板（电话，快）：“你拿什么到？你手上什么都没有。”

【镜头5·停住脚 / 近景】
【50mm｜拍苏然全身偏中｜常速硬切｜她停住脚｜焦点锁站姿｜无字幕｜≤0.3秒】
（动作：停住。）

【镜头6·空手咖啡渍 / 近景收尾】
【85mm｜拍她低头看手｜常速定机｜另一只手空的；袖子上一片干掉的咖啡渍清楚｜焦点锁空手与袖口渍｜无字幕】
（动作：低头看见空手和咖啡渍。无台词，接下镜「老板。东西在脑子里」。）

[镜头语言]
跟了半年 → 别掉链子 → 四十分钟 → 手上什么都没有 → 停住 → 空手咖啡渍。

${FAST_STYLE}
`

SHOTS[2].prompt = `[分镜编号]：19-1A3｜东西在脑子里·你最好是真的v2
时长：约 11-12s｜镜头数：5 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。接 19-1A2，收场36。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·老板 / 近景】
【85mm｜只拍苏然｜常速定机｜仍贴耳，冷静张嘴｜焦点锁苏然｜无字幕｜袖口咖啡渍可见】
苏然（稳，快）：“老板。”

【镜头2·脑子里 / 近景】
【85mm｜只拍苏然｜常速硬切｜眼神抬起张嘴｜焦点锁苏然眼｜无字幕】
苏然（快）：“东西在我脑子里。”

【镜头3·不在箱子里 / 近景】
【85mm｜只拍苏然｜常速硬切｜一字一顿张嘴｜焦点锁苏然嘴｜无字幕】
苏然（快）：“不在箱子里。”

【镜头4·顿一下 / 近景】
【85mm｜只拍苏然听电话｜常速定机｜那头顿了一下；她等｜焦点锁苏然｜无字幕｜≤0.4秒】
（动作：等待。）

【镜头5·你最好是真的 / 听电话收尾】
【85mm｜只拍苏然｜常速硬切｜听电话，嘴角几乎不动｜焦点锁苏然｜无字幕】
老板（电话，慢半拍，快收）：“……你最好是真的。”

[镜头语言]
老板 → 脑子里 → 不在箱子里 → 顿一下 → 你最好是真的。

${FAST_STYLE}
`

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[19] = {
  scene36: [
    '小苏，我看航班管家提醒，飞机已经落地了',
    '你大概多久能到客户这里',
    '他们临时有项目要上线，会议提前开始',
    '行李出了点问题，我马上处理',
    '行李？行李有什么好处理的',
    '苏然，这一单我跟了半年才促成',
    '你别在这个节骨眼上掉链子',
    '我四十分钟到',
    '你拿什么到？你手上什么都没有',
    '老板',
    '东西在我脑子里',
    '不在箱子里',
    '你最好是真的',
  ],
}
assertDialogueCoverage(19, SHOTS, { extraKeys: ['scene36'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 19
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 19')

await certifyNames(db, token, ['苏然', '张总'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep19-boss-patch-jobs.json')
const submitted = []

// custom submit: imageKeys without boss face; voices include boss
for (const shot of SHOTS) {
  const imageKeys = shot.imageKeys
  const voiceKeys = shot.voices
  const origContentRefs = contentRefs
  const origHeaderOf = headerOf
  // monkey via wrappers
  const wrapped = {
    ...shot,
  }
  // temporarily override helpers by passing custom functions through submitShot... 
  // submitShot uses contentRefs(shot.assets, shot.voices) - so if boss is in assets it will add face!
  // Remove boss from assets list used by submitShot
  const shotForSubmit = {
    code: shot.code,
    duration: shot.duration,
    title: shot.title,
    prompt: shot.prompt,
    assets: imageKeys,
    voices: voiceKeys,
  }
  await submitShot({
    db,
    admin,
    token,
    configId,
    ep,
    episodeNo: epNo,
    shot: shotForSubmit,
    contentRefs: (imgs, voices) => refsPhone(imgs, voices),
    headerOf: (imgs, voices) => headerPhone(imgs, voices),
    FORCE_NEW: true,
    OUT,
    submitted,
  })
}

console.log('NEW_IDS', submitted.map((s) => `${s.code}#${s.id}`).join(' | '))
fs.writeFileSync(OUT, JSON.stringify({ replaces: 9733, submitted }, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 45 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ replaces: 9733, submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
