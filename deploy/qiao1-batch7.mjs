import 'dotenv/config'
import fs from 'fs'
import Database from 'better-sqlite3'
import { signUserToken } from '../src/middleware/auth.ts'

const STOP = '/tmp/qiao1-batch.stop'

function randomWaitMs() {
  return 60000 + Math.floor(Math.random() * 60001)
}

const A = {
  lig: ['李桂芬（1）', 'static/assets/7f1ef8e6-b7a0-4416-805b-47fa6ca69aa9.png'],
  ligA: ['李桂芬的声音', 'static/assets/e0779217-b2ff-44bc-8d9b-498e2fe46a06.mp3'],
  wei: ['张薇', 'static/assets/7fa5d57d-09f0-4328-a073-48336712bff5.png'],
  su: ['苏婉清', 'static/assets/cd59a7d5-3094-413e-9638-fbe8c6dc6c29.png'],
  suA: ['苏婉晴的声音', 'static/assets/cc2da899-b215-4900-a130-f8cc47d45a76.mp3'],
  officeG: ['桂芬餐饮办公室', 'static/assets/f5bce366-a3f9-46a1-8307-723acebab465.png'],
  shop: ['桂芬卤味实体店', 'static/assets/c285f5e6-a12a-4179-8045-befb75b7ff46.png'],
  hallMeet: ['发布会会议厅', 'static/uploads/67d5a413-b158-46ac-be81-4f70c4e7d968.png'],
}

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
严格使用已给参考图的人物与场景。没有参考图的人物按文字外貌当场生成真人，全片同一人不要换脸；禁止长成已有参考角色。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。禁止长时间无台词。
每条分镜必须有完整对白，说话人开口对着说。分镜台词时长加总必须达到15秒。禁止闭口反应镜、禁止无台词硬切空镜、禁止省略号半句就切走。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。
大屏和纸张不要出现可读文字、账号、数字编号。`

function header(imgs, auds) {
  const img = imgs.map((n, i) => `@图片${i + 1}是${n}`).join('，')
  const aud = auds.map((n, i) => `@音频${i + 1}是${n}的声音`).join('，')
  return `${img ? `${img}。` : ''}${aud ? `${aud}。` : ''}禁止出现任何字幕。`
}
function toRefs(pairs) {
  return pairs.map(([label, url]) => {
    const isAud = String(url).endsWith('.mp3')
    return { type: isAud ? 'audio' : 'image', role: isAud ? 'reference_audio' : 'reference_image', label, url }
  })
}
function pack({ ep, code, title, imgPairs, audPairs, body }) {
  const images = imgPairs.map((x) => x[0].replace(/（1）/, ''))
  const audios = audPairs.map((x) => x[0].replace('的声音', ''))
  return {
    episodeNumber: ep,
    code,
    title,
    images,
    audios,
    contentRefs: toRefs([...imgPairs, ...audPairs]),
    body,
  }
}

const CAP = `无参考图人物（锁脸，与29-1A同一人）：资本代表，四十岁男人，高定西装，金表。禁止长成周副总或赵德发。`

const shots = [
  pack({
    ep: 29, code: '29-1F', title: '所有账现在公开',
    imgPairs: [A.lig, A.hallMeet],
    audPairs: [A.ligA],
    body: `本镜开始（入围发布会会议厅白天）：
李桂芬坐前排。资本代表同一张脸在侧。不要双人中景。

${CAP}
无参考图人物（锁脸）：女来宾，三十岁，便装，不要胸牌、不要手持话筒台标。禁止长成苏婉清或李桂芬。

本镜允许：女来宾问；资本代表阴阳；李桂芬公开对账。全程开口。

分镜：
镜头1｜女来宾｜50mm｜4.6秒
对着说：“李姐，网上有人说助餐账对不上。你今天给个说法行不行？”
镜头2｜资本代表｜50mm｜5.4秒
对着说：“别拿苦日子博同情。越把自己说得干净，越像账里有问题。大家有权先问清楚。”
镜头3｜李桂芬｜50mm｜5.0秒
对着说：“所有账，现在公开。谁来都能看。我不怕对。”

