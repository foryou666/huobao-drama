import 'dotenv/config'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits } from '../src/services/credits.ts'
import { CREDIT_ACTIONS } from '../src/constants/credit-actions.ts'
import { processFunshionWebVideoGeneration } from '../src/services/funshion-web-video.ts'

const ID = 6958
const CODE = '18-1D'

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
参考图只给对应角色用：图片2是民警，图片3是赵德发。镜头1的领头人没有参考图，必须当场生成另一张脸，禁止套用赵德发或民警的脸。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。禁止长时间无台词。
每条分镜必须有完整对白，说话人开口对着说。分镜台词时长加总必须达到15秒。禁止闭口反应镜、禁止无台词硬切空镜。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。`

const prompt = `@图片1是周年庆公益活动广场，@图片2是民警，@图片3是赵德发。@音频1是赵德发的声音。禁止出现任何字幕。
【第18集｜18-1D｜我只收了五百】
${RULES}

本镜开始（广场白天）：
领头人被当场拦住。赵德发在另一侧。民警在。不要双人中景。

无参考图人物（锁脸，与18-1A同一人）：领头人，三十多岁男人，短袖，短发，普通路人脸。禁止长成赵德发。禁止长成民警。禁止使用图片3赵德发的五官。

本镜允许：领头人招供；赵德发嘴硬；民警开口带走。全程开口，不许闭口。

分镜：
镜头1｜领头人（不是赵德发）｜50mm｜5.0秒
对着说：“我只收了五百！都是赵德发叫我们来的！台词卡也是他发的！”
镜头2｜赵德发｜50mm｜5.4秒
对着说：“我花钱请人说几句话怎么了？现在谁不做舆论？她经不起质疑，只能说明她心虚！”
镜头3｜民警｜50mm｜4.6秒
对着说：“先把人带离现场，事情问清楚再说。”

本镜结束：领头人还是那张群众脸。赵德发在侧。民警在。`

const payload = [
  { type: 'image', role: 'reference_image', label: '周年庆公益活动广场', url: 'static/assets/969bf71b-d1b2-4ad0-9db8-cd45b70b60b5.png' },
  { type: 'image', role: 'reference_image', label: '民警', url: 'static/uploads/cc526d6c-9229-420e-8063-160ace1880ea.png' },
  { type: 'image', role: 'reference_image', label: '赵德发', url: 'static/assets/cc0693b9-bf24-4d5a-8999-9ad9efe27e53.png' },
  { type: 'audio', role: 'reference_audio', label: '赵德发的声音', url: 'static/assets/db0b094f-d834-4ba7-afab-ee665dff9aa2.mp3' },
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
  summary: `通道8 原任务重提 ${CODE} 领头人换群众脸`,
  metadata: { reuse_id: ID, reason: 'extra_not_zhao_6958' },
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
