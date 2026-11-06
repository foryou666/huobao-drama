import 'dotenv/config'
import fs from 'fs'
import { eq } from 'drizzle-orm'
import { db, schema } from '../src/db/index.ts'
import { now } from '../src/utils/response.ts'
import { chargeCredits } from '../src/services/credits.ts'
import { CREDIT_ACTIONS } from '../src/constants/credit-actions.ts'
import { processFunshionWebVideoGeneration } from '../src/services/funshion-web-video.ts'
import Database from 'better-sqlite3'
import { signUserToken } from '../src/middleware/auth.ts'

const STOP = '/tmp/qiao1-batch.stop'
const LOG = '/tmp/qiao1-batch.log'

function randomWaitMs() {
  return 60000 + Math.floor(Math.random() * 60001)
}

const A = {
  lig: ['李桂芬（1）', 'static/assets/7f1ef8e6-b7a0-4416-805b-47fa6ca69aa9.png'],
  ligA: ['李桂芬的声音', 'static/assets/e0779217-b2ff-44bc-8d9b-498e2fe46a06.mp3'],
  zhangyi: ['张姨', 'static/assets/403d9a8d-1405-4a39-ab6a-be4f12d65ba7.png'],
  zhangyiA: ['张姨的声音', 'static/assets/4afa9d31-300a-4193-99c7-c71feee315dc.mp3'],
  wei: ['张薇', 'static/assets/7fa5d57d-09f0-4328-a073-48336712bff5.png'],
  su: ['苏婉清', 'static/assets/cd59a7d5-3094-413e-9638-fbe8c6dc6c29.png'],
  suA: ['苏婉晴的声音', 'static/assets/cc2da899-b215-4900-a130-f8cc47d45a76.mp3'],
  officeG: ['桂芬餐饮办公室', 'static/assets/f5bce366-a3f9-46a1-8307-723acebab465.png'],
  shop: ['桂芬卤味实体店', 'static/assets/c285f5e6-a12a-4179-8045-befb75b7ff46.png'],
  kitchen: ['助餐后厨', 'static/assets/50c5802e-4d7e-4457-ba09-cca764bc0991.png'],
  hall: ['社区助餐点大厅', 'static/assets/8ffddb2a-cc95-4b93-88b8-0bac41210d48.png'],
  home: ['春节新居客厅', 'static/assets/2b062cfa-cfe5-48f7-af8a-2129a22ed5eb.png'],
  homeK: ['新居厨房与餐厅', 'static/assets/d7405cb0-7dae-4ce6-ba4a-e41599ae6c92.png'],
  lock: ['半块铜制长命锁', 'static/assets/5688f016-4063-48b4-82c5-3c6f6554677e.png'],
  liuA: ['刘大叔的声音', 'static/assets/4a35437a-5c55-4a47-8500-098b5579f3fd.mp3'],
}

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
严格使用已给参考图的人物与场景。没有参考图的人物按文字外貌当场生成真人，全片同一人不要换脸；禁止长成已有参考角色。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。禁止长时间无台词。
每条分镜必须有完整对白，说话人开口对着说。三条分镜台词时长加总必须达到13–15秒。禁止闭口反应镜、禁止无台词硬切空镜、禁止省略号半句就切走。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。`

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
    prompt: `${header(images, audios)}\n【第${ep}集｜${code}｜${title}】\n${RULES}\n\n${body}`,
  }
}

const ZHOU = `无参考图人物（锁脸，全片同一人）：周副总，五十岁男人，西装，油头。禁止长成赵德发。`

const shots = [
  pack({
    ep: 25, code: '25-1E', title: '三个月先开两家试试',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始（同一公司会议室白天）：
李桂芬站投影前。周副总同一张脸坐对面。普通公司会议室。

${ZHOU}

本镜允许：李桂芬说试点办法；周副总当面应一句。全程开口，不许闭口。

分镜：
镜头1｜李桂芬｜50mm｜5.0秒
对着说：“先开两家试试。三个月看口碑、看成本、看老人愿不愿意来。”
镜头2｜李桂芬｜50mm｜5.4秒
对着说：“口碑好、成本稳，我们就接着做。做不好，我把位置让出来。”
镜头3｜周副总｜50mm｜4.6秒
对着说：“先记下。会后我给董事会回个话。”

本镜结束：李桂芬说完办法。周副总点头。会议室白天。`,
  }),
  pack({
    ep: 25, code: '25-1F', title: '我同意试点',
    imgPairs: [A.su, A.lig, A.officeG],
    audPairs: [A.suA],
    body: `本镜开始：同一会议室。董事改票只作音效，不要多人中景。

${ZHOU}

本镜允许：周副总举手同意；苏婉清定性。

分镜（台词原句）：
镜头1｜周副总｜50mm｜3.2秒
沉默数秒，终于举手：“我同意试点。”
镜头2｜苏婉清｜50mm｜3.6秒
“今天通过的不是我女儿，是合作方李桂分。”
镜头3｜李桂芬｜85mm｜2.2秒（闭口点头）

本镜结束：周副总手还举着。苏婉清说完。`,
  }),
  pack({
    ep: 25, code: '25-1G', title: '后厨灯突然灭了',
    imgPairs: [A.lig, A.wei, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始（新场，养老助餐试点后厨，开业倒计时刚归零）：
灯突然全灭。保温柜还在。李桂芬、张薇在。不要火、不要爆炸。

本镜允许：环境灯灭；李桂芬可短促下令。张薇闭口反应。

分镜：
镜头1｜硬切灯灭｜2.0秒
后厨变暗，保温柜嘀嘀响。无字幕。
镜头2｜李桂芬｜50mm｜4.0秒
“先稳住。餐还在柜里。”
镜头3｜张薇｜65mm｜3.0秒（闭口拿手电）
手电打开照保温柜。

本镜结束：后厨暗。保温柜亮着指示灯。李桂芬在。`,
  }),
  pack({
    ep: 25, code: '25-1H', title: '第一天就翻车你输了',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：周副总出现在试点门口或会议室门口，同一张脸。不要幸灾乐祸做成漫画。

${ZHOU}

本镜允许：周副总冷笑开口。李桂芬只听闭口。

分镜（台词原句）：
镜头1｜周副总｜50mm｜3.0秒
冷笑：“第一天就翻车，这场试点，你输了。”
镜头2｜周副总｜50mm｜5.0秒
“能力不行就别怪意外。普通人失败叫没本事，你有个董事长母亲，难道失败还能叫励志？”
镜头3｜李桂芬｜65mm｜2.4秒（闭口）
不接话，转身回后厨方向。

本镜结束：周副总说完。李桂芬已转身。`,
  }),
  pack({
    ep: 26, code: '26-1A', title: '先让老人吃饭',
    imgPairs: [A.lig, A.wei, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始（接灯灭后厨）：
灯仍暗。保温柜报警。

无参考图：员工短发女工，白帽围裙，锁脸。电工可不出镜，只留画外：“两小时才能来电。”

本镜允许：员工急；李桂芬下令；张薇执行。

分镜（台词原句）：
镜头1｜员工｜50mm｜3.0秒
“三百份餐半小时就凉，电梯也停了！”
镜头2｜李桂芬｜50mm｜4.0秒
“先让老人吃饭。张薇联系发电车，按楼层装保温箱。”
镜头3｜张薇｜65mm｜2.6秒
“好，我现在打。”不要发明新词。

本镜结束：张薇掏手机。李桂芬在柜前。后厨仍暗。`,
  }),
  pack({
    ep: 26, code: '26-1B', title: '饭没送到说什么都是空话',
    imgPairs: [A.wei, A.lig, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始：张薇想发声明。李桂芬拦住。不要直播弹幕字幕。

分镜：
镜头1｜张薇｜50mm｜3.0秒
“妈，他们在网上说咱们翻车，要不要先回一句？”
镜头2｜李桂芬｜50mm｜3.6秒
“饭没送到，说什么都是空话。”
镜头3｜张薇｜85mm｜2.4秒（闭口收手机）

本镜结束：手机放下。保温箱开始往外搬。`,
  }),
  pack({
    ep: 26, code: '26-1C', title: '爬楼把热饭送上去',
    imgPairs: [A.wei, A.hall],
    audPairs: [],
    body: `本镜开始：楼梯间，员工爬楼送保温箱。不要全景大楼。只切张薇或单人员工。

无参考图：坐门口的老人，七十岁，不要长成王老太。

本镜允许：老人劝歇；张薇喘着答。

分镜（台词原句）：
镜头1｜门口老人｜65mm｜2.6秒
“孩子，歇口气吧。”
镜头2｜张薇｜50mm｜3.6秒
喘着笑：“饭凉了您要投诉我，我不敢歇。”
镜头3｜硬切空保温箱｜2.4秒
箱盖打开已空。无字幕。

本镜结束：张薇还在楼梯。空箱在脚边。`,
  }),
  pack({
    ep: 26, code: '26-1D', title: '窗口挥手证明吃上了',
    imgPairs: [A.lig, A.hall],
    audPairs: [A.ligA],
    body: `本镜开始：窗口。老人挥手。李桂芬在窗内。不要多人中景，切单人老人再切李桂芬。

无参考图：老人代表同一七十岁男人短发。

本镜允许：老人作证已吃上。李桂芬可短促应。

分镜：
镜头1｜老人｜50mm｜3.2秒
对着窗外挥手：“热的！吃上了！”
镜头2｜李桂芬｜65mm｜3.0秒（闭口松口气）
镜头3｜硬切窗口热气｜2.0秒

本镜结束：窗口亮。李桂芬在内侧。`,
  }),
  pack({
    ep: 26, code: '26-1E', title: '一勺勺喂手抖老人',
    imgPairs: [A.lig, A.hall],
    audPairs: [A.ligA],
    body: `本镜开始：助餐大厅座位。李桂芬喂手抖老人。只切李桂芬单人，老人手入画。禁止羞辱镜头。

分镜：
镜头1｜李桂芬｜50mm｜5.0秒
一勺勺喂，轻声：“慢点，不烫了。”不要长台词。
镜头2｜硬切勺子｜2.4秒
手抖接住。无字幕。
镜头3｜李桂芬｜85mm｜2.6秒（闭口）

本镜结束：李桂芬还在喂。碗还热。`,
  }),
  pack({
    ep: 26, code: '26-1F', title: '周副总第一次道歉',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：下午会议室。周副总同一张脸。看过应急账目后道歉。普通会议室。

${ZHOU}

本镜允许：周副总道歉并提备用电源。李桂芬可短应。

分镜：
镜头1｜周副总｜50mm｜4.4秒
“账我看了。你宁可自己赔钱，也没少一份肉。今天是我错了。”
镜头2｜周副总｜65mm｜3.2秒
“备用电源方案我来提，下午就报。”
镜头3｜李桂芬｜50mm｜2.6秒
“先让老人吃上。别的回头再说。”

本镜结束：周副总站着。李桂芬点头。`,
  }),
  pack({
    ep: 26, code: '26-1G', title: '线路老化先整改',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：同一会议室稍后。

${ZHOU}
无参考图：电工，中年男人，工作服，便装马甲。

本镜允许：电工说明；周副总一句；李桂芬整改。

分镜（台词原句）：
镜头1｜电工｜50mm｜2.8秒
“线路老化，不是人为。”
镜头2｜周副总｜65mm｜2.4秒
“事故可以解释。”
镜头3｜李桂芬｜50mm｜4.0秒
“先整改。线路、备用电源、应急流程全重做，钱从利润出。”

本镜结束：李桂芬说完。电工在侧。`,
  }),
  pack({
    ep: 26, code: '26-1H', title: '妈买了房跟妈回家',
    imgPairs: [A.su, A.lig, A.officeG],
    audPairs: [A.suA],
    body: `本镜开始（卡点）：
周副总已走。苏婉清拿出钥匙。不要证件编号特写。

分镜（台词原句）：
镜头1｜苏婉清｜50mm｜3.6秒
拿出钥匙：“桂分，妈买了房。跟妈回家吧。”
镜头2｜李桂芬｜65mm｜3.0秒（闭口看钥匙）
镜头3｜苏婉清｜85mm｜2.4秒
眼神期待。

本镜结束：钥匙在苏婉清手里。李桂芬还没接。`,
  }),
  pack({
    ep: 27, code: '27-1A', title: '四十六年补给你一间屋',
    imgPairs: [A.su, A.lig, A.home],
    audPairs: [A.suA, A.ligA],
    body: `本镜开始（新场，新房客厅白天）：
房本不要可读编号，可有本子。张薇可在后景虚化。

分镜（台词原句）：
镜头1｜苏婉清｜50mm｜3.6秒
“四十六年，妈没给过你一间屋。现在补给你。”
镜头2｜李桂芬｜50mm｜4.4秒
推回：“我认您因为您是我妈，不因为您有房。可以一起住，不能只写我。”
镜头3｜苏婉清｜85mm｜2.2秒
一愣。

本镜结束：房本被推回。钥匙还在桌上。`,
  }),
  pack({
    ep: 27, code: '27-1B', title: '亲情不是谁欠谁',
    imgPairs: [A.su, A.lig, A.home],
    audPairs: [A.suA, A.ligA],
    body: `本镜开始：同一客厅。苏婉清受伤。

分镜（台词原句）：
镜头1｜苏婉清｜50mm｜2.6秒
“还跟妈分这么清？”
镜头2｜李桂芬｜50mm｜3.6秒
“不是分，是让我们都安心。亲情不是谁欠谁。”
镜头3｜苏婉清｜65mm｜2.8秒
眼眶红，嘴闭着。

本镜结束：两人分开站。客厅亮。`,
  }),
  pack({
    ep: 27, code: '27-1C', title: '要的是有人等我回家',
    imgPairs: [A.lig, A.su, A.home],
    audPairs: [A.ligA],
    body: `本镜开始：李桂芬拿出旧布包。张薇在厨房方向默默做饭，不要出双人中景。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜4.0秒
拿出旧布包：“妈，我要的是有人等我回家，不是房本。”
镜头2｜苏婉清｜65mm｜3.0秒（闭口）
手抖。
镜头3｜硬切旧布包｜2.0秒
无字幕。

本镜结束：布包在李桂芬手里。苏婉清眼红。`,
  }),
  pack({
    ep: 27, code: '27-1D', title: '钥匙一分为三',
    imgPairs: [A.su, A.wei, A.home],
    audPairs: [A.suA],
    body: `本镜开始：苏婉清在协议上签字。不要证件编号特写。把钥匙分成三把。

分镜：
镜头1｜苏婉清｜50mm｜3.4秒
签字后：“不是谁送谁，是我们一起安家。”
镜头2｜硬切三把钥匙｜2.4秒
无字幕。
镜头3｜张薇｜85mm｜2.6秒（闭口）
第一次笑。

本镜结束：三把钥匙分开。协议合上。`,
  }),
  pack({
    ep: 27, code: '27-1E', title: '不谈清才最伤感情',
    imgPairs: [A.lig, A.su, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始（普通办公室白天）：
两人把共同居住写清。

无参考图：顾问，四十岁女人，西装。禁止长成苏婉清或李桂芬。

本镜允许：顾问说；李桂芬答。

分镜（台词原句）：
镜头1｜顾问｜50mm｜3.0秒
“很多家庭怕谈钱伤感情。”
镜头2｜李桂芬｜50mm｜3.2秒
“不谈清，才最伤感情。”
镜头3｜苏婉清｜85mm｜2.2秒（闭口点头）

本镜结束：文件在桌上。顾问在。`,
  }),
  pack({
    ep: 27, code: '27-1F', title: '年夜饭你买剩下自己留',
    imgPairs: [A.wei, A.lig, A.homeK],
    audPairs: [A.ligA],
    body: `本镜开始：新家傍晚厨房。张薇拿出一个空白信封，不要印字、不要证件、不要本子。

本镜允许：张薇说明；李桂芬只留买菜钱；张薇答应去买年货。全程开口，不许闭口。

分镜：
镜头1｜张薇｜50mm｜4.6秒
把信封递过去，对着说：“妈，这是我自己攒的。给家里添冰箱，再买点年货。”
镜头2｜李桂芬｜50mm｜5.4秒
只抽出一张，对着说：“冰箱先不急。年夜饭你去买，剩下的自己留着。”
镜头3｜张薇｜50mm｜5.0秒
接回信封，对着说：“那我去买菜。鸡和鱼我来张罗，您歇着。”

本镜结束：信封还在张薇手里。厨房亮着。李桂芬在。`,
  }),
  pack({
    ep: 27, code: '27-1G', title: '横批换成我们家',
    imgPairs: [A.lig, A.home],
    audPairs: [A.ligA],
    body: `本镜开始：门口贴春联。横批从「李宅」换成「我们家」。门铃响。不要手机系统界面字幕。

分镜：
镜头1｜李桂芬｜50mm｜3.6秒
换横批：“以后这块写我们家。”
镜头2｜硬切门铃｜2.0秒
音效。无字幕。
镜头3｜李桂芬｜65mm｜3.0秒
开门看名单，闭口神色一沉：“独居老人，一百份。”可短。

本镜结束：春联已换。名单在手里。`,
  }),
  pack({
    ep: 28, code: '28-1A', title: '多一百份独居老人年夜饭',
    imgPairs: [A.lig, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始（除夕后厨）：
李桂芬对员工说话。不要鞭炮字幕。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜4.6秒
“多一百份独居老人年夜饭。愿留下算加班，不愿意照常回家。”
镜头2｜硬切员工戴帽｜2.4秒
重新戴帽子。无字幕。
镜头3｜李桂芬｜85mm｜2.2秒（闭口）

本镜结束：帽子戴上。后厨热气。`,
  }),
  pack({
    ep: 28, code: '28-1B', title: '钱不要老人过年也出力',
    imgPairs: [A.lig, A.kitchen],
    audPairs: [A.ligA, A.liuA],
    body: `本镜开始：农户抬进鸡蛋蔬菜。

无参考图人物（锁脸）：刘大叔，六十岁，皱纹，旧棉袄，手粗糙。禁止长成张建国。

本镜允许：刘大叔开口。

分镜（台词原句）：
镜头1｜刘大叔｜50mm｜3.4秒
“钱不要。老人过年，咱也出份力。”
镜头2｜李桂芬｜65mm｜2.6秒（闭口点头）
镜头3｜硬切鸡蛋筐｜2.0秒

本镜结束：菜筐进门。刘大叔在。`,
  }),
  pack({
    ep: 28, code: '28-1C', title: '名单上有自己的父亲',
    imgPairs: [A.lig, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始（除夕后厨）：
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

本镜结束：帽子戴回。名单在墙上。李桂芬在。男员工还在后厨。`,
  }),
  pack({
    ep: 28, code: '28-1D', title: '今天没董事长只有桂分她妈',
    imgPairs: [A.su, A.lig, A.wei],
    audPairs: [A.suA],
    body: `本镜开始（老旧小区楼道傍晚）：
三人爬楼送餐。只切单人。不要全景小区。

无参考图：开门老人，七十岁女，不要长成王老太。

本镜允许：老人问；苏婉清答。

分镜（台词原句）：
镜头1｜老人｜65mm｜2.6秒
“苏董事长也送饭？”
镜头2｜苏婉清｜50mm｜3.4秒
“今天没董事长，只有桂分她妈。”
镜头3｜李桂芬｜85mm｜2.4秒（闭口笑）

本镜结束：楼道灯亮。餐盒在手里。`,
  }),
  pack({
    ep: 28, code: '28-1E', title: '老护工认出长命锁',
    imgPairs: [A.lig, A.su, A.lock, A.home],
    audPairs: [A.suA, A.ligA],
    body: `本镜开始（老护工家夜，简朴房间）：
老护工看见长命锁，碗可掉，不要碎成血。

无参考图人物（锁脸）：老护工，七十多岁女人，白发，旧毛衣。禁止长成王老太或苏婉清。

本镜允许：老护工说明当年；苏婉清哭；李桂芬抱。只口述，不要追人抢人画面。

分镜（台词原句）：
镜头1｜老护工｜50mm｜4.6秒
看着长命锁：“你妈当年不是不要你。她把你藏起来托人照看，第二天回来你已被转走。”
镜头2｜苏婉清｜50mm｜2.6秒
哭：“我怕她恨我。”
镜头3｜李桂芬｜50mm｜3.4秒
抱住方向：“我缺的不是解释，是这一声妈。现在有了。”

本镜结束：三人在小屋。长命锁在桌上。`,
  }),
  pack({
    ep: 28, code: '28-1F', title: '入围公益企业',
    imgPairs: [A.lig, A.su, A.home],
    audPairs: [A.ligA],
    body: `本镜开始：电视声可有，不要可读新闻字幕条。母女刚抱完。

分镜：
镜头1｜硬切电视光｜2.0秒
只闻播报声，不要字幕。
镜头2｜李桂芬｜50mm｜3.6秒
“入围了。先把饭送完。”
镜头3｜苏婉清｜85mm｜2.8秒（闭口擦泪）

本镜结束：电视还亮。长命锁仍在。`,
  }),
  pack({
    ep: 29, code: '29-1A', title: '一千万收购取消低价餐',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始（公司会议室白天）：
资本代表提案。不要合同金额大字特写成可复制账号。

无参考图人物（锁脸）：资本代表，四十岁男人，高定西装，金表。禁止长成周副总或赵德发。

本镜允许：代表开条件；员工画外低语可省略。

分镜（台词原句）：
镜头1｜资本代表｜50mm｜3.6秒
“一千万收购品牌。条件是取消低价助餐和免费送餐。”
镜头2｜资本代表｜65mm｜4.4秒
“网友夸你有良心，又不会替你发工资。取消低价餐叫商业升级，不叫抛弃老人。谈初心就是没长大。”
镜头3｜李桂芬｜50mm｜2.6秒（闭口看合同）

本镜结束：合同在桌上。李桂芬没签。`,
  }),
  pack({
    ep: 29, code: '29-1B', title: '这个钱不赚',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：李桂芬合上合同。资本代表同一张脸。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜4.2秒
合上合同：“老人吃不起饭，我公司再大也叫输。这个钱，不赚。”
镜头2｜资本代表｜65mm｜3.0秒（闭口阴）
镜头3｜李桂芬｜85mm｜2.4秒（闭口）

本镜结束：合同合上。李桂芬手按着。`,
  }),
  pack({
    ep: 29, code: '29-1C', title: '工资奖金一笔笔结清',
    imgPairs: [A.lig, A.zhangyi, A.officeG],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始：有人要走。李桂芬结清，不挽留。不要扎堆全景。张姨在。

无参考图：离职员工，女，三十岁。锁脸。

分镜：
镜头1｜离职员工｜50mm｜3.0秒
“不卖的话，我不干了。”
镜头2｜李桂芬｜50mm｜3.6秒
把信封推过去：“工资奖金分红，都结清。走好。”
镜头3｜张姨｜65mm｜2.4秒
小声：“李姐……”不要新长词。

本镜结束：信封在桌上。李桂芬不拦门。`,
  }),
  pack({
    ep: 29, code: '29-1D', title: '份额按贡献算',
    imgPairs: [A.lig, A.wei, A.zhangyi, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始：后厨休息区。农户可在后景虚化。李桂芬展开方案。不要证书编号。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜4.0秒
“设员工激励、农户稳定采购。让真正干活的人一起长。”
镜头2｜张薇｜50mm｜3.2秒
“我的份额也按贡献算，不能因为是女儿多拿。”
镜头3｜李桂芬｜85mm｜2.4秒
终于笑。

本镜结束：方案摊开。张薇在。李桂芬笑。`,
  }),
  pack({
    ep: 29, code: '29-1E', title: '门店照常开',
    imgPairs: [A.lig, A.shop, A.zhangyi],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始：第二天店门口。农户和家属来帮忙。不要扎堆全景，切单人。

无参考图：中年农妇，头巾。禁止长成张姨。

本镜允许：张姨报人数；李桂芬开门。

分镜：
镜头1｜张姨｜50mm｜3.0秒
“李姐，来了好几个帮忙的，店能开。”
镜头2｜李桂芬｜50mm｜3.2秒
拉门：“开。该卖还卖，该送还送。”
镜头3｜李桂芬｜85mm｜2.4秒（闭口）

本镜结束：卷帘开着。李桂芬在门口。`,
  }),
]

function log(line) {
  console.log(`[${new Date().toISOString()}] ${line}`)
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function loadRecord(id) {
  const [row] = db.select().from(schema.videoGenerations).where(eq(schema.videoGenerations.id, id)).all()
  return row
}

function findExistingByCode() {
  const sqlite = new Database('/opt/hongguoduanju/data/huobao_drama.db', { readonly: true })
  const rows = sqlite.prepare(`
    SELECT id, status, prompt
    FROM video_generations
    WHERE user_id=14 AND drama_id=32 AND id>=7019
      AND (deleted_at IS NULL OR deleted_at='')
    ORDER BY id
  `).all()
  sqlite.close()
  const byCode = new Map()
  for (const r of rows) {
    const m = String(r.prompt || '').match(/｜(\d{1,2}-\d{1,2}[A-Z])｜/)
    if (!m) continue
    if (!byCode.has(m[1])) byCode.set(m[1], { id: r.id, status: r.status })
  }
  return byCode
}

async function retryInPlace(id, shot) {
  const rec = loadRecord(id)
  if (!rec) throw new Error(`#${id} 不存在`)
  if (rec.status === 'processing' || rec.status === 'pending') {
    log(`SKIP #${id} ${shot.code} still ${rec.status}`)
    return false
  }
  const billed = chargeCredits(14, CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, {
    quantity: Number(rec.duration || 15) || 15,
    dramaId: rec.dramaId ?? 32,
    resourceType: 'video_generation',
    resourceId: id,
    summary: `通道8 原任务重提 ${shot.code}`,
    metadata: { reuse_id: id, reason: 'sensitive_retry_batch6' },
  })
  if (!billed.ok) throw new Error(`#${id} 扣费失败: ${billed.message}`)

  db.update(schema.videoGenerations)
    .set({
      prompt: shot.prompt,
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

  log(`RESET #${id} ${shot.code} credits=${billed.cost} tx=${billed.transactionId}`)
  await processFunshionWebVideoGeneration(id)
  const after = loadRecord(id)
  log(`SUBMITTED #${id} ${shot.code} status=${after?.status} task=${after?.taskId || ''} err=${(after?.errorMsg || '').slice(0, 80)}`)
  return true
}

function ensureEpisode(rawDb, dramaId, n, ep1) {
  const row = rawDb.prepare(`SELECT id, episode_number FROM episodes WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')`).get(dramaId, n)
  if (row) return row
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19)
  rawDb.prepare(`INSERT INTO episodes (drama_id,episode_number,title,status,image_config_id,video_config_id,audio_config_id,created_at,updated_at) VALUES (?,?,?,'draft',?,?,?,?,?)`)
    .run(dramaId, n, `第${n}集`, ep1?.image_config_id ?? null, ep1?.video_config_id ?? null, ep1?.audio_config_id ?? null, ts, ts)
  return rawDb.prepare(`SELECT id, episode_number FROM episodes WHERE drama_id=? AND episode_number=? AND (deleted_at IS NULL OR deleted_at='')`).get(dramaId, n)
}

async function submitNew(shot, ctx) {
  const ep = ensureEpisode(ctx.rawDb, 32, shot.episodeNumber, ctx.ep1)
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
      prompt: shot.prompt,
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

if (shots.length !== 30) {
  log(`WARN shot count ${shots.length} expected 30`)
}

try { fs.unlinkSync(STOP) } catch {}

const existing = findExistingByCode()
const reuse = []
const fresh = []
for (const shot of shots) {
  const hit = existing.get(shot.code)
  if (hit) reuse.push({ ...shot, videoId: hit.id, prevStatus: hit.status })
  else fresh.push(shot)
}

const rawDb = new Database('/opt/hongguoduanju/data/huobao_drama.db')
const user = rawDb.prepare('SELECT id, username, display_name, role, is_active FROM users WHERE username=?').get('qiao1')
if (!user?.is_active) throw new Error('qiao1 不可用')
const ep1 = rawDb.prepare(`SELECT image_config_id, video_config_id, audio_config_id FROM episodes WHERE drama_id=32 AND episode_number=1 AND (deleted_at IS NULL OR deleted_at='')`).get()
const team = rawDb.prepare('SELECT team_id FROM team_members WHERE user_id=? ORDER BY team_id').get(user.id)
const drama = rawDb.prepare('SELECT team_id FROM dramas WHERE id=32').get()
const token = await signUserToken({ id: user.id, username: user.username, displayName: user.display_name || user.username, role: user.role })
const ctx = { rawDb, ep1, token, teamId: team?.team_id || drama?.team_id }

log(`retry-batch6 start reuse=${reuse.length} fresh=${fresh.length} ids=${reuse.map((s) => s.videoId).join(',') || 'none'}`)
log('wait 90s before first reuse submit')
await sleep(90000)

for (let i = 0; i < reuse.length; i++) {
  if (fs.existsSync(STOP)) {
    log('stopped')
    break
  }
  if (i > 0) {
    const w = randomWaitMs()
    log(`wait ${Math.round(w / 1000)}s before #${reuse[i].videoId} ${reuse[i].code}`)
    await sleep(w)
    if (fs.existsSync(STOP)) {
      log('stopped')
      break
    }
  }
  await retryInPlace(reuse[i].videoId, reuse[i])
}

for (let i = 0; i < fresh.length; i++) {
  if (fs.existsSync(STOP)) {
    log('stopped')
    break
  }
  const w = randomWaitMs()
  log(`wait ${Math.round(w / 1000)}s before new ${fresh[i].code}`)
  await sleep(w)
  if (fs.existsSync(STOP)) {
    log('stopped')
    break
  }
  await submitNew(fresh[i], ctx)
}

rawDb.close()
log('retry-batch6 done')