本镜结束：李桂芬坐着说完。资本代表在侧。会议厅白天。`,
  }),
  pack({
    ep: 29, code: '29-1G', title: '回店把旧铁盒拿来',
    imgPairs: [A.lig, A.wei, A.hallMeet],
    audPairs: [A.ligA],
    body: `本镜开始：同一会议厅座位区。李桂芬侧头对张薇说。不要双人中景。

本镜允许：李桂芬交代；张薇应；李桂芬再叮嘱。全程开口。

分镜：
镜头1｜李桂芬｜50mm｜5.2秒
对着说：“薇薇，回店里一趟。床底下那个旧铁盒，原封给我拿来。”
镜头2｜张薇｜50mm｜4.6秒
对着说：“现在就去？那是您记账用的旧盒子吧。”
镜头3｜李桂芬｜50mm｜5.2秒
对着说：“对。二十年前怎么记的，今天就怎么摊开。我最不怕对账。”

本镜结束：张薇起身方向。李桂芬还坐着。会议厅在。`,
  }),
  pack({
    ep: 30, code: '30-1A', title: '你敢把账放出来吗',
    imgPairs: [A.lig, A.hallMeet],
    audPairs: [A.ligA],
    body: `本镜开始（同一发布会会议厅）：
资本代表同一张脸站着说。李桂芬坐着。不要双人中景。不要可读大屏字。

${CAP}

本镜允许：资本代表两句；李桂芬应战。全程开口。

分镜：
镜头1｜资本代表｜50mm｜5.0秒
对着说：“李桂芬，你敢把完整进出台账当众放出来吗？空口说干净没用。”
镜头2｜资本代表｜50mm｜5.0秒
对着说：“吃过苦不代表永远善良。大家有权先问清楚，你别躲。”
镜头3｜李桂芬｜50mm｜5.0秒
对着说：“拿来。我当众对。旧账新账一起摊。”

本镜结束：李桂芬坐着应战。资本代表站着。`,
  }),
  pack({
    ep: 30, code: '30-1B', title: '挣五块记五块',
    imgPairs: [A.wei, A.lig, A.hallMeet],
    audPairs: [A.ligA],
    body: `本镜开始：张薇抱着一只生锈铁皮盒上台阶。盒不要打开撒钱。不要证件编号。李桂芬接过。

本镜允许：张薇交盒；李桂芬两句旧账。全程开口。

分镜：
镜头1｜张薇｜50mm｜4.6秒
抱着铁盒对着说：“妈，旧铁盒我拿来了。原封没动。”
镜头2｜李桂芬｜50mm｜5.4秒
接过盒子对着说：“二十年前，摆摊挣五块我记五块，给婆婆看病花三百也记三百。”
镜头3｜李桂芬｜50mm｜5.0秒
对着说：“我最不怕对账。今天就把旧本子摊开给大家看。”

本镜结束：铁盒在李桂芬手里。张薇在侧。会议厅在。`,
  }),
  pack({
    ep: 30, code: '30-1C', title: '钱是她垫进去的',
    imgPairs: [A.lig, A.hallMeet],
    audPairs: [A.ligA],
    body: `本镜开始：同一会议厅。对账的人便装站话筒前。李桂芬在座位。不要制服、不要胸牌执法造型。

无参考图人物（锁脸）：对账先生，四十岁，眼镜，白衬衫。禁止长成资本代表或周副总。

本镜允许：对账先生说明垫付；李桂芬补一句；对账先生下结论。全程开口。

分镜：
镜头1｜对账先生｜50mm｜5.2秒
对着说：“这笔钱不是拿走了。备注写得很清楚，是她个人垫给老人做手术餐。”
镜头2｜李桂芬｜50mm｜4.6秒
对着说：“旧账本和助餐流水，今天一起摊开。一笔都没藏。”
镜头3｜对账先生｜50mm｜5.2秒
对着说：“对过了。老人该有的一份没少，反而是她自己垫进去的。”

