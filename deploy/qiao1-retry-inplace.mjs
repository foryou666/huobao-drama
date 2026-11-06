import 'dotenv/config'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits } from '../src/services/credits.ts'
import { CREDIT_ACTIONS } from '../src/constants/credit-actions.ts'
import { processFunshionWebVideoGeneration } from '../src/services/funshion-web-video.ts'

const STOP = '/tmp/qiao1-batch.stop'
const BID = 'static/uploads/67d5a413-b158-46ac-be81-4f70c4e7d968.png'
const OFFICE = 'static/assets/f5bce366-a3f9-46a1-8307-723acebab465.png'
const COURT = 'static/assets/01e0dabd-040c-4d60-82bf-440f91897714.png'
const POLICE = 'static/assets/04ebb56b-4d32-4dd9-b37a-e8fe9ab2dc8c.png'

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
严格使用已给参考图的人物与场景。没有参考图的人物按文字外貌当场生成真人，全片同一人不要换脸；禁止长成已有参考角色。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。`

const edits = {
  6951: {
    code: '17-1G',
    prompt: `@图片1是赵德发，@图片2是李桂芬，@图片3是招标办公室。@音频1是赵德发的声音，@音频2是李桂芬的声音。禁止出现任何字幕。
【第17集｜17-1G｜等等我有意见】
${RULES}

本镜开始：招标会大厅。赵德发突然站起来。李桂芬神色平静。不要双人中景。不要制服、不要警徽、不要法槌。

本镜允许：赵德发质疑中标；李桂芬要凭据。

分镜：
镜头1｜赵德发｜50mm｜4.4秒
突然站起大声：“等等！我有意见！这么小的店凭什么中标？是不是走了关系？我要求公开复核！”
镜头2｜赵德发｜65mm｜3.6秒
“她越说自己励志，我越觉得有人替她铺路！谁信全是靠本事？”
镜头3｜李桂芬｜50mm｜3.2秒
平静：“赵总，话不能乱讲。你有凭据吗？”
镜头4｜赵德发｜65mm｜2.4秒
梗脖子：“有没有凭据，公开查了就知道！”

本镜结束：赵德发站着喊完。李桂芬仍坐着平静。`,
  },
  6962: {
    code: '19-1C',
    prompt: `@图片1是李桂芬，@图片2是王科长，@图片3是桂芬卤味实体店。@音频1是李桂芬的声音，@音频2是王科长的声音。禁止出现任何字幕。
【第19集｜19-1C｜开门给大家看】
${RULES}

本镜开始：桂芬卤味店白天，店门大开。王科长作为熟客进店看台账留样。不要后厨泼脏水，不要执法冲进，不要话筒怼脸。

无参考图：女顾客短发布衣，不要记者证、不要胸前话筒。禁止长成苏婉清。

本镜允许：女顾客问；李桂芬答；王科长说台账齐。

分镜：
镜头1｜女顾客｜65mm｜2.4秒
“李姐，你真不怕人家看得细？”
镜头2｜李桂芬｜50mm｜3.4秒
“不怕。今天门开着，台账留样谁来都能看。”
镜头3｜王科长｜50mm｜2.6秒
“我看过了，台账留样都齐，今天过关。”

本镜结束：店门开着。王科长在。李桂芬在。`,
  },
  6995: {
    code: '22-1D',
    replace: [[POLICE, OFFICE]],
    prompt: `@图片1是张建国，@图片2是李桂芬，@图片3是桂芬餐饮办公室。@音频1是张建国的声音。禁止出现任何字幕。
【第22集｜22-1D｜材料不交齐对你没好处】
${RULES}

本镜开始：桂芬餐饮办公室接待区，白天。不要派出所、不要审讯室、不要制服、不要警徽。

无参考图人物（锁脸）：女工作人员，四十岁，深色西装，盘发，普通工牌。禁止长成苏婉清或李桂芬。禁止检察制服。

本镜允许：工作人员提醒交材料；张建国交手机。李桂芬闭口旁观。

分镜：
镜头1｜女工作人员｜50mm｜3.0秒
“材料不交齐，对你没好处。该交的现在交。”
镜头2｜张建国｜50mm｜3.2秒
脸色发白，交出手机。
镜头3｜李桂芬｜65mm｜2.8秒（闭口）
把旧本子放到桌上。无新台词。

本镜结束：手机在工作人员手里。张建国腿软。办公室白天。`,
  },
  6996: {
    code: '22-1E',
    replace: [[COURT, BID]],
    prompt: `@图片1是招标办公室，@图片2是张美玲。@音频1是张美玲的声音。禁止出现任何字幕。
【第22集｜22-1E｜及时拦住才没出大事】
${RULES}

本镜开始：机关会议厅/招标办公室，评议会现场。不要法庭、不要法袍、不要法槌、不要被告席、不要大屏幕犯罪画面。

