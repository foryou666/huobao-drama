import 'dotenv/config'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits } from '../src/services/credits.ts'
import { CREDIT_ACTIONS } from '../src/constants/credit-actions.ts'
import { processFunshionWebVideoGeneration } from '../src/services/funshion-web-video.ts'

const ID = 7045
const CODE = '28-1C'

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
严格使用已给参考图的人物与场景。没有参考图的人物按文字外貌当场生成真人，全片同一人不要换脸；禁止长成已有参考角色。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。禁止长时间无台词。
每条分镜必须有完整对白，说话人开口对着说。分镜台词时长加总必须达到15秒。禁止闭口反应镜、禁止无台词硬切空镜、禁止省略号半句就切走。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。`

const prompt = `@图片1是李桂芬，@图片2是助餐后厨。@音频1是李桂芬的声音。禁止出现任何字幕。
【第28集｜28-1C｜名单上有自己的父亲】
${RULES}

本镜开始（除夕后厨）：
男员工摘帽要走。墙上贴独居老人送餐名单。李桂芬在侧。不要双人中景。

无参考图人物（锁脸）：男员工，三十岁，白帽围裙。禁止长成张建国或周副总。

本镜允许：男员工三句；李桂芬一句。全程开口说话，不许闭口、不许空镜。

分镜：
镜头1｜男员工｜50mm｜4.0秒
摘帽子，对着说：“家里等我回去吃年夜饭，我得先走。”
镜头2｜男员工｜50mm｜5.2秒
看见名单停住，对着说：“等等，这名单上写的是我爸的名字？他自己过年？”
镜头3｜男员工｜50mm｜3.0秒
戴回帽子，对着说：“我不走了。这份我亲自送。”
镜头4｜李桂芬｜50mm｜2.8秒
对着说：“去送。家里的饭，回头再热。”

本镜结束：帽子戴回。名单在墙上。李桂芬在。男员工还在后厨。`

const payload = [
  { type: 'image', role: 'reference_image', label: '李桂芬（1）', url: 'static/assets/7f1ef8e6-b7a0-4416-805b-47fa6ca69aa9.png' },
  { type: 'image', role: 'reference_image', label: '助餐后厨', url: 'static/assets/50c5802e-4d7e-4457-ba09-cca764bc0991.png' },
  { type: 'audio', role: 'reference_audio', label: '李桂芬的声音', url: 'static/assets/e0779217-b2ff-44bc-8d9b-498e2fe46a06.mp3' },
]

function log(line) {
  console.log(`[${new Date().toISOString()}] ${line}`)
}

function loadRecord(id) {
  const [row] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  return row
}

const rec = loadRecord(ID)
if (!rec) throw new Error(`#${ID} 不存在`)
if (rec.status === 'processing' || rec.status === 'pending') {
  log(`SKIP #${ID} still ${rec.status}`)
  process.exit(0)
}

const billed = chargeCredits(14, CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, {
  quantity: Number(rec.duration || 15) || 15,
  dramaId: rec.dramaId ?? 32,
  resourceType: 'video_generation',
  resourceId: ID,
  summary: `通道8 原任务重提 ${CODE} 补台词`,
  metadata: { reuse_id: ID, reason: 'fill_dialogue_7045' },
})
if (!billed.ok) throw new Error(`#${ID} 扣费失败: ${billed.message}`)

db.update(schema.videoGenerations)
  .set({
    prompt,
    referencePayload: JSON.stringify(payload),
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
  .where(eq(schema.videoGenerations.id, ID))
  .run()

log(`RESET #${ID} ${CODE} credits=${billed.cost} tx=${billed.transactionId}`)
await processFunshionWebVideoGeneration(ID)
const after = loadRecord(ID)
log(`SUBMITTED #${ID} ${CODE} status=${after?.status} task=${after?.taskId || ''} err=${(after?.errorMsg || '').slice(0, 80)}`)