本镜结束：对账先生在。李桂芬在座位。铁盒在桌上。`,
  }),
  pack({
    ep: 30, code: '30-1D', title: '送饭从没问镜头在哪',
    imgPairs: [A.lig, A.hallMeet],
    audPairs: [A.ligA],
    body: `本镜开始：同一会议厅座位区。老人代表开口。资本代表稍后自己离席，不要被人架走。

${CAP}
无参考图人物（锁脸）：老人代表，七十岁男人，短发布衫。禁止长成王老太。

本镜允许：老人代表作证；李桂芬应；资本代表自己说先走。全程开口。

分镜：
镜头1｜老人代表｜50mm｜5.2秒
对着说：“她送饭时从没问镜头在哪。谁说她假，我们第一个不答应！”
镜头2｜李桂芬｜50mm｜4.6秒
对着说：“老人吃上热饭，比什么称号都重要。账摊开了，我心里踏实。”
镜头3｜资本代表｜50mm｜5.2秒
对着说：“那我先离席。对完账再谈合作不迟。”自己转身走。

本镜结束：资本代表已转身。李桂芬在。老人代表在。`,
  }),
  pack({
    ep: 30, code: '30-1E', title: '不要别人送来的董事长',
    imgPairs: [A.su, A.lig, A.hallMeet],
    audPairs: [A.suA, A.ligA],
    body: `本镜开始：同一会议厅舞台口。苏婉清开口。文件不要可读姓名编号。

本镜允许：苏婉清让位；李桂芬推回；苏婉清同意合并。全程开口。

分镜：
镜头1｜苏婉清｜50mm｜5.0秒
对着说：“我退下来。位置给你。你来坐这个位置。”
镜头2｜李桂芬｜50mm｜5.4秒
把文件推回去，对着说：“我不要别人送来的董事长。我要以桂分民生餐饮创始人的身份，跟福康苑平等合并。”
镜头3｜苏婉清｜50mm｜4.6秒
对着说：“好。那就并。两家平着坐，一起做助餐。”

本镜结束：文件被推回。苏婉清在。李桂芬在。`,
  }),
  pack({
    ep: 30, code: '30-1F', title: '两家平着坐一起做',
    imgPairs: [A.lig, A.wei, A.su, A.hallMeet],
    audPairs: [A.ligA, A.suA],
    body: `本镜开始：同一会议厅。不要大屏可读字，改口播。张薇在。

本镜允许：李桂芬宣布；张薇接；苏婉清收。全程开口。

分镜：
镜头1｜李桂芬｜50mm｜5.2秒
对着说：“从今天起，两家一起做助餐。位置平着坐，谁也不压谁。”
镜头2｜张薇｜50mm｜4.8秒
对着说：“妈，横批还写我们家。店还开，饭还送。”
镜头3｜苏婉清｜50mm｜5.0秒
对着说：“写我们家。灯亮着，门开着，咱们回家吃饭。”

本镜结束：三人还在会议厅。文件合上。`,
  }),
  pack({
    ep: 30, code: '30-1G', title: '认回被委屈了二十年的自己',
    imgPairs: [A.lig, A.su, A.wei, A.shop],
    audPairs: [A.ligA, A.suA],
    body: `本镜开始（新场，桂芬卤味店门口夜晚）：
旧卤锅摆在门口。暖灯。不要扎堆全景，切单人。不要字幕条。

本镜允许：李桂芬终句；张薇应；苏婉清收。全程开口。

分镜：
镜头1｜李桂芬｜50mm｜5.4秒
对着旧卤锅说：“我认回的不只是亲妈，也是被我委屈了二十年的自己。”
镜头2｜张薇｜50mm｜4.6秒
对着说：“妈，灯亮着，店开着。我们在。”
镜头3｜苏婉清｜50mm｜5.0秒
对着说：“回家吃饭。以后这块，写我们家。”

