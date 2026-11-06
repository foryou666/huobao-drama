import 'dotenv/config'
import fs from 'fs'
import Database from 'better-sqlite3'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits } from '../src/services/credits.ts'
import { CREDIT_ACTIONS } from '../src/constants/credit-actions.ts'
import { processFunshionWebVideoGeneration } from '../src/services/funshion-web-video.ts'
import { signUserToken } from '../src/middleware/auth.ts'

const STOP = '/tmp/qiao1-batch.stop'

const A = {
  lig: ['李桂芬（1）', 'static/assets/7f1ef8e6-b7a0-4416-805b-47fa6ca69aa9.png'],
  ligA: ['李桂芬的声音', 'static/assets/e0779217-b2ff-44bc-8d9b-498e2fe46a06.mp3'],
  wei: ['张薇', 'static/assets/7fa5d57d-09f0-4328-a073-48336712bff5.png'],
  su: ['苏婉清', 'static/assets/cd59a7d5-3094-413e-9638-fbe8c6dc6c29.png'],
  suA: ['苏婉晴的声音', 'static/assets/cc2da899-b215-4900-a130-f8cc47d45a76.mp3'],
  shop: ['桂芬卤味实体店', 'static/assets/c285f5e6-a12a-4179-8045-befb75b7ff46.png'],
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

const prompt30g = `${header(['李桂芬', '苏婉清', '张薇', '桂芬卤味实体店'], ['李桂芬', '苏婉晴'])}
【第30集｜30-1G｜认回被委屈了二十年的自己】
${RULES}

本镜开始（新场，桂芬卤味店门口夜晚）：
旧卤锅摆在门口。暖灯。不要扎堆全景，切单人。不要字幕条。

本镜允许：李桂芬终句；张薇应；苏婉清收。全程开口。

分镜：
镜头1｜李桂芬｜50mm｜5.4秒
对着旧卤锅说：“我认回的不只是亲妈，也是被我委屈了二十年的自己。”
镜头2｜张薇｜50mm｜4.6秒
对着说：“妈，灯亮着，店开着。我们在。”
镜头3｜苏婉清｜50mm｜5.0秒
对着说：“回家吃饭。以后这块，写我们家。”

本镜结束：店门开着。旧卤锅在。三人在门口。全剧终，不要字幕。`

const refs30g = toRefs([A.lig, A.su, A.wei, A.shop, A.ligA, A.suA])

const prompt30c = `@图片1是李桂芬，@图片2是发布会会议厅。@音频1是李桂芬的声音。禁止出现任何字幕。
【第30集｜30-1C｜钱是她自己添进去的】
${RULES}

本镜开始：同一会议厅。账目先生便装站着说。李桂芬在座位。不要制服。

无参考图人物（锁脸）：账目先生，四十岁，眼镜，白衬衫。禁止长成资本代表或周副总。

本镜允许：账目先生说明钱的去向；李桂芬补一句；账目先生下结论。全程开口。

分镜：
镜头1｜账目先生｜50mm｜5.2秒
对着说：“这笔钱去向清楚。是她自己掏的，给老人加了营养餐，不是拿走。”
镜头2｜李桂芬｜50mm｜4.6秒
对着说：“旧账本和助餐流水，今天一起摊开。一笔都没藏。”
镜头3｜账目先生｜50mm｜5.2秒
对着说：“对过了。老人该有的一份没少，反而是她自己添进去的。”

本镜结束：账目先生在。李桂芬在座位。铁盒在桌上。`

function log(line) {
  console.log(`[${new Date().toISOString()}] ${line}`)
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}
function randomWaitMs() {
  return 60000 + Math.floor(Math.random() * 60001)
}
function loadRecord(id) {
  const [row] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  return row
}

try { fs.unlinkSync(STOP) } catch {}

const raw = new Database('/opt/hongguoduanju/data/huobao_drama.db')
const user = raw.prepare('SELECT id, username, display_name, role, is_active, credits_balance FROM users WHERE username=?').get('qiao1')
if (!user?.is_active) throw new Error('qiao1 不可用')
log(`qiao1 credits=${user.credits_balance}`)
if (Number(user.credits_balance) < 1800) log(`WARN credits ${user.credits_balance} may be tight for 2 submits`)

async function submit30g() {
  const existed = raw.prepare(`
    SELECT id, status FROM video_generations
    WHERE user_id=14 AND drama_id=32 AND prompt LIKE '%｜30-1G｜%'
      AND (deleted_at IS NULL OR deleted_at='')
  `).all()
  if (existed.some((r) => r.status === 'processing' || r.status === 'pending' || r.status === 'completed')) {
    log(`SKIP 30-1G already ${existed.map((r) => `#${r.id}:${r.status}`).join(',')}`)
    return
  }
  const ep = raw.prepare(`SELECT id FROM episodes WHERE drama_id=32 AND episode_number=30 AND (deleted_at IS NULL OR deleted_at='')`).get()
  if (!ep) throw new Error('缺少第30集')
  const team = raw.prepare('SELECT team_id FROM team_members WHERE user_id=? ORDER BY team_id').get(user.id)
  const drama = raw.prepare('SELECT team_id FROM dramas WHERE id=32').get()
  const token = await signUserToken({ id: user.id, username: user.username, displayName: user.display_name || user.username, role: user.role })
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  const teamId = team?.team_id || drama?.team_id
  if (teamId) headers['X-Team-Id'] = String(teamId)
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
      episode_number: 30,
      prompt: prompt30g,
      content_refs: refs30g,
    }),
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  if (!res.ok) {
    log(`FAIL 30-1G HTTP ${res.status} ${text.slice(0, 400)}`)
    throw new Error('30-1G failed')
  }
  log(`OK 30-1G video #${json?.data?.id} episode=30 status=${json?.data?.status}`)
}