无参考图：男主持人，四十岁，深色西装，不要制服。

本镜允许：主持人陈述；张美玲辩。

分镜：
镜头1｜主持人｜50mm｜3.6秒
“要不是当场拦住，很多来吃饭的人都会受影响。”
镜头2｜张美玲｜50mm｜2.6秒
“我最后停手了！”
镜头3｜主持人｜65mm｜3.2秒
“停手是因为被人看见，不是你想清楚了。”

本镜结束：张美玲坐在旁听座位。会议厅在。`,
  },
  6997: {
    code: '22-1F',
    replace: [[COURT, BID]],
    prompt: `@图片1是招标办公室，@图片2是赵德发。@音频1是赵德发的声音。禁止出现任何字幕。
【第22集｜22-1F｜请起立宣布结果】
${RULES}

本镜开始：同一会议厅。不要法庭、不要法袍、不要法槌、不要宣判口令。

无参考图：男主持人，六十岁，深色中山装或西装，锁脸。手里是普通木槌或话筒，不要法槌造型。

本镜允许：主持人请起立宣布结果。赵德发只听闭口。

分镜：
镜头1｜主持人｜50mm｜3.6秒
举起话筒：“请大家起立，现在宣布结果。”
镜头2｜赵德发｜65mm｜3.0秒（闭口）
站起，牙咬紧。
镜头3｜硬切话筒｜2.0秒
无字幕。

本镜结束：全场起立。话筒在主持人手里。`,
  },
  6999: {
    code: '23-1B',
    replace: [[COURT, BID]],
    prompt: `@图片1是赵德发，@图片2是李桂芬，@图片3是招标办公室。@音频1是赵德发的声音，@音频2是李桂芬的声音。禁止出现任何字幕。
【第23集｜23-1B｜一个卖卤味的凭什么赢我】
${RULES}

本镜开始：结果公布后的会议厅。赵德发还不服。李桂芬在座位上。不要法庭、不要法袍、不要旁听席标牌。

分镜：
镜头1｜赵德发｜50mm｜3.2秒
“我不服！一个卖卤味的凭什么赢我！”
镜头2｜赵德发｜50mm｜5.0秒
“她不就是会在镜头前装可怜吗？网上就吃苦命女人这一套！我输的不是本事，是她更会卖惨！”
镜头3｜李桂芬｜50mm｜3.4秒
“我赢你，不是因为我卖得好，是因为我不害人。”

本镜结束：李桂芬说完。赵德发还站着。`,
  },
}

function swapPayload(raw, pairs) {
  if (!raw || !pairs?.length) return raw
  let s = String(raw)
  for (const [from, to] of pairs) s = s.split(from).join(to)
  return s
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
    metadata: { reuse_id: id, reason: 'sensitive_retry' },
  })
  if (!billed.ok) throw new Error(`#${id} 扣费失败: ${billed.message}`)

  db.update(schema.videoGenerations)
    .set({
      prompt: edit.prompt,
      referencePayload: swapPayload(rec.referencePayload, edit.replace),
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

try { await import('fs').then((fs) => fs.unlinkSync(STOP)) } catch {}

const extra = []
const maybe = loadRecord(7000)
if (maybe?.status === 'failed') {
  extra.push(7000)
  edits[7000] = {
    code: '23-1C',
    replace: [[COURT, BID]],
    prompt: `@图片1是李桂芬，@图片2是招标办公室。@音频1是李桂芬的声音。禁止出现任何字幕。
【第23集｜23-1C｜以后每一口饭我都守好】
${RULES}

本镜开始：会议厅座位区。老人握住桂芬的手——只切李桂芬单人，老人手入画即可。不要法庭标牌。

无参考图：老人七十岁短发，不要长成王老太。

分镜：
镜头1｜老人｜65mm｜3.0秒
“这回我们能放心吃饭了。”
镜头2｜李桂芬｜50mm｜3.6秒
“以后每一口饭，我都给你们守好。”
镜头3｜李桂芬｜85mm｜2.4秒（闭口）

本镜结束：李桂芬在座位上。老人手还在。`,
  }
}

const ids = Object.keys(edits).map(Number).sort((a, b) => a - b)
log(`retry-inplace start ids=${ids.join(',')} extra=${extra.join(',') || 'none'}`)
log('wait 90s before first reuse submit')
await sleep(90000)

for (let i = 0; i < ids.length; i++) {
  if (await import('fs').then((fs) => fs.existsSync(STOP))) {
    log('stopped')
    break
  }
  if (i > 0) {
    const w = randomWaitMs()
    log(`wait ${Math.round(w / 1000)}s before #${ids[i]}`)
    await sleep(w)
  }
  await retryInPlace(ids[i], edits[ids[i]])
}
log('retry-inplace done')