本镜结束：店门开着。旧卤锅在。三人在门口。全剧终，不要字幕。`,
  }),
]

function ensureEpisode(db, dramaId, n, ep1) {
  const row = db.prepare(`SELECT id, episode_number FROM episodes WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')`).get(dramaId, n)
  if (row) return row
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19)
  db.prepare(`INSERT INTO episodes (drama_id,episode_number,title,status,image_config_id,video_config_id,audio_config_id,created_at,updated_at) VALUES (?,?,?,'draft',?,?,?,?,?)`)
    .run(dramaId, n, `第${n}集`, ep1?.image_config_id ?? null, ep1?.video_config_id ?? null, ep1?.audio_config_id ?? null, ts, ts)
  return db.prepare(`SELECT id, episode_number FROM episodes WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')`).get(dramaId, n)
}

function log(line) {
  console.log(`[${new Date().toISOString()}] ${line}`)
}

async function submitShot(shot, ctx) {
  const ep = ensureEpisode(ctx.db, 32, shot.episodeNumber, ctx.ep1)
  const prompt = `${header(shot.images, shot.audios)}\n【第${shot.episodeNumber}集｜${shot.code}｜${shot.title}】\n${RULES}\n\n${shot.body}`
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${ctx.token}` }
  if (ctx.teamId) headers['X-Team-Id'] = String(ctx.teamId)
  const res = await fetch('http://127.0.0.1:5679/api/v1/videos', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      funshion: true,
      provider: 'funshion_web',
      model: 'funshion-video-seedance-2.0-fast',
      duration: 15,
      aspect_ratio: '9:16',
      resolution: '480p',
      drama_id: 32,
      episode_id: ep.id,
      episode_number: shot.episodeNumber,
      prompt,
      content_refs: shot.contentRefs,
    }),
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  if (!res.ok) {
    log(`FAIL ${shot.code} HTTP ${res.status} ${text.slice(0, 400)}`)
    throw new Error(`${shot.code} failed`)
  }
  log(`OK ${shot.code} video #${json?.data?.id} episode=${shot.episodeNumber} status=${json?.data?.status}`)
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

if (shots.length !== 9) {
  log(`WARN shot count ${shots.length} expected 9`)
}

try { fs.unlinkSync(STOP) } catch {}

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db')
const user = db.prepare('SELECT id, username, display_name, role, is_active FROM users WHERE username=?').get('qiao1')
if (!user?.is_active) throw new Error('qiao1 不可用')
const ep1 = db.prepare(`SELECT image_config_id, video_config_id, audio_config_id FROM episodes WHERE drama_id=32 AND episode_number=1 AND (deleted_at IS NULL OR deleted_at='')`).get()
const team = db.prepare('SELECT team_id FROM team_members WHERE user_id=? ORDER BY team_id').get(user.id)
const drama = db.prepare('SELECT team_id FROM dramas WHERE id=32').get()
const token = await signUserToken({ id: user.id, username: user.username, displayName: user.display_name || user.username, role: user.role })
const ctx = { db, ep1, token, teamId: team?.team_id || drama?.team_id }

log(`batch7 start count=${shots.length} ${shots[0].code}..${shots.at(-1).code} interval=60-120s random`)

for (let i = 0; i < shots.length; i++) {
  if (fs.existsSync(STOP)) {
    log('stopped by /tmp/qiao1-batch.stop')
    break
  }
  if (i > 0) {
    const wait = randomWaitMs()
    log(`wait ${Math.round(wait / 1000)}s before ${shots[i].code}`)
    await sleep(wait)
    if (fs.existsSync(STOP)) {
      log('stopped by /tmp/qiao1-batch.stop')
      break
    }
  }
  await submitShot(shots[i], ctx)
}
db.close()
log('batch7 done')
