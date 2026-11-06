/**
 * 补提第34集失败镜 34-1C（内容安全审核）
 * 保留全部对白；弱化动作措辞；加职场安全声明；不挂 hei
 * 线上：npx tsx scripts/kongcheng-ep34-1c-resubmit-on-server.mjs
 */
import {
  APP,
  DRAMA_ID,
  EPISODE_IDS,
  FAST_STYLE,
  MODEL,
  NO_HEI,
  loadEnvFiles,
  makeAssetPickers,
  openDb,
  req,
  signAdminToken,
  sleep,
  submitShot,
  buildRefHelpers,
  certifyNames,
} from './_kongcheng_spark_lib.mjs'
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'

process.chdir(path.join(APP, 'backend'))
loadEnvFiles()

console.log('NO_HEI', NO_HEI, 'MODEL', MODEL)
if (!NO_HEI) throw new Error('本补提默认不挂 hei，请设 KONGCHENG_NO_HEI=1')

const db = openDb()
const { admin, token } = await signAdminToken(db)
const { pickChar, pickScene, pickProp, pickVoice } = makeAssetPickers(db)

const ASSETS = {
  sc_meeting: pickScene('客户会议室', '日'),
  suran: pickChar('苏然'),
  gu: pickChar('顾明远'),
  phone: pickProp('手机'),
}
const VOICES = { suran: pickVoice('苏然') }
const LABELS = {
  sc_meeting: '客户会议室',
  suran: '苏然',
  gu: '顾明远',
  phone: '手机',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const SAFE = `[安全合规]职场会议室商务访谈；文明克制对谈；无暴力无血腥无伤口特写；无违法暗示；文件仅为普通工作卷宗纸页。`

const shot = {
  code: '34-1C',
  duration: 15,
  assets: ['sc_meeting', 'gu', 'suran'],
  voices: ['suran'],
  title: '十七项·安全重提v2',
  prompt: `[分镜编号]：34-1C｜十七项·安全重提v2
时长：约 14-15s｜镜头数：7 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。原剧本第34集对白不得删减。
${SAFE}

【身份死锁】顾明远=中年男高管脸跟参考图；苏然=年轻商务女性脸跟参考图；禁止串脸。

[场景空间]
日，室内明亮会议室（H航总部服务质量管理部意象）。正装对谈。禁止空镜。语速偏快。

[人物、动作与台词]
【镜头1·翻阅 / 近景】
【50mm｜拍桌面文件夹｜常速硬切｜顾明远翻阅普通纸质卷宗｜焦点锁纸页｜无字幕｜≤0.3秒】
（动作快切）

【镜头2·停住 / 近景】
【85mm｜只拍顾明远｜常速硬切｜翻到某一份停住抬头｜焦点锁顾明远｜无字幕｜≤0.3秒】
（动作快切）

【镜头3·十七项 / 近景】
【85mm｜只拍顾明远单人近景｜常速硬切｜语速偏快张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“十七项。”

【镜头4·一趟航班 / 近景】
【85mm｜只拍顾明远单人近景｜常速硬切｜语速偏快张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“这是你一个人，一趟航班做出来的？”

【镜头5·是 / 近景】
【85mm｜只拍苏然单人近景｜常速硬切｜语速偏快点头张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“是。”

【镜头6·用作依据 / 近景】
【85mm｜只拍顾明远单人近景｜常速硬切｜语速偏快张嘴｜焦点锁顾明远｜无字幕】
顾明远（快）：“这份报告，我可以直接用作内部整改依据吗？”

【镜头7·可以·条件 / 近景收尾】
【85mm｜只拍苏然单人近景｜常速硬切｜语速偏快张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“可以。但我有一个条件。”

[镜头语言]
翻阅 → 停住 → 十七项 → 一趟航班 → 是 → 内部整改依据 → 可以·条件。

${FAST_STYLE}
`,
}

// coverage: only the lines in this shot
const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[34] = {
  resubmit_1c: [
    '十七项',
    '这是你一个人，一趟航班做出来的',
    '是',
    '这份报告，我可以直接用作内部整改依据吗',
    '可以',
    '但我有一个条件',
  ],
}
assertDialogueCoverage(34, [shot], { extraKeys: ['resubmit_1c'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 34
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 34')

await certifyNames(db, token, ['苏然', '顾明远'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep34-1c-resubmit.json')
const submitted = []
process.env.KONGCHENG_FORCE_NEW = '1'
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

const id = submitted[0]?.id
console.log('submitted', JSON.stringify(submitted, null, 2))
if (!id) throw new Error('no id')

const deadline = Date.now() + 25 * 60 * 1000
while (Date.now() < deadline) {
  await sleep(10000)
  const row = await req(`/videos/${id}`, { token })
  console.log(new Date().toISOString(), `#${row.id}:${row.status}`, row.error_msg || row.video_url || '')
  if (['completed', 'failed', 'cancelled'].includes(String(row.status))) {
    console.log('FINAL', row.id, row.status, row.error_msg || row.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ ...submitted[0], final: row }, null, 2))
    if (row.status !== 'completed') process.exitCode = 1
    break
  }
}
console.log('done', OUT)
