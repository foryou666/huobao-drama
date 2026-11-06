/**
 * 第2集末 + 第3集初补拍（截图漏戏）：
 * 2-1D：你等着 → 转身推餐车往回 → 苏然摘眼罩坐直 → 手机红点录音开始
 * 3-0A：手机横放小桌板录音条在走 → 周晓推着车回来停座位边 → 弯腰压低声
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
  CABIN_LOCK,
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
  cabin: pickScene('客机客舱', '日'),
  aisle: pickScene('客机客舱过道', '日'),
  zhouxiao: pickChar('周晓'),
  suran: pickChar('苏然'),
  phone: pickProp('手机'),
  mask: pickProp('蒸汽眼罩'),
  pillow: pickProp('充气颈枕'),
}
const VOICES = {
  zhouxiao: pickVoice('周晓'),
}
const LABELS = {
  cabin: '客机客舱',
  aisle: '客机客舱过道',
  zhouxiao: '周晓',
  suran: '苏然',
  phone: '手机',
  mask: '蒸汽眼罩道具',
  pillow: '充气颈枕道具',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁】
- 苏然=年轻商务女性，坐 14A 靠窗，脸跟参考图；禁止空乘制服。
- 周晓=年轻空乘制服，站过道推餐车，脸跟参考图；禁止坐进 14A。
谁说话切谁脸；禁止串脸。`

const PROP_LOCK = `【道具死锁】
- 蒸汽眼罩：哑光中灰+黑松紧带；苏然摘下时可握手里或放膝上。
- 充气颈枕：浅灰U型，可仍在脖子上。
- 手机：跟参考图；录音时只允许红点/极简录音条，禁止可读文字烧录、禁止花字UI。
- 餐车：航空银色餐车，周晓双手推。`

const SHOTS_EP2 = [
  {
    code: '2-1D',
    duration: 15,
    assets: ['cabin', 'aisle', 'zhouxiao', 'suran', 'phone', 'mask', 'pillow'],
    voices: ['zhouxiao'],
    title: '你等着·推车回·摘眼罩·红点录音v1',
    prompt: `[分镜编号]：2-1D｜你等着·推车回·摘眼罩·红点录音v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍第2集场4结尾，剧情不得删。

${IDENTITY}
${PROP_LOCK}

[场景空间]
日，客机客舱后舱过道接到第14排。接后舱留证之后。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·你等着 / 近景】
【85mm｜只拍周晓单人近景｜常速定机｜后舱站立，锁手机塞回围裙口袋，理头发，冷笑张嘴｜焦点锁周晓｜无字幕】
周晓（冷笑，快）：“你等着。”

【镜头2·转身推车 / 近景】
【50mm｜拍周晓与餐车｜常速硬切｜她转过身，双手推起餐车｜焦点锁手与车把｜无字幕｜≤0.4秒】
（动作：转身推车。）

【镜头3·车轮往回 / 中景】
【35mm｜拍过道餐车｜常速跟｜车轮压过地毯，慢慢往客舱前排方向推｜焦点锁餐车轮｜无字幕｜≤0.5秒】
（动作：往回走。）

【镜头4·摘下眼罩 / 近景】
【85mm｜只拍苏然｜常速硬切｜过道那头切回 14A；她摘下蒸汽眼罩，坐直了｜画面左侧舷窗｜焦点锁苏然脸与手｜无字幕】
（动作：摘眼罩坐直。无台词。）

【镜头5·点开手机 / 近景】
【85mm｜拍苏然与手机｜常速硬切｜她把手机屏幕点开｜焦点锁手机屏｜无字幕｜≤0.3秒】
（动作：点开屏幕。）

【镜头6·红色圆点录音 / 近景收尾】
【100mm｜拍手机屏特写再拉苏然眼｜常速定机｜屏幕上一个红色圆点；录音开始了｜焦点锁红点再锁苏然眼神｜无字幕｜禁止可读文字】
（无台词收束，接第3集：录音已开。）

[镜头语言]
你等着 → 转身推车 → 车轮往回 → 摘眼罩坐直 → 点开手机 → 红点录音开始。

${FAST_STYLE}
`,
  },
]

const SHOTS_EP3 = [
  {
    code: '3-0A',
    duration: 12,
    assets: ['cabin', 'aisle', 'suran', 'zhouxiao', 'phone'],
    voices: [],
    title: '手机横放录音·推车回来·弯腰v1',
    prompt: `[分镜编号]：3-0A｜手机横放录音·推车回来·弯腰v1
时长：约 11-12s｜镜头数：5 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。补拍第3集场5开头，剧情不得删。本镜无对白，只建立录音与推车回来。

${IDENTITY}
${PROP_LOCK}

[场景空间]
日，客机客舱第14排。接第2集红点录音之后。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·手机横放 / 近景】
【85mm｜拍苏然小桌板｜常速定机｜苏然把手机横放在小桌板上｜画面左侧舷窗｜焦点锁手机｜无字幕】
（动作：横放手机。无台词。）

【镜头2·录音条在走 / 特写】
【100mm｜拍手机屏｜常速定机｜屏幕上录音条在走；红点仍亮｜焦点锁录音条｜无字幕｜禁止可读字幕文字】
（动作：录音进行中。）

【镜头3·推着车回来 / 中景】
【35mm｜拍过道｜常速跟｜周晓推着餐车从过道回来，朝第14排靠近｜焦点锁餐车与周晓｜无字幕】
（动作：推车回来。）

【镜头4·停在座位边 / 近景】
【50mm｜拍周晓｜常速硬切｜餐车停在苏然座位边｜焦点锁周晓站位｜无字幕｜≤0.3秒】
（动作：停下。）

【镜头5·弯腰压低声 / 近景收尾】
【85mm｜只拍周晓｜常速定机｜弯下腰，压低声音准备开口；尚未说话｜焦点锁周晓｜无字幕】
（无台词收束，接下镜「女士您这脾气」。）

[镜头语言]
手机横放 → 录音条在走 → 推车回来 → 停座位边 → 弯腰压低声。

${FAST_STYLE}
`,
  },
]

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[2] = { bridge: ['你等着'] }
REQUIRED_LINES[3] = { bridge: [] }
assertDialogueCoverage(2, SHOTS_EP2, { extraKeys: ['bridge'] })
// 3-0A 纯动作无对白，跳过对稿（不调用 assert，或传空清单）
console.log('dialogue_coverage ep2 bridge OK; ep3-0A action-only skip')

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
await certifyNames(db, token, ['苏然', '周晓'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep2-ep3-bridge-jobs.json')
const submitted = []

async function runEpisode(epNo, shots) {
  const ep = (drama.episodes || []).find(
    (e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo,
  )
  if (!ep) throw new Error('missing ep ' + epNo)
  for (const shot of shots) {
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
}

await runEpisode(2, SHOTS_EP2)
await runEpisode(3, SHOTS_EP3)

console.log('NEW_IDS', submitted.map((s) => `${s.code}#${s.id}`).join(' | '))
fs.writeFileSync(OUT, JSON.stringify({ submitted }, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 40 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
