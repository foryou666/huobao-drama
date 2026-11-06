/**
 * 第12集修补：
 * 1) 重提原 #9706（12-1C）：僵持对白，周晓正常说台词，禁止自泼/头上浇咖啡
 * 2) 新补 12-1D：站起 →「女士？您要什么？」→ 解安全带 → 整壶咖啡浇在苏然额顶（周晓倒的）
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
  laptop: pickProp('笔记本电脑'),
  pot: pickProp('航空咖啡壶'),
}
const VOICES = {
  zhouxiao: pickVoice('周晓'),
  suran: pickVoice('苏然'),
}
const LABELS = {
  cabin: '客机客舱',
  aisle: '客机客舱过道',
  zhouxiao: '周晓',
  suran: '苏然',
  laptop: '笔记本电脑',
  pot: '航空咖啡壶',
}
const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const IDENTITY = `【身份死锁】
- 苏然=年轻商务女性，坐 14A 靠窗，脸跟参考图；禁止空乘制服。
- 周晓=年轻空乘制服，站过道，脸跟参考图；禁止坐进 14A。
谁说话切谁脸；禁止串脸。`

const NO_SELF_POUR = `【肢体/泼洒死锁·最高优先级】
- 周晓说台词时：头发/脸/制服必须干净，禁止任何液体浇到周晓头上、脸上、肩上。
- 禁止周晓自己往自己头上倒咖啡；禁止壶口对着周晓自己。
- 本镜周晓只双手捧壶站过道，壶底可悬在苏然手臂上方，但壶口不倾倒、不泼洒。
- 每人只有两只手，禁止三只手、多余肢体。`

const SHOTS = [
  {
    code: '12-1C',
    duration: 15,
    assets: ['cabin', 'aisle', 'zhouxiao', 'suran', 'laptop', 'pot'],
    voices: ['zhouxiao', 'suran'],
    title: '僵持放壶·正常说台词·禁自泼v2',
    prompt: `[分镜编号]：12-1C｜僵持放壶·正常说台词·禁自泼v2
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。原对白保留。

${IDENTITY}
${NO_SELF_POUR}

[场景空间]
日，客机客舱第14排。周晓捧壶僵持，只说话不泼。禁止空镜。

${CABIN_LOCK}
周晓双手捧航空咖啡壶站过道，壶底悬在苏然手臂上方但不倾倒。苏然坐 14A，膝上可有合上的笔记本。

[人物、动作与台词]
【镜头1·你把壶放下 / 近景】
【85mm｜只拍苏然单人近景｜常速定机｜坐 14A 抬头冷静张嘴｜画面左侧舷窗｜焦点锁苏然｜无字幕｜禁止周晓脸｜禁止任何泼洒】
苏然（快）：“你把壶放下。”

【镜头2·原谅就放下 / 近景】
【85mm｜只拍周晓单人近景｜常速硬切｜站过道捧壶；脸发干净无液体；假笑硬撑张嘴｜焦点锁周晓五官｜无字幕｜禁止苏然脸｜禁止咖啡浇周晓】
周晓（快）：“您原谅我，我就放下。”

【镜头3·不会说没关系 / 近景】
【85mm｜只拍苏然单人近景｜常速定机｜仍坐 14A 钉死张嘴｜焦点锁苏然｜无字幕｜禁止泼洒】
苏然（快）：“你把壶举一天，我也不会说「没关系」。”

【镜头4·那我就不放 / 近景】
【85mm｜只拍周晓单人近景｜常速硬切｜捧壶站立，发型服装干净，嘴硬张嘴｜焦点锁周晓｜无字幕｜禁止液体落在周晓身上】
周晓（快）：“那我就不放。”

【镜头5·那是你的事 / 近景】
【85mm｜只拍苏然单人近景｜常速定机｜淡淡张嘴｜焦点锁苏然｜无字幕】
苏然（快）：“那是你的事。”

【镜头6·僵持收束 / 近景】
【50mm｜拍过道｜常速硬切｜周晓仍捧壶站着，苏然低头擦键盘；无倾倒｜焦点锁壶与键盘｜无字幕｜仍禁止泼周晓】
（无台词，0.3秒僵持收束。本镜禁止「女士您要什么」、禁止整壶浇头。）

[镜头语言]
放下 → 原谅就放下 → 不会说没关系 → 就不放 → 那是你的事 → 僵持。

${FAST_STYLE}
`,
  },
  {
    code: '12-1D',
    duration: 15,
    assets: ['cabin', 'aisle', 'suran', 'zhouxiao', 'pot', 'laptop'],
    voices: ['zhouxiao'],
    title: '站起·您要什么·整壶浇苏然额顶v1',
    prompt: `[分镜编号]：12-1D｜站起·您要什么·整壶浇苏然额顶v1
时长：约 14-15s｜镜头数：6 个｜画幅：9:16 竖屏
画风：严格跟参考图。禁止字幕。语速偏快。补拍第12集场24结尾，剧情不得删。

${IDENTITY}

【泼洒方向死锁·最高优先级】
- 咖啡只能从周晓手里的壶，浇到苏然的额顶/头发/脸。
- 禁止浇到周晓自己头上；周晓头发脸必须在倾倒前干净。
- 倾倒瞬间：周晓双手持壶在苏然上方倾倒；苏然直起身被浇。
- 禁止三只手；每人最多两只手。

[场景空间]
日，客机客舱第14排过道。接僵持之后。禁止空镜。

${CABIN_LOCK}

[人物、动作与台词]
【镜头1·撑扶手站起 / 近景】
【50mm｜拍苏然｜常速硬切｜双手撑扶手，慢慢站起来｜焦点锁手与起身｜无字幕｜≤0.4秒】
（动作快切）

【镜头2·女士您要什么 / 近景】
【85mm｜只拍周晓单人近景｜常速定机｜仍捧壶站过道，困惑张嘴；头发脸干净无咖啡｜焦点锁周晓｜无字幕｜禁止自泼】
周晓（愣，快）：“女士？您要什么？”

【镜头3·不解安全带 / 近景】
【85mm｜拍苏然｜常速硬切｜没答话，解开安全带｜焦点锁安全带扣｜无字幕｜≤0.4秒】
（动作，苏然没答。）

【镜头4·直起身一瞬 / 近景】
【85mm｜拍苏然起身｜常速硬切｜她直起身的一瞬｜焦点锁苏然上半身｜无字幕｜≤0.3秒】
（动作快切）

【镜头5·整壶浇额顶 / 近景】
【50mm｜拍苏然额顶与壶口｜常速定机｜周晓壶口朝下，一整壶咖啡从苏然额顶倾下；褐色液体顺发丝流下｜焦点锁额顶与咖啡｜无字幕｜明确浇的是苏然不是周晓】
（动作：咖啡浇苏然。）

【镜头6·周晓持空壶 / 近景收尾】
【85mm｜只拍周晓｜常速硬切｜手里壶已倾空，愣住；自己头上无咖啡｜焦点锁周晓｜无字幕】
（无台词收束，接第13集。）

[镜头语言]
撑扶手站起 → 女士您要什么 → 解安全带 → 直起身 → 整壶浇苏然额顶 → 周晓愣住。

${FAST_STYLE}
`,
  },
]

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)
REQUIRED_LINES[12] = {
  patch: [
    '你把壶放下',
    '您原谅我，我就放下',
    '你把壶举一天，我也不会说「没关系」',
    '那我就不放',
    '那是你的事',
    '女士？您要什么',
  ],
}
assertDialogueCoverage(12, SHOTS, { extraKeys: ['patch'] })

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const epNo = 12
const ep = (drama.episodes || []).find((e) => Number(e.id) === EPISODE_IDS[epNo] || Number(e.episode_number) === epNo)
if (!ep) throw new Error('missing ep 12')

await certifyNames(db, token, ['苏然', '周晓'])

const OUT = path.join(APP, 'data/tmp/kongcheng-ep12-patch-jobs.json')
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

console.log('NEW_IDS', submitted.map((s) => ({ code: s.code, id: s.id })).join(' | '))
console.log(JSON.stringify(submitted, null, 2))

const ids = submitted.map((s) => s.id)
const deadline = Date.now() + 40 * 60 * 1000
while (Date.now() < deadline && ids.length) {
  await sleep(10000)
  const rows = []
  for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
  console.log(new Date().toISOString(), rows.map((r) => `#${r.id}:${r.status}`).join(' '))
  if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
    for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
    fs.writeFileSync(OUT, JSON.stringify({ replaces: 9706, submitted, finals: rows }, null, 2))
    if (rows.some((r) => r.status !== 'completed')) process.exitCode = 1
    break
  }
}
console.log('done', OUT)
