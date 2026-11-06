/**
 * 第26集场47补拍：李经理对白此前漏光（#9762/#9763）
 * 场48停车场 #9764–9766 已齐，不重提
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
  phone: '手机',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁】
- 苏然=年轻商务女性，脸跟参考图；禁止空乘制服。
- 李经理=李广发：中年男性客舱部经理，脸跟参考图。
- 顾明远可站侧后方，脸跟参考图；本场中段才要开口被苏然拦。
谁说话切谁脸；禁止串脸。`

const PLACE = `【场景死锁】
日，机场到达大厅出口方向。接第25集亮录音之后。禁止空镜风景。`

const SHOTS = [
  {
    code: '26-2A',
    duration: 15,
    assets: ['hall', 'li', 'suran', 'phone'],
    voices: ['suran'],
    title: '从头录到尾·违法·保全证据v1',
    prompt: `[分镜编号]：26-2A｜从头录到尾·违法·保全证据v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍第26集场47开头，剧情不得删。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·从头录到尾 / 近景】
【85mm｜只拍李经理｜常速定机｜看着苏然手机，震惊张嘴｜焦点锁李经理｜无字幕】
李经理（愣，快）：“你……你从头录到尾？”

【镜头2·第二杯咖啡 / 近景】
【85mm｜只拍苏然｜常速硬切｜冷静张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“从第二杯咖啡开始。”

【镜头3·违法 / 近景】
【85mm｜只拍李经理｜常速硬切｜指责张嘴｜焦点锁李经理｜无字幕】
李经理（急，快）：“你这是违法的。”

【镜头4·保全证据 / 近景】
【85mm｜只拍苏然｜常速硬切｜法条口吻张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“在公共场所，为保全证据录音，不违法。”

【镜头5·问法务 / 近景】
【85mm｜只拍苏然｜常速硬切｜淡淡张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“这一条，您可以问法务。”

【镜头6·胸口起伏忽然笑 / 近景收尾】
【85mm｜只拍李经理｜常速硬切｜站原地胸口起伏，忽然笑了一下｜焦点锁李经理｜无字幕｜≤0.5秒】
（动作：忽然笑。接下镜「我认」。）

[镜头语言]
从头录到尾 → 第二杯咖啡 → 违法 → 保全证据 → 问法务 → 忽然笑。

${FAST_STYLE}
`,
  },
  {
    code: '26-2B',
    duration: 15,
    assets: ['hall', 'li', 'suran'],
    voices: ['suran'],
    title: '我认·年度标·三千万·按下去拿不着v1',
    prompt: `[分镜编号]：26-2B｜我认·年度标·三千万·按下去拿不着v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补李经理威胁段，剧情不得删。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·我认 / 近景】
【85mm｜只拍李经理｜常速定机｜笑着认栽张嘴｜焦点锁李经理｜无字幕】
李经理（笑，快）：“好。苏老师，我认。”

【镜头2·再提醒 / 近景】
【85mm｜只拍李经理｜常速硬切｜话锋一转张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“不过我再提醒您一句。”

【镜头3·年度标 / 近景】
【85mm｜只拍李经理｜常速硬切｜试探张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“你们明昇，还在投我们的年度标吧？”

【镜头4·动作停 / 近景】
【85mm｜只拍苏然｜常速硬切｜动作停了一下｜焦点锁苏然｜无字幕｜≤0.3秒】
（动作）

【镜头5·三千万 / 近景】
【85mm｜只拍李经理｜常速硬切｜咬字张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“三千万的单子。”

【镜头6·十六年同学 / 近景】
【85mm｜只拍李经理｜常速硬切｜施压张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“我虽然要挨处分，但我在这个系统里干了十六年。标书审查那几个人，都是我同学。”

【镜头7·按下去 / 近景】
【85mm｜只拍李经理｜常速硬切｜威胁张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“您今天把我按下去。”

【镜头8·拿不着 / 近景收尾】
【85mm｜只拍李经理｜常速硬切｜冷笑张嘴｜焦点锁李经理｜无字幕】
李经理（快）：“明天这单，您也拿不着。”

[镜头语言]
我认 → 提醒 → 年度标 → 动作停 → 三千万 → 十六年同学 → 按下去 → 拿不着。

${FAST_STYLE}
`,
  },
  {
    code: '26-2C',
    duration: 15,
    assets: ['hall', 'suran', 'li', 'gu'],
    voices: ['suran'],
    title: '话说反了·要不要签·第九条v1',
    prompt: `[分镜编号]：26-2C｜话说反了·要不要签·第九条v1
时长：约 14-15s｜镜头数：9 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。收场47。

${IDENTITY}
${PLACE}

[人物、动作与台词]
【镜头1·静几秒拦一下 / 近景】
【50mm｜拍过道｜常速硬切｜空气静几秒；顾明远往前一步刚要开口；苏然抬手拦一下｜焦点锁手势｜无字幕｜≤0.4秒】
（动作）

【镜头2·李经理 / 近景】
【85mm｜只拍苏然｜常速定机｜点名张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“李经理。”

【镜头3·话说反了 / 近景】
【85mm｜只拍苏然｜常速硬切｜冷静张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您把话说反了。”

【镜头4·什么 / 近景】
【85mm｜只拍李经理｜常速硬切｜愣住张嘴｜焦点锁李经理｜无字幕】
李经理（愣，快）：“什么？”

【镜头5·拦住这单 / 近景】
【85mm｜只拍苏然｜常速硬切｜拆穿张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“不是您能不能拦住这单。”

【镜头6·要不要签 / 近景】
【85mm｜只拍苏然｜常速硬切｜反客为主张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“是这单，我要不要签。”

【镜头7·愣住外包 / 近景】
【85mm｜拍李经理愣再切苏然｜常速硬切｜李经理愣住；苏然继续张嘴｜焦点锁说话者｜无字幕】
苏然（快）：“我不签，你们今年的培训还得外包。你们还有别的人选吗？”

【镜头8·张嘴 / 近景】
【85mm｜只拍李经理｜常速硬切｜张了张嘴说不出｜焦点锁李经理｜无字幕｜≤0.3秒】
（动作）

【镜头9·第九条 / 近景收尾】
【85mm｜只拍苏然｜常速定机｜淡淡张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“您刚才那句话，我也记下了。第九条。”

[镜头语言]
拦顾明远 → 点名 → 话说反了 → 什么 → 拦住这单 → 要不要签 → 外包人选 → 张嘴 → 第九条。

${FAST_STYLE}
`,
  },
]

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[26] = {
  scene47: [
    '你……你从头录到尾',
    '从第二杯咖啡开始',
    '你这是违法的',
    '在公共场所，为保全证据录音，不违法',
    '这一条，您可以问法务',
    '好。苏老师，我认',
    '不过我再提醒您一句',
    '你们明昇，还在投我们的年度标吧',
    '三千万的单子',
    '我虽然要挨处分，但我在这个系统里干了十六年',
    '标书审查那几个人，都是我同学',
    '您今天把我按下去',
    '明天这单，您也拿不着',
    '李经理',
    '您把话说反了',
    '什么',
    '不是您能不能拦住这单',
    '是这单，我要不要签',
    '我不签，你们今年的培训还得外包',
    '你们还有别的人选吗',
    '您刚才那句话，我也记下了',
    '第九条',
  ],
}
assertDialogueCoverage(26, SHOTS, { extraKeys: ['scene47'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 26
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 26')

await certifyNames(db, token, ['苏然', '李广发', '顾明远'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep26-patch-jobs.json')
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
fs.writeFileSync(OUT, JSON.stringify({ replaces: [9762, 9763], keep: [9764, 9765, 9766], submitted }, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 50 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(12000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ replaces: [9762, 9763], keep: [9764, 9765, 9766], submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
