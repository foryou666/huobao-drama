import 'dotenv/config'
import fs from 'fs'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits } from '../src/services/credits.ts'
import { CREDIT_ACTIONS } from '../src/constants/credit-actions.ts'
import { processFunshionWebVideoGeneration } from '../src/services/funshion-web-video.ts'

const STOP = '/tmp/qiao1-batch.stop'

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
严格使用已给参考图的人物与场景。没有参考图的人物按文字外貌当场生成真人，全片同一人不要换脸；禁止长成已有参考角色。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。禁止长时间无台词。
每条分镜必须有完整对白，说话人开口对着说。分镜台词时长加总必须达到15秒。禁止闭口反应镜、禁止无台词硬切空镜、禁止省略号半句就切走。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。`

const edits = {
  7019: {
    code: '25-1E',
    prompt: `@图片1是李桂芬，@图片2是桂芬餐饮办公室。@音频1是李桂芬的声音。禁止出现任何字幕。
【第25集｜25-1E｜三个月先开两家试试】
${RULES}

本镜开始（同一公司会议室白天）：
李桂芬站投影前。周副总同一张脸坐对面。普通公司会议室。

无参考图人物（锁脸，全片同一人）：周副总，五十岁男人，深色西装，油头。禁止长成赵德发。

本镜允许：李桂芬说试点办法；周副总当面应一句。全程开口，不许闭口。

分镜：
镜头1｜李桂芬｜50mm｜5.0秒
对着说：“先开两家试试。三个月看口碑、看成本、看老人愿不愿意来。”
镜头2｜李桂芬｜50mm｜5.4秒
对着说：“口碑好、成本稳，我们就接着做。做不好，我把位置让出来。”
镜头3｜周副总｜50mm｜4.6秒
对着说：“先记下。会后我给董事会回个话。”

本镜结束：李桂芬说完办法。周副总点头。会议室白天。`,
  },
  7041: {
    code: '27-1F',
    prompt: `@图片1是张薇，@图片2是李桂芬，@图片3是新居厨房与餐厅。@音频1是李桂芬的声音。禁止出现任何字幕。
【第27集｜27-1F｜年夜饭你买剩下自己留】
${RULES}

本镜开始：新家傍晚厨房。张薇拿出一个空白信封，不要印字、不要证件、不要本子。

本镜允许：张薇说明；李桂芬只留买菜钱；张薇答应去买年货。全程开口，不许闭口。

分镜：
镜头1｜张薇｜50mm｜4.6秒
把信封递过去，对着说：“妈，这是我自己攒的。给家里添冰箱，再买点年货。”
镜头2｜李桂芬｜50mm｜5.4秒
只抽出一张，对着说：“冰箱先不急。年夜饭你去买，剩下的自己留着。”
镜头3｜张薇｜50mm｜5.0秒
接回信封，对着说：“那我去买菜。鸡和鱼我来张罗，您歇着。”

本镜结束：信封还在张薇手里。厨房亮着。李桂芬在。`,
  },
}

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

async function retryInPlace(id, edit) {
  const rec = loadRecord(id)
  if (!rec) throw new Error(`#${id} 不存在`)
  if (rec.status === 'processing' || rec.status === 'pending') {
    log(`SKIP #${id} still ${rec.status}`)
    return false
  }
  const billed = chargeCredits(14, CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, {
    quantity: Number(rec.duration || 15) || 15,
    dramaId: rec.dramaId ?? 32,
    resourceType: 'video_generation',
    resourceId: id,
    summary: `通道8 原任务重提 ${edit.code}`,
    metadata: { reuse_id: id, reason: 'sensitive_retry_7019_7041' },
  })
  if (!billed.ok) throw new Error(`#${id} 扣费失败: ${billed.message}`)

  db.update(schema.videoGenerations)
    .set({
      prompt: edit.prompt,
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
    .where(eq(schema.videoGenerations.id, id))
    .run()

  log(`RESET #${id} ${edit.code} credits=${billed.cost} tx=${billed.transactionId}`)
  await processFunshionWebVideoGeneration(id)
  const after = loadRecord(id)
  log(`SUBMITTED #${id} ${edit.code} status=${after?.status} task=${after?.taskId || ''} err=${(after?.errorMsg || '').slice(0, 80)}`)
  return true
}

try { fs.unlinkSync(STOP) } catch {}

const ids = [7019, 7041]
log(`retry-7019-7041 start ids=${ids.join(',')}`)
log('wait 60s before first reuse submit')
await sleep(60000)

for (let i = 0; i < ids.length; i++) {
  if (fs.existsSync(STOP)) {
    log('stopped')
    break
  }
  if (i > 0) {
    const w = randomWaitMs()
    log(`wait ${Math.round(w / 1000)}s before #${ids[i]}`)
    await sleep(w)
    if (fs.existsSync(STOP)) {
      log('stopped')
      break
    }
  }
  await retryInPlace(ids[i], edits[ids[i]])
}
log('retry-7019-7041 done')
