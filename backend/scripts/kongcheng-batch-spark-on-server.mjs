/**
 * 批量跑《请别叫醒我》第 FROM–TO 集：Seedance 2.0 480p，默认不挂 hei，快节奏，对白全覆盖
 * 线上：npx tsx scripts/kongcheng-batch-spark-on-server.mjs
 * env: KONGCHENG_FROM=6 KONGCHENG_TO=62 KONGCHENG_NO_HEI=1
 */
import fs from 'fs'
import path from 'path'
import { pathToFileURL } from 'url'
import {
  APP,
  DRAMA_ID,
  EPISODE_IDS,
  HEI_PATH,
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
  urlOf,
} from './_kongcheng_spark_lib.mjs'
import { buildPackForEpisode } from './_kongcheng_auto_packs.mjs'

process.chdir(path.join(APP, 'backend'))
loadEnvFiles()

const FROM = Number(process.env.KONGCHENG_FROM || 6)
const TO = Number(process.env.KONGCHENG_TO || 62)
const ONLY_EPS = new Set(
  String(process.env.KONGCHENG_ONLY_EPS || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number),
)
const ONLY_CODES = new Set(
  String(process.env.KONGCHENG_ONLY_CODES || '')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)
const FORCE_NEW = ['1', 'true', 'yes'].includes(String(process.env.KONGCHENG_FORCE_NEW || '').toLowerCase())
const OUT = process.env.KONGCHENG_BATCH_OUT || path.join(APP, 'data/tmp/kongcheng-batch-spark-jobs.json')
const POLL_EACH = ['1', 'true', 'yes'].includes(String(process.env.KONGCHENG_POLL_EACH || '').toLowerCase())

if (!NO_HEI) {
  const heiAbs = path.join(APP, 'data', HEI_PATH)
  if (!fs.existsSync(heiAbs)) throw new Error('hei.mp4 missing: ' + heiAbs)
  console.log('hei.mp4 ok')
} else {
  console.log('NO_HEI on — 全程不挂 hei.mp4')
}

const db = openDb()
const { admin, token } = await signAdminToken(db)
console.log('admin', admin.id, admin.username, 'credits', admin.credits_balance, 'MODEL', MODEL, 'range', FROM, '-', TO)

const { pickChar, pickScene, pickProp, pickVoice } = makeAssetPickers(db)

const ASSETS = {
  cabin: pickScene('客机客舱', '日'),
  aisle: pickScene('客机客舱过道', '日'),
  bathroom: pickScene('客机洗手间', '日'),
  sc_arrival: pickScene('机场到达大厅', '日'),
  sc_arrival_hall: pickScene('机场到达厅', '日'),
  sc_baggage: pickScene('机场到达厅行李提取区', '日'),
  sc_ride: pickScene('网约车后排', '日'),
  sc_meeting: pickScene('客户会议室', '日'),
  sc_hotel: pickScene('酒店房间', '日'),
  sc_bedroom: pickScene('苏然卧室', '日'),
  suran: pickChar('苏然'),
  zhouxiao: pickChar('周晓'),
  zhoulan: pickChar('周岚'),
  wang: pickChar('王翠兰'),
  lin: pickChar('林姐'),
  passer: pickChar('过道吃瓜乘客'),
  companion: pickChar('王翠兰同伴'),
  crew: pickChar('乘务同事'),
  zheng: pickChar('郑主任'),
  gu: pickChar('顾明远'),
  li: pickChar('李广发'),
  liu: pickChar('刘总'),
  zhang: pickChar('张总'),
  fang: pickChar('方小雨'),
  he: pickChar('何主管'),
  chen: pickChar('陈棒'),
  wu: pickChar('同事小吴'),
  front: pickChar('客户前台'),
  driver: pickChar('网约车司机'),
  form: pickProp('问卷与笔'),
  phone: pickProp('手机'),
  note: pickProp('黄色便利贴'),
  laptop: pickProp('笔记本电脑'),
  coffee: pickProp('纸杯咖啡'),
  pot: pickProp('航空咖啡壶'),
}

const VOICES = {}
for (const name of ['苏然', '周晓']) {
  const v = pickVoice(name)
  if (v) VOICES[name === '苏然' ? 'suran' : 'zhouxiao'] = v
}