async function retry7065() {
  const rec = loadRecord(7065)
  if (!rec) throw new Error('#7065 不存在')
  if (rec.status === 'processing' || rec.status === 'pending') {
    log(`SKIP #7065 still ${rec.status}`)
    return
  }
  if (rec.status === 'completed') {
    log('SKIP #7065 already completed')
    return
  }
  const billed = chargeCredits(14, CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, {
    quantity: Number(rec.duration || 15) || 15,
    dramaId: rec.dramaId ?? 32,
    resourceType: 'video_generation',
    resourceId: 7065,
    summary: '通道8 原任务重提 30-1C',
    metadata: { reuse_id: 7065, reason: 'sensitive_retry_30-1C' },
  })
  if (!billed.ok) throw new Error(`#7065 扣费失败: ${billed.message}`)
  db.update(schema.videoGenerations)
    .set({
      prompt: prompt30c,
      status: 'pending',
      errorMsg: null,
      taskId: null,
      videoUrl: null,
      minioUrl: null,
      localPath: null,
      completedAt: null,
      creditTransactionId: billed.transactionId ?? rec.creditTransactionId,
      updatedAt: now(),
    })
    .where(eq(schema.videoGenerations.id, 7065))
    .run()
  log(`RESET #7065 30-1C credits=${billed.cost} tx=${billed.transactionId}`)
  await processFunshionWebVideoGeneration(7065)
  const after = loadRecord(7065)
  log(`SUBMITTED #7065 30-1C status=${after?.status} task=${after?.taskId || ''} err=${(after?.errorMsg || '').slice(0, 80)}`)
}

log('batch7-finale start 30-1G then retry #7065')
await submit30g()
if (!fs.existsSync(STOP)) {
  const w = randomWaitMs()
  log(`wait ${Math.round(w / 1000)}s before #7065`)
  await sleep(w)
  if (!fs.existsSync(STOP)) await retry7065()
}
raw.close()
log('batch7-finale done')
