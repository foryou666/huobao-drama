/**
 * 第18集场35补拍：行李异常登记单 → 工单0917-0417-01 → 发给郑主任归档
 * 原 18-2C #9732 严重压缩漏戏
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
  zhouxiao: pickChar('周晓'),
  zhoulan: pickChar('周岚'),
  staff: pickChar('客户前台'), // 问询处工作人员
  phone: pickProp('手机'),
  form: pickProp('问卷与笔'),
}
const VOICES = {
  suran: pickVoice('苏然'),
  zhouxiao: pickVoice('周晓'),
  zheng: pickVoice('郑主任'),
}
const LABELS = {
  hall: '机场到达大厅问询柜台',
  suran: '苏然',
  zhouxiao: '周晓',
  zhoulan: '周岚',
  staff: '问询处工作人员',
  phone: '手机',
  form: '行李异常登记单与笔',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁】
- 苏然=年轻商务女性，便装，脸跟参考图；禁止空乘制服。
- 周晓=年轻空乘制服，脸跟参考图。
- 周岚=乘务长制服，脸跟参考图；比周晓略沉稳。
- 工作人员=@问询处工作人员参考图：柜台后职员，便装工牌意象；禁止换成周晓/周岚/苏然的脸。
谁说话切谁脸；禁止串脸。`

const PLACE = `【场景死锁】
日，机场到达大厅 3 号问询处柜台。明亮玻璃幕墙。柜台后有内线电话、键盘、打印机。禁止空镜风景。`

const SHOTS = [
  {
    code: '18-3A',
    duration: 15,
    assets: ['hall', 'staff', 'suran', 'zhouxiao', 'zhoulan', 'form'],
    voices: ['zhouxiao'],
    title: '登记单·工单号警告·签字回执v1',
    prompt: `[分镜编号]：18-3A｜登记单·工单号警告·签字回执v1
时长：约 14-15s｜镜头数：8 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍第18集场35前半，剧情不得删。

${IDENTITY}
${PLACE}

【道具死锁】
- 表格标题意象为《行李异常登记单》（可用纸质表格+笔，禁止可读花字满屏）。
- 回执上必须出现清晰号码意象：0917-0417-01（可短促特写，禁止其它乱码文字）。

[人物、动作与台词]
【镜头1·内线电话 / 近景】
【50mm｜拍柜台后工作人员｜常速硬切｜拿起内线电话说两句，放下听筒，抽出一张表格｜焦点锁手与表格｜无字幕｜≤0.5秒】
（动作）

【镜头2·登记单 / 近景】
【85mm｜只拍工作人员｜常速定机｜把表格推向柜台外，职业张嘴｜焦点锁工作人员｜无字幕】
工作人员（快）：“这张是《行李异常登记单》。您在这儿签字，四十八小时内给您书面答复。”

【镜头3·中午就—— / 近景】
【85mm｜只拍周晓｜常速硬切｜往前一步急切打断张嘴｜焦点锁周晓｜无字幕】
周晓（急，快）：“等一下，行李明天中午就——”

【镜头4·工单号警告 / 近景】
【85mm｜只拍工作人员｜常速硬切｜抬头看周晓一眼，冷静张嘴｜焦点锁工作人员｜无字幕】
工作人员（稳，快）：“女士。这张单子一签，系统里就会生成工单号。有单子，就得上报。”

【镜头5·脸白·按腕 / 近景】
【50mm｜拍周晓与周岚｜常速硬切｜周晓脸一下白了；周岚伸手按住她的手腕｜焦点锁手腕｜无字幕｜≤0.4秒】
（动作：周岚按住周晓手腕。无台词。）

【镜头6·签字 / 近景】
【85mm｜拍苏然｜常速定机｜接过笔低头签完，把单子推回去｜焦点锁签字手｜无字幕｜≤0.5秒】
（动作：签字。）

【镜头7·打印回执 / 近景】
【50mm｜拍打印机与回执｜常速硬切｜工作人员敲键盘；打印机响两声；回执吐出｜焦点锁回执｜无字幕｜≤0.4秒】
（动作：打印。）

【镜头8·工单号 / 特写收尾】
【100mm｜拍回执号码｜常速定机｜上面一行号码：行李工单 0917-0417-01｜焦点锁号码｜无字幕｜号码必须可读】
（无台词收束，接下镜拍照发给郑主任。）

[镜头语言]
抽表 → 登记单台词 → 周晓打断 → 工单上报警告 → 按腕 → 签字 → 打印 → 0917-0417-01。

${FAST_STYLE}
`,
  },
  {
    code: '18-3B',
    duration: 15,
    assets: ['hall', 'suran', 'zhouxiao', 'zhoulan', 'phone', 'form'],
    voices: ['suran', 'zhouxiao', 'zheng'],
    title: '拍回执·发给郑主任·归档·别说话v1',
    prompt: `[分镜编号]：18-3B｜拍回执·发给郑主任·归档·别说话v1
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。补拍第18集场35后半，剧情不得删。

${IDENTITY}
${PLACE}

【道具/消息死锁】
- 回执号码 0917-0417-01 可见。
- 手机聊天只允许极简气泡/头像意象；对话框顶端可示意「郑主任」三字，禁止大段可读乱码。
- 禁止切到郑主任本人出镜；消息台词用音色，画面只拍手机屏或苏然看手机。

[人物、动作与台词]
【镜头1·看回执 / 近景】
【85mm｜拍苏然｜常速定机｜把回执拿起来看一眼；回执上 0917-0417-01 清楚｜焦点锁苏然与回执｜无字幕｜≤0.3秒】
（动作）

【镜头2·拍照 / 近景】
【85mm｜拍苏然举手｜常速硬切｜举起手机对着回执拍一张；快门声很轻｜焦点锁手机与回执｜无字幕｜≤0.4秒】
（动作：拍照。）

【镜头3·谢谢 / 近景】
【85mm｜只拍苏然｜常速定机｜淡淡张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“谢谢。”

【镜头4·走廊发图 / 近景】
【50mm｜拍苏然｜常速硬切｜转身走出问询处，在走廊停一下，掏出手机把回执照片发出去｜焦点锁手机操作｜无字幕｜≤0.5秒】
（动作：发给郑主任。）

【镜头5·归档回复 / 特写】
【100mm｜只拍手机屏｜常速定机｜三秒后对面回复；气泡意象；无郑主任真人出镜｜焦点锁屏幕｜无字幕｜禁止其它花字】
郑主任（消息，男声，快）：“收到。这份我直接归档。”

【镜头6·姐 / 近景】
【85mm｜只拍周晓｜常速硬切｜仍站柜台边，看着苏然背影，低声张嘴｜焦点锁周晓｜无字幕】
周晓（虚，快）：“姐。”

【镜头7·别说话 / 近景收尾】
【85mm｜只拍周岚｜常速硬切｜按住妹妹，把她的手从柜台上拿下来，压声张嘴｜焦点锁周岚｜无字幕】
周岚（压，快）：“别说话。”

[镜头语言]
看回执 → 拍照 → 谢谢 → 走廊发给郑主任 → 归档回复 → 姐 → 别说话。

${FAST_STYLE}
`,
  },
]

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[18] = {
  scene35: [
    '这张是《行李异常登记单》',
    '您在这儿签字，四十八小时内给您书面答复',
    '等一下，行李明天中午就——',
    '这张单子一签，系统里就会生成工单号',
    '有单子，就得上报',
    '谢谢',
    '收到。这份我直接归档',
    '姐',
    '别说话',
  ],
}
assertDialogueCoverage(18, SHOTS, { extraKeys: ['scene35'] })
// 工单号必须进 prompt
if (!SHOTS.some((s) => s.prompt.includes('0917-0417-01'))) throw new Error('missing work order number')

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 18
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 18')

await certifyNames(db, token, ['苏然', '周晓', '周岚', '客户前台', '郑主任'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep18-patch-jobs.json')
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
fs.writeFileSync(OUT, JSON.stringify({ replaces: 9732, note: '补场35登记单/工单/归档', submitted }, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 40 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ replaces: 9732, submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