const LABELS = {
  cabin: '客机客舱',
  aisle: '客机客舱过道',
  bathroom: '客机洗手间',
  sc_arrival: '机场到达大厅',
  sc_arrival_hall: '机场到达厅',
  sc_baggage: '机场到达厅行李提取区',
  sc_ride: '网约车后排',
  sc_meeting: '客户会议室',
  sc_hotel: '酒店房间',
  sc_bedroom: '苏然卧室',
  suran: '苏然',
  zhouxiao: '周晓',
  zhoulan: '周岚',
  wang: '王翠兰',
  lin: '林姐',
  passer: '过道吃瓜乘客',
  companion: '王翠兰同伴',
  crew: '乘务同事',
  zheng: '郑主任',
  gu: '顾明远',
  li: '李广发',
  liu: '刘总',
  zhang: '张总',
  fang: '方小雨',
  he: '何主管',
  chen: '陈棒',
  wu: '同事小吴',
  front: '客户前台',
  driver: '网约车司机',
  form: '问卷与笔',
  phone: '手机',
  note: '黄色便利贴',
  laptop: '笔记本电脑',
  coffee: '纸杯咖啡',
  pot: '航空咖啡壶',
}

const { contentRefs, headerOf } = buildRefHelpers(ASSETS, VOICES, LABELS)

const { assertDialogueCoverage, REQUIRED_LINES } = await import(
  pathToFileURL(path.join(APP, 'backend/scripts/_kongcheng_dialogue_coverage.mjs')).href
)

const opts = await req('/videos/spark-hub-options', { token })
const configId = opts.config_id
if (!configId) throw new Error('no spark hub config')

const drama = await req(`/dramas/${DRAMA_ID}?workbench=1`, { token })
const submitted = []

await certifyNames(db, token, ['苏然', '周晓', '周岚', '王翠兰', '林姐', '过道吃瓜乘客', '郑主任'])

for (let epNo = FROM; epNo <= TO; epNo++) {
  if (ONLY_EPS.size && !ONLY_EPS.has(epNo)) continue
  console.log('\n======== EP', epNo, '========')
  const pack = buildPackForEpisode(epNo)
  // 动态注册必收台词
  REQUIRED_LINES[epNo] = { all: pack.requiredLines }
  assertDialogueCoverage(epNo, pack.shots)

  const epId = EPISODE_IDS[epNo]
  const ep =
    (drama.episodes || []).find((e) => Number(e.id) === epId || Number(e.episode_number) === epNo) ||
    null
  if (!ep) throw new Error('missing episode ' + epNo)
  await req(`/episodes/${ep.id}`, {
    method: 'PUT',
    token,
    body: { title: pack.title, content: pack.script, script_content: pack.script },
  })
  console.log('updated script', pack.title, 'shots', pack.shots.length, 'dlg', pack.requiredLines.length)

  // 认证本集出现的角色
  const needCert = new Set()
  for (const shot of pack.shots) {
    for (const k of shot.assets) {
      if (LABELS[k] && ASSETS[k] && !['cabin', 'aisle', 'bathroom'].includes(k) && !k.startsWith('sc_') && !['form', 'phone', 'note', 'laptop', 'coffee', 'pot'].includes(k)) {
        needCert.add(LABELS[k])
      }
    }
  }
  if (needCert.size) await certifyNames(db, token, [...needCert])

  for (const shot of pack.shots) {
    if (ONLY_CODES.size && !ONLY_CODES.has(shot.code)) {
      console.log('skip code', shot.code)
      continue
    }
    // 过滤未知 asset key
    shot.assets = shot.assets.filter((k) => ASSETS[k])
    if (!shot.assets.length) shot.assets = ['cabin', 'suran']
    shot.voices = (shot.voices || []).filter((k) => VOICES[k])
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
      FORCE_NEW,
      OUT,
      submitted,
    })
  }

  if (POLL_EACH) {
    const ids = submitted.filter((s) => s.episode === epNo).map((s) => s.id)
    const deadline = Date.now() + 40 * 60 * 1000
    while (Date.now() < deadline && ids.length) {
      await sleep(12000)
      const rows = []
      for (const id of ids) rows.push(await req(`/videos/${id}`, { token }))
      console.log(
        'poll ep' + epNo,
        rows.map((r) => `#${r.id}:${r.status}`).join(' '),
      )
      if (rows.every((r) => ['completed', 'failed', 'cancelled'].includes(String(r.status)))) {
        for (const r of rows) console.log('FINAL', r.id, r.status, r.error_msg || r.video_url || '')
        break
      }
    }
  }
}

fs.writeFileSync(
  OUT,
  JSON.stringify({ drama_id: DRAMA_ID, from: FROM, to: TO, hei: NO_HEI ? null : HEI_PATH, submitted, finished_at: new Date().toISOString() }, null, 2),
)
console.log('batch done', submitted.length, 'jobs', OUT)
