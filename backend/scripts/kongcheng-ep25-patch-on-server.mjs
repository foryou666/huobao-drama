/**
 * 第25集场46整场补拍：李经理对白此前漏光（#9760/#9761 仅有苏然后半）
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
  li: pickChar('李广发'),
  gu: pickChar('顾明远'),
  zheng: pickChar('郑主任'),
  phone: pickProp('手机'),
}
const VOICES = {
  suran: pickVoice('苏然'),
}
const LABELS = {
  hall: '机场到达大厅',
  suran: '苏然',
  li: '李经理李广发',
  gu: '顾明远',
  zheng: '郑主任',
  phone: '手机',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁】
- 苏然=年轻商务女性，脸跟参考图；禁止空乘制服。
- 李经理=李广发：中年男性客舱部经理，脸跟参考图。
- 顾明远、郑主任站旁边可入画，脸跟参考图；李经理压低声时两人在侧后方。
谁说话切谁脸；禁止串脸。`

const PLACE = `【场景死锁】
日，机场到达大厅出口方向。明亮玻璃幕墙。禁止空镜风景。`

const SHOTS = [
  {
    code: '25-2A',
    duration: 15,
    assets: ['hall', 'li', 'suran', 'gu', 'zheng'],
    voices: ['suran'],
    title: '追两步·单独聊·就在这儿聊v1',
    prompt: `[分镜编号]：25-2A｜追两步·单独聊·就在这儿聊v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍第25集场46开头，剧情不得删。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·追两步 / 近景】
【50mm｜拍李经理｜常速硬切｜往前追了两步｜焦点锁脚步｜无字幕｜≤0.3秒】
（动作）

【镜头2·苏老师 / 近景】
【85mm｜只拍李经理｜常速定机｜急切张嘴｜焦点锁李经理｜无字幕】
李经理（急，快）：“苏老师，苏老师。”

【镜头3·单独聊两句 / 近景】
【85mm｜只拍李经理｜常速硬切｜商量张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“咱们能不能单独聊两句？”

【镜头4·可以 / 近景】
【85mm｜只拍苏然｜常速硬切｜停步淡淡张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“可以。”

【镜头5·去那边 / 近景】
【85mm｜只拍李经理｜常速硬切｜侧身示意张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“那咱们去那边——”

【镜头6·就在这儿聊 / 近景】
【85mm｜只拍苏然｜常速硬切｜钉死当场张嘴｜焦点锁苏然｜无字幕】
苏然（稳，快）：“就在这儿聊。”

【镜头7·看一眼压低声 / 近景收尾】
【50mm｜拍李经理｜常速硬切｜他看一眼旁边的顾明远和郑主任，把声音压低｜焦点锁李经理侧脸｜无字幕｜≤0.4秒】
（动作：压低声音。接下镜承认亲戚。）

[镜头语言]
追两步 → 苏老师 → 单独聊 → 可以 → 去那边 → 就在这儿聊 → 看一眼压低声。

${FAST_STYLE}
`,
  },
  {
    code: '25-2B',
    duration: 15,
    assets: ['hall', 'li', 'suran', 'gu', 'zheng'],
    voices: [],
    title: '亲戚不懂事·主观成分·否分公司v1',
    prompt: `[分镜编号]：25-2B｜亲戚不懂事·主观成分·否分公司v1
时长：约 14-15s｜镜头数：5 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补截图中李经理压声那段，剧情不得删。

${IDENTITY}
${PLACE}
李经理压低声音；顾明远、郑主任在侧后方可见但本镜不说话。

[人物、动作与台词]
【镜头1·亲戚不懂事 / 近景】
【85mm｜只拍李经理｜常速定机｜压低声假恳切张嘴｜焦点锁李经理｜无字幕】
李经理（压低，快）：“苏老师，我承认，我这两个亲戚不懂事。”

【镜头2·严加管 / 近景】
【85mm｜只拍李经理｜常速硬切｜仍压低声张嘴｜焦点锁李经理｜无字幕】
李经理（压低，快）：“我回去一定严加管。”

【镜头3·主观成分 / 近景】
【85mm｜只拍李经理｜常速硬切｜话锋一转张嘴｜焦点锁李经理｜无字幕】
李经理（压低，快）：“但您这个评审，有主观成分。”

【镜头4·心情可以理解 / 近景】
【85mm｜只拍李经理｜常速硬切｜软硬兼施张嘴｜焦点锁李经理｜无字幕】
李经理（压低，快）：“您受了委屈，心情可以理解。”

【镜头5·否了分公司 / 近景收尾】
【85mm｜只拍李经理｜常速硬切｜压低却用力张嘴｜焦点锁李经理｜无字幕】
李经理（压低，快）：“可您不能因为个人情绪，把整个分公司都否了。”

[镜头语言]
亲戚不懂事 → 严加管 → 主观成分 → 心情理解 → 否分公司。

${FAST_STYLE}
`,
  },
  {
    code: '25-2C',
    duration: 15,
    assets: ['hall', 'suran', 'li'],
    voices: ['suran'],
    title: '情绪二字·没问过我·您不问因为您知道v1',
    prompt: `[分镜编号]：25-2C｜情绪二字·没问过我·您不问因为您知道v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。接 25-2B。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·看着他 / 近景】
【85mm｜只拍苏然｜常速定机｜看着他｜焦点锁苏然｜无字幕｜≤0.3秒】
（动作）

【镜头2·李经理 / 近景】
【85mm｜只拍苏然｜常速硬切｜点名张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“李经理。”

【镜头3·情绪 / 近景】
【85mm｜只拍苏然｜常速硬切｜冷静张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您刚才说了两个字，「情绪」。”

【镜头4·没问过我 / 近景】
【85mm｜只拍苏然｜常速硬切｜一句顶死张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您从头到尾，没问过我一句「您那天在飞机上，到底经历了什么」。”

【镜头5·我—— / 近景】
【85mm｜只拍李经理｜常速硬切｜卡壳张嘴｜焦点锁李经理｜无字幕】
李经理（虚，快）：“我——”

【镜头6·您不问 / 近景】
【85mm｜只拍苏然｜常速硬切｜打断张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您不问。”

【镜头7·因为您知道 / 近景收尾】
【85mm｜只拍苏然｜常速硬切｜钉死张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“因为您知道。”

[镜头语言]
看着他 → 点名 → 情绪 → 没问过 → 我—— → 您不问 → 因为您知道。

${FAST_STYLE}
`,
  },
  {
    code: '25-2D',
    duration: 15,
    assets: ['hall', 'suran', 'li', 'phone'],
    voices: ['suran'],
    title: '难缠·翻不了天·这段话在手机上v1',
    prompt: `[分镜编号]：25-2D｜难缠·翻不了天·这段话在手机上v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。收第25集。

${IDENTITY}
${PLACE}

【道具死锁】
手机屏幕录音条在走；可示意时长意象，禁止大段可读乱码字幕。

[人物、动作与台词]
【镜头1·脸僵 / 近景】
【85mm｜只拍李经理｜常速硬切｜脸僵住｜焦点锁李经理｜无字幕｜≤0.3秒】
（动作）

【镜头2·乘务长打电话 / 近景】
【85mm｜只拍苏然｜常速定机｜陈述张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您的乘务长，在飞机上给您打过电话。”

【镜头3·客人难缠 / 近景】
【85mm｜只拍苏然｜常速硬切｜转述张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“她说，客人比较难缠。”

【镜头4·翻不了天 / 近景】
【85mm｜只拍苏然｜常速硬切｜转述他的话张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您说，一个睡觉的乘客翻不了天。”

【镜头5·呼吸停半拍 / 近景】
【85mm｜只拍李经理｜常速硬切｜呼吸停了半拍｜焦点锁李经理｜无字幕｜≤0.3秒】
（动作）

【镜头6·这段话在手机上 / 近景】
【85mm｜只拍苏然｜常速定机｜举起手机前张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“李经理，这段话，在我手机上。”

【镜头7·录音条 / 特写收尾】
【100mm｜拍手机屏｜常速硬切｜她掏出手机举起；屏幕上录音条在走｜焦点锁录音条｜无字幕】
（动作收束，接第26集。）

[镜头语言]
脸僵 → 打电话 → 难缠 → 翻不了天 → 呼吸停 → 在手机上 → 录音条。

${FAST_STYLE}
`,
  },
]

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[25] = {
  scene46: [
    '苏老师，苏老师',
    '咱们能不能单独聊两句',
    '可以',
    '那咱们去那边——',
    '就在这儿聊',
    '我承认，我这两个亲戚不懂事',
    '我回去一定严加管',
    '但您这个评审，有主观成分',
    '您受了委屈，心情可以理解',
    '可您不能因为个人情绪，把整个分公司都否了',
    '李经理',
    '您刚才说了两个字，「情绪」',
    '您从头到尾，没问过我一句',
    '我——',
    '您不问',
    '因为您知道',
    '您的乘务长，在飞机上给您打过电话',
    '她说，客人比较难缠',
    '您说，一个睡觉的乘客翻不了天',
    '这段话，在我手机上',
  ],
}
assertDialogueCoverage(25, SHOTS, { extraKeys: ['scene46'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 25
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 25')

await certifyNames(db, token, ['苏然', '李广发', '顾明远', '郑主任'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep25-patch-jobs.json')
const submitted = []
for (const shot of SHOTS) {
  await submitShot({
    db,
    admin,
    token,
    configId,
    ep,
    episodeNo: epNo,
    shot,
    contentRefs,
    headerOf,
    FORCE_NEW: true,
    OUT,
    submitted,
  })
}

console.log('NEW_IDS', submitted.map((s) => `${s.code}#${s.id}`).join(' | '))
fs.writeFileSync(OUT, JSON.stringify({ replaces: [9760, 9761], submitted }, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 55 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(12000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ replaces: [9760, 9761], submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
