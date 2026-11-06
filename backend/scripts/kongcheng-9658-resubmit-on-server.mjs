/**
 * 重提 #9658（2-1A 偷拍对峙）——说话人脸错，加强身份锁，不挂 hei
 * 线上：npx tsx scripts/kongcheng-9658-resubmit-on-server.mjs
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
  CABIN_LOCK,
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
if (!NO_HEI) console.log('warn: hei may be attached; prefer KONGCHENG_NO_HEI=1')

const db = openDb()
const { admin, token } = await signAdminToken(db)
const { pickChar, pickScene, pickProp, pickVoice } = makeAssetPickers(db)

const ASSETS = {
  cabin: pickScene('客机客舱', '日'),
  // 周晓先于苏然，降低串脸
  zhouxiao: pickChar('周晓'),
  suran: pickChar('苏然'),
  phone: pickProp('手机'),
}
const VOICES = {
  zhouxiao: pickVoice('周晓'),
  suran: pickVoice('苏然'),
}
const LABELS = {
  cabin: '客机客舱',
  zhouxiao: '周晓',
  suran: '苏然',
  phone: '手机',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁·禁止串脸·本镜最高优先级】
- 苏然 = @图片「苏然」年轻商务女性、靠窗坐 14A：只说「你在拍我。」与「公司要求你记录谁的服务？我的，还是你的？」；禁止空乘制服；禁止站过道；禁止举手机偷拍。
- 周晓 = @图片「周晓」年轻空乘制服、站中央过道：只说「我在记录服务过程。」「我们公司要求的。」「都有。」；禁止坐进 14A；禁止换成苏然脸说话。
- 谁说话必须切到谁的脸；苏然台词镜头严禁出现周晓脸张嘴；周晓台词镜头严禁出现苏然脸张嘴。
- @音频：苏然台词只用苏然音色；周晓台词只用周晓音色；禁止串音。`

const shot = {
  code: '2-1A',
  duration: 15,
  // 参考图：周晓在苏然前，降低苏然脸抢走周晓台词
  assets: ['cabin', 'zhouxiao', 'suran', 'phone'],
  voices: ['zhouxiao', 'suran'],
  title: '偷拍对峙·身份锁重提v2',
  prompt: `[分镜编号]：2-1A｜偷拍对峙·身份锁重提v2
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。禁止对坐。原对白不得删减。语速偏快。

${IDENTITY}

[场景空间]
日，内景，H航经济舱第14排。苏然刚被吵醒。禁止空镜。

${CABIN_LOCK}
苏然坐死 14A 靠窗面向机头，浅灰充气颈枕可在脖子上，中灰蒸汽眼罩推上额头。
周晓站中央过道贴 14C 外侧，举手机对准苏然脸，禁止坐下。

[人物、动作与台词]
【镜头1·你在拍我 / 近景】
【85mm｜只拍苏然单人近景｜常速硬切｜仍坐 14A；睁开眼张嘴；前景可虚化手机边｜画面左侧舷窗｜焦点锁苏然五官｜无字幕｜禁止周晓脸入画】
苏然（冷，快）：“你在拍我。”

【镜头2·记录服务 / 近景】
【85mm｜只拍周晓单人近景｜常速定机｜站过道举手机；空乘假笑张嘴｜焦点锁周晓五官｜无字幕｜禁止苏然脸入画】
周晓（职业，快）：“我在记录服务过程。”

【镜头3·公司要求 / 近景】
【85mm｜只拍周晓单人近景｜常速硬切｜同一站位语气更硬张嘴｜焦点锁周晓嘴｜无字幕｜禁止苏然脸】
周晓（硬，快）：“我们公司要求的。”

【镜头4·反问谁 / 近景】
【85mm｜只拍苏然单人近景｜常速定机｜仍坐 14A 盯着过道方向张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕｜禁止周晓脸】
苏然（盯，快）：“公司要求你记录谁的服务？我的，还是你的？”

【镜头5·都有 / 近景】
【85mm｜只拍周晓单人近景｜常速定机｜站过道嘴角一扯张嘴｜焦点锁周晓｜无字幕｜禁止苏然脸】
周晓（轻，快）：“都有。”

【镜头6·收手机推车 / 近景收尾】
【50mm｜只拍周晓｜常速硬切｜手机塞围裙口袋，转身推餐车离开｜焦点锁手与车把｜无字幕｜仍是周晓空乘脸】
（无台词，0.3秒动作收束。）

[镜头语言]
你在拍我 → 记录服务 → 公司要求 → 反问谁 → 都有 → 收手机推车。

${FAST_STYLE}
`,
}

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[2] = {
  shot_2_1a: [
    '你在拍我',
    '我在记录服务过程',
    '我们公司要求的',
    '公司要求你记录谁的服务',
    '都有',
  ],
}
assertDialogueCoverage(2, [shot], { extraKeys: ['shot_2_1a'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 2
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 2')

await certifyNames(db, token, ['苏然', '周晓'])

const OUT = path.join(APP, 'data/tmp/kongcheng-9658-resubmit.json')
const submitted = []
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
console.log('NEW_ID', id)
console.log('submitted', JSON.stringify(submitted, null, 2))
if (!id) throw new Error('no id')

const deadline = Date.now() + 30 * 60 * 1000
while (Date.now() < deadline) {
  await sleep(10000)
  const row = await req(`/videos/${id}`, { token })
  console.log(new Date().toISOString(), `#${row.id}:${row.status}`, row.error_msg || row.video_url || '')
  if (['completed', 'failed', 'cancelled'].includes(String(row.status))) {
    console.log('FINAL', row.id, row.status, row.error_msg || row.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ old_id: 9658, new_id: id, final: { id: row.id, status: row.status, video_url: row.video_url, error_msg: row.error_msg } }, null, 2))
    if (row.status !== 'completed') process.exitCode = 1
    break
  }
}
console.log('done NEW_ID', id)
