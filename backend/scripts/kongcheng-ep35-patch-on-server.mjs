/**
 * 第35集场61整场补拍：李经理对白此前因未映射被漏光
 * 替旧 #9806/#9807/#9808，拆 5 镜全收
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
  hall: pickScene('客户会议室', '日'), // 分公司走廊/办公区共用会议室图
  suran: pickChar('苏然'),
  li: pickChar('李广发'),
  gu: pickChar('顾明远'),
  zheng: pickChar('郑主任'),
  form: pickProp('问卷与笔'),
  phone: pickProp('手机'),
}
const VOICES = {
  suran: pickVoice('苏然'),
}
const LABELS = {
  hall: 'H航分公司走廊办公区',
  suran: '苏然',
  li: '李经理李广发',
  gu: '顾明远',
  zheng: '郑主任',
  form: '打印材料排班转账',
  phone: '手机',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁】
- 李经理=李广发：中年男性客舱部经理，脸跟参考图；端茶假笑。
- 顾明远=客舱服务总监，脸跟参考图；沉稳不接茶。
- 郑主任=服务质量管理，脸跟参考图。
- 苏然=年轻商务女性，脸跟参考图；禁止空乘制服。
谁说话切谁脸；禁止串脸。`

const PLACE = `【场景死锁】
日，H航H城分公司走廊。两边办公室门关着。窗台可摊材料。禁止空镜风景。`

const SHOTS = [
  {
    code: '35-2A',
    duration: 15,
    assets: ['hall', 'li', 'gu', 'zheng', 'form'],
    voices: [],
    title: '端茶迎检·几位辛苦·顾明远不接茶v1',
    prompt: `[分镜编号]：35-2A｜端茶迎检·几位辛苦·顾明远不接茶v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍第35集场61开头，剧情不得删。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·核查组进驻 / 近景】
【35mm｜拍走廊｜常速硬切｜核查组进驻；两边门关着｜焦点锁走廊纵深｜无字幕｜≤0.4秒】
（动作）

【镜头2·端茶迎出 / 近景】
【50mm｜拍李经理｜常速硬切｜端着两杯茶迎出来，脸上挂着笑｜焦点锁茶杯与笑脸｜无字幕｜≤0.4秒】
（动作）

【镜头3·几位辛苦 / 近景】
【85mm｜只拍李经理｜常速定机｜假笑张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“几位辛苦，几位辛苦。”

【镜头4·尽管吩咐 / 近景】
【85mm｜只拍李经理｜常速硬切｜继续假笑张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“有什么要配合的，您尽管吩咐。”

【镜头5·递茶 / 近景】
【50mm｜拍递茶｜常速硬切｜他把茶往前递｜焦点锁茶杯｜无字幕｜≤0.3秒】
（动作）

【镜头6·顾明远没接 / 近景】
【85mm｜只拍顾明远｜常速硬切｜看都不接，眼神冷｜焦点锁顾明远｜无字幕｜≤0.4秒】
（动作：顾明远没接。）

【镜头7·摊材料 / 近景收尾】
【50mm｜拍窗台｜常速硬切｜顾明远把一叠打印材料摊在走廊窗台上；排班表、转账记录、考勤｜焦点锁材料｜无字幕】
（动作：摊材料。接下镜李经理辩解。）

[镜头语言]
进驻 → 端茶 → 几位辛苦 → 尽管吩咐 → 递茶 → 不接 → 摊材料。

${FAST_STYLE}
`,
  },
  {
    code: '35-2B',
    duration: 15,
    assets: ['hall', 'li', 'gu', 'form'],
    voices: [],
    title: '业务往来·严加管理·辛苦费·洒茶v1',
    prompt: `[分镜编号]：35-2B｜业务往来·严加管理·辛苦费·洒茶v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍场61中段，剧情不得删。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·业务往来 / 近景】
【85mm｜只拍李经理｜常速定机｜仍端茶，尴尬张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“这……这都是正常的业务往来。”

【镜头2·疏漏 / 近景】
【85mm｜只拍李经理｜常速硬切｜假笑硬撑张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“总监，咱们公司大了，底下人难免有疏漏。”

【镜头3·严加管理 / 近景】
【85mm｜只拍李经理｜常速硬切｜点头张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“我回去一定严加管理。”

【镜头4·翻到转账 / 近景】
【50mm｜拍顾明远手｜常速硬切｜翻到那张转账记录｜焦点锁纸页｜无字幕｜≤0.3秒】
（动作）

【镜头5·辛苦费 / 近景】
【85mm｜只拍顾明远｜常速定机｜冷声张嘴｜焦点锁顾明远｜无字幕】
顾明远（冷，快）：“这个「辛苦费」，也是业务往来？”

【镜头6·杯子晃 / 近景】
【85mm｜拍李经理手中杯｜常速硬切｜他端着茶站原地；杯子晃一下，茶水洒出来一点｜焦点锁杯与洒出的茶｜无字幕｜≤0.4秒】
（动作：茶水洒。）

【镜头7·低头又笑 / 近景】
【85mm｜只拍李经理｜常速硬切｜低头看一眼，又笑着抬起头｜焦点锁李经理｜无字幕｜≤0.3秒】
（动作）

【镜头8·要问一下 / 近景收尾】
【85mm｜只拍李经理｜常速定机｜干笑张嘴｜焦点锁李经理｜无字幕】
李经理（虚，快）：“这个我要问一下。”

[镜头语言]
业务往来 → 疏漏 → 严加管理 → 翻转账 → 辛苦费 → 洒茶 → 低头又笑 → 要问一下。

${FAST_STYLE}
`,
  },
  {
    code: '35-2C',
    duration: 15,
    assets: ['hall', 'li', 'gu', 'zheng'],
    voices: [],
    title: '从哪一份看起·十六年·办公室先别用v1',
    prompt: `[分镜编号]：35-2C｜从哪一份看起·十六年·办公室先别用v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。接 35-2B。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·李经理 / 近景】
【85mm｜只拍顾明远｜常速定机｜点名张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“李经理。”

【镜头2·从哪一份 / 近景】
【85mm｜只拍顾明远｜常速硬切｜冷声张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“从哪一份看起？”

【镜头3·笑垮 / 近景】
【85mm｜只拍李经理｜常速硬切｜笑一点一点垮下来｜焦点锁李经理｜无字幕｜≤0.3秒】
（动作）

【镜头4·总监 / 近景】
【85mm｜只拍李经理｜常速定机｜低声张嘴｜焦点锁李经理｜无字幕】
李经理（虚，快）：“总监。”

【镜头5·十六年 / 近景】
【85mm｜只拍李经理｜常速硬切｜强调张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“我干了十六年。”

【镜头6·你干了十六年 / 近景】
【85mm｜只拍顾明远｜常速硬切｜重复压迫张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“你干了十六年。”

【镜头7·排班谁批 / 近景】
【85mm｜只拍顾明远｜常速硬切｜追问张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“那你告诉我，哪一年开始，这个组的排班是你在批的？”

【镜头8·进来吧·别用了 / 近景收尾】
【50mm｜拍走廊尽头｜常速硬切｜李经理没答；郑主任推开客舱部办公室门张嘴｜焦点锁郑主任｜无字幕】
郑主任（稳，快）：“李经理，进来吧。这间办公室，从今天起，你先别用了。”

[镜头语言]
点名 → 从哪一份 → 笑垮 → 总监 → 十六年 → 重复 → 排班谁批 → 办公室先别用。

${FAST_STYLE}
`,
  },
  {
    code: '35-2D',
    duration: 15,
    assets: ['hall', 'li', 'suran', 'zheng'],
    voices: ['suran'],
    title: '你在这儿·什么时候来的·跟核查组一起v1',
    prompt: `[分镜编号]：35-2D｜你在这儿·什么时候来的·跟核查组一起v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补截图漏戏：走廊撞见苏然。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·往办公室走 / 近景】
【50mm｜拍李经理｜常速硬切｜转过身往那间办公室走｜焦点锁背影｜无字幕｜≤0.3秒】
（动作）

【镜头2·停住 / 近景】
【50mm｜拍李经理｜常速硬切｜走了两步停住｜焦点锁脚步｜无字幕｜≤0.3秒】
（动作）

【镜头3·走廊另一头 / 近景】
【35mm｜拍走廊另一头｜常速硬切｜苏然站在另一头｜焦点锁苏然｜无字幕｜≤0.4秒】
（动作：走廊另一头站着一个人。）

【镜头4·你在这儿 / 近景】
【85mm｜只拍李经理｜常速定机｜愣住张嘴｜焦点锁李经理｜无字幕】
李经理（愣，快）：“……你在这儿？”

【镜头5·在 / 近景】
【85mm｜只拍苏然｜常速硬切｜平静张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“在。”

【镜头6·什么时候来的 / 近景】
【85mm｜只拍李经理｜常速硬切｜追问张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“什么时候来的？”

【镜头7·跟核查组一起 / 近景收尾】
【85mm｜只拍苏然｜常速硬切｜淡淡张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“跟核查组一起。”

[镜头语言]
往办公室走 → 停住 → 见苏然 → 你在这儿 → 在 → 什么时候来的 → 跟核查组一起。

${FAST_STYLE}
`,
  },
  {
    code: '35-2E',
    duration: 15,
    assets: ['hall', 'li', 'suran', 'form'],
    voices: ['suran'],
    title: '三千万的账·四十七笔·走进办公室v1',
    prompt: `[分镜编号]：35-2E｜三千万的账·四十七笔·走进办公室v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。收第35集。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·脸色灰 / 近景】
【85mm｜只拍李经理｜常速硬切｜脸色一层一层灰下去｜焦点锁李经理｜无字幕｜≤0.3秒】
（动作）

【镜头2·苏老师 / 近景】
【85mm｜只拍李经理｜常速定机｜低声张嘴｜焦点锁李经理｜无字幕】
李经理（虚，快）：“苏老师。”

【镜头3·不用到这一步 / 近景】
【85mm｜只拍李经理｜常速硬切｜求情张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“你我之间，本来不用到这一步。”

【镜头4·李经理 / 近景】
【85mm｜只拍苏然｜常速硬切｜点名张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“李经理。”

【镜头5·三千万 / 近景】
【85mm｜只拍苏然｜常速硬切｜冷静张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您在机场跟我算的是三千万。我今天来，是来看那三千万的账。”

【镜头6·抬材料 / 近景】
【50mm｜拍苏然手中材料｜常速硬切｜她把手里的材料抬起来｜焦点锁纸叠｜无字幕｜≤0.3秒】
（动作）

【镜头7·四十七笔 / 近景】
【85mm｜只拍苏然｜常速定机｜一字一顿张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“四十七笔。从三年前开始。”

【镜头8·进办公室 / 近景收尾】
【50mm｜拍李经理｜常速硬切｜低头看纸；手垂身侧不伸；转身走进办公室；门在身后合上｜焦点锁门合｜无字幕】
（动作收束，接第36集。）

[镜头语言]
脸色灰 → 苏老师 → 不用到这一步 → 点名 → 三千万账 → 抬材料 → 四十七笔 → 进办公室。

${FAST_STYLE}
`,
  },
]

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[35] = {
  scene61: [
    '几位辛苦，几位辛苦',
    '有什么要配合的，您尽管吩咐',
    '这……这都是正常的业务往来',
    '总监，咱们公司大了，底下人难免有疏漏',
    '我回去一定严加管理',
    '这个「辛苦费」，也是业务往来',
    '这个我要问一下',
    '李经理',
    '从哪一份看起',
    '总监',
    '我干了十六年',
    '你干了十六年',
    '哪一年开始，这个组的排班是你在批的',
    '李经理，进来吧',
    '这间办公室，从今天起，你先别用了',
    '你在这儿',
    '在',
    '什么时候来的',
    '跟核查组一起',
    '苏老师',
    '你我之间，本来不用到这一步',
    '您在机场跟我算的是三千万',
    '我今天来，是来看那三千万的账',
    '四十七笔',
    '从三年前开始',
  ],
}
assertDialogueCoverage(35, SHOTS, { extraKeys: ['scene61'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 35
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 35')

await certifyNames(db, token, ['苏然', '李广发', '顾明远', '郑主任'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep35-patch-jobs.json')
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
fs.writeFileSync(OUT, JSON.stringify({ replaces: [9806, 9807, 9808], submitted }, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 60 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(12000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ replaces: [9806, 9807, 9808], submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
