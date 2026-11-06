import 'dotenv/config'
import fs from 'fs'
import Database from 'better-sqlite3'
import { signUserToken } from '../src/middleware/auth.ts'

const INTERVAL_MS = 120000
const STOP = '/tmp/qiao1-batch.stop'
const LOG = '/tmp/qiao1-batch.log'

const A = {
  lig: ['李桂芬（1）', 'static/assets/7f1ef8e6-b7a0-4416-805b-47fa6ca69aa9.png'],
  ligA: ['李桂芬的声音', 'static/assets/e0779217-b2ff-44bc-8d9b-498e2fe46a06.mp3'],
  zhangyi: ['张姨', 'static/assets/403d9a8d-1405-4a39-ab6a-be4f12d65ba7.png'],
  zhangyiA: ['张姨的声音', 'static/assets/4afa9d31-300a-4193-99c7-c71feee315dc.mp3'],
  zhongjie: ['中介', 'static/assets/cb72a7a4-707a-43be-ae2e-b4f224e7a7cd.png'],
  zhongjieA: ['中介的声音', 'static/assets/646e945f-98e7-4237-8683-0e8c1425149a.mp3'],
  liuge: ['刘哥', 'static/assets/b94a8b57-9414-4865-9e83-d1132e5c4302.png'],
  liugeA: ['刘哥的声音', 'static/assets/e365d738-4a3c-4cc0-b34e-46f7fdbea4ce.mp3'],
  gate: ['菜市场门口', 'static/assets/f252e3c6-6e9a-4764-940c-faccc1ef67fc.png'],
  shop: ['桂芬卤味实体店', 'static/assets/c285f5e6-a12a-4179-8045-befb75b7ff46.png'],
  deji: ['德记卤味店', 'static/assets/d4cb4a2b-00f6-4ffe-ae5e-a4fb1fedec8a.png'],
  office: ['德味居办公室', 'static/assets/f6a26647-1457-4e19-a0bb-c526b088674a.png'],
  zhao: ['赵德发', 'static/assets/cc0693b9-bf24-4d5a-8999-9ad9efe27e53.png'],
  zhaoA: ['赵德发的声音', 'static/assets/db0b094f-d834-4ba7-afab-ee665dff9aa2.mp3'],
  xiaodi: ['赵德发小弟', 'static/uploads/20ca5ba2-0e75-4328-813e-c746332d79e0.png'],
  xiaodiA: ['赵德发手下的声音', 'static/assets/5d0831dc-707d-4f69-b207-e1e7c6f75f63.mp3'],
  su: ['苏婉清', 'static/assets/cd59a7d5-3094-413e-9638-fbe8c6dc6c29.png'],
  suA: ['苏婉晴的声音', 'static/assets/cc2da899-b215-4900-a130-f8cc47d45a76.mp3'],
  chen: ['陈助理', 'static/assets/3b7aeb3b-8504-4176-bafd-843c179bed0c.png'],
  jing: ['警员', 'static/assets/1269414b-1930-44c8-a49e-a6a55d5b36ac.png'],
  wangshiA: ['王师傅的声音', 'static/assets/f8f73752-b076-4b2e-8666-f74278b25387.mp3'],
  jie: ['记者', 'static/assets/b97dd126-8e39-4368-aa00-05d8e47cd6d5.mp3'],
}

const RULES = `真人竖屏短剧｜9:16｜高质量真人实拍电影感｜现代北方县城市井写实｜自然皮肤纹理｜真实生活服化道。
严格使用已给参考图的人物与场景。没有参考图的人物按文字外貌当场生成真人，全片同一人不要换脸；禁止长成已有参考角色。禁止3D、动漫、卡通。
禁止字幕、台词条、拟声字、BGM、配乐。只要人声+现场音效。禁止无声。
谁说话切谁。人物对白全部单人镜头。禁止双人中景、多人中景、人物关系镜头。正反打必须单人完整头+双肩。禁止单眼嘴唇半张脸。切镜=硬切。禁止一镜到底。默认50/65/85mm。禁止24/28/35mm全景。没写移动就站位不变。不要凭空加束带新道具。`

function header(imgs, auds) {
  const img = imgs.map((n, i) => `@图片${i + 1}是${n}`).join('，')
  const aud = auds.map((n, i) => `@音频${i + 1}是${n}的声音`).join('，')
  return `${img ? `${img}。` : ''}${aud ? `${aud}。` : ''}禁止出现任何字幕。`
}
function toRefs(pairs) {
  return pairs.map(([label, url], i, arr) => {
    const isAud = String(url).endsWith('.mp3')
    return { type: isAud ? 'audio' : 'image', role: isAud ? 'reference_audio' : 'reference_image', label, url }
  })
}

function pack({ ep, code, title, imgPairs, audPairs, body }) {
  const images = imgPairs.map((x) => x[0].replace(/（1）/, '').replace('小弟', '手下'))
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

const shots = [
  pack({
    ep: 11, code: '11-1A', title: '刘哥突然涨到十三万',
    imgPairs: [A.lig, A.liuge, A.zhongjie, A.gate],
    audPairs: [A.liugeA, A.ligA],
    body: `本镜开始（接10-1G，同一临街门面，卷帘门关着，招租纸还在）：
李桂芬站门面正前方偏左，手里拿着合同。中介在她右侧。刘哥在门内侧翘着二郎腿，不耐烦。赵德发不在画里。

本镜允许：刘哥开口；李桂芬开口；刘哥再开口。中介只使眼色闭口。李桂芬合上文件起身要走。

分镜（台词原句）：
镜头1｜刘哥｜65mm｜4.0秒
“李老板，不好意思啊，昨天我想了想，这门面位置这么好，八万太便宜了。一年十三万，而且得一次性付三年的，能接受咱们就签，接受不了就算了。”
镜头2｜李桂芬｜50mm｜2.4秒
眉头一皱：“昨天不是说八万吗？怎么突然涨这么多？”
镜头3｜刘哥｜65mm｜3.2秒
撇嘴：“市场价涨了呗。反正我这门面不愁租，你不租有的是人租。”
镜头4｜中介｜85mm｜1.2秒（闭口）
中介对李桂芬使眼色，嘴闭着。
镜头5｜李桂芬｜50mm｜2.0秒（闭口）
扫一眼涨价合同，合上文件，起身离开。无新台词。

本镜结束：李桂芬已转身离开门面一步。中介跟上。刘哥仍坐门内侧。卷帘门仍关。合同在李桂芬手里合上。`,
  }),
  pack({
    ep: 11, code: '11-1B', title: '奶茶店·赵总打招呼',
    imgPairs: [A.lig, A.zhongjie],
    audPairs: [A.zhongjieA, A.ligA],
    body: `本镜开始（新场，街边小奶茶店座位，随机生成真实县城奶茶店，不要大商场）：
李桂芬和中介对坐，桌上各一杯奶茶。刘哥不在。

无参考图场景：普通县城街边奶茶店，小桌，玻璃窗。

本镜允许：中介压低声音说实话；李桂芬开口；中介愧疚再开口。两人坐着，不要走到店中央。

分镜：
镜头1｜中介｜65mm｜5.0秒
压低声音：“李姐，对不住啊，我也是刚知道的。德味居的赵总昨天给刘哥打了电话，让他故意刁难你，说要么涨价要么不租。赵总还跟县里好多门面房东都打了招呼，不让租给你。”
镜头2｜李桂芬｜50mm｜3.0秒
喝一口奶茶，平静：“我猜到是他了。这点手段，也太上不了台面了。”
镜头3｜中介｜65mm｜4.0秒
“李姐，真不好意思，我也没想到他会来这一出。要不我再帮你找找别的？就是位置可能没这么好。”

本镜结束：两人仍对坐奶茶店。奶茶杯在桌上。李桂芬表情平静。`,
  }),
  pack({
    ep: 11, code: '11-1C', title: '隔壁大铺十五万签五年',
    imgPairs: [A.lig, A.zhongjie, A.gate],
    audPairs: [A.ligA, A.zhongjieA],
    body: `本镜开始（回到街口，刘哥那间旁边更大的空铺，卷帘半开）：
中介翻房源表。李桂芬指隔壁更大空铺。

本镜允许：李桂芬问面积租金；中介介绍；李桂芬决定签五年；中介惊讶；李桂芬再答。李桂芬可以走进空铺转一圈再出来。

分镜：
镜头1｜李桂芬｜50mm｜2.8秒
指隔壁：“隔壁这间呢？我看空了挺久了，面积多大？租金多少？”
镜头2｜中介｜65mm｜4.0秒
“这间啊？比刚才那间大一半呢，之前是开饭店的，有现成的后厨，就是租金贵，一年十五万，所以一直没租出去。”
镜头3｜李桂芬｜50mm｜3.2秒
“十五万就十五万。你帮我联系房东，我签五年，租金按年付。”
镜头4｜中介｜85mm｜2.2秒
眼睛一直：“李姐，你确定？这可比计划的贵了不少！”
镜头5｜李桂芬｜65mm｜2.4秒
笑：“位置好、面积大，贵有贵的道理。既然要开，就一步到位。”

本镜结束：李桂芬站在大铺门口，决定已定。中介在侧。大铺卷帘半开。`,
  }),
  pack({
    ep: 11, code: '11-1D', title: '她租了隔壁那间大的',
    imgPairs: [A.zhao, A.xiaodi, A.office],
    audPairs: [A.xiaodiA, A.zhaoA],
    body: `本镜开始：德味居办公室下午。赵德发坐老板椅。手下跑进来。门已开。

本镜允许：手下汇报；赵德发得意说话；手机响，房东电话音（随机中年男声，不要出房东本人）；赵德发站起质问；手下傻了开口；赵德发咬牙。茶杯可放下洒水，不要碎成新道具。

分镜：
镜头1｜手下｜65mm｜4.0秒
“赵总，成了！刘哥说李桂分嫌贵，没租！估计她找不到合适的门面，开店的事就得黄了！”
镜头2｜赵德发｜50mm｜3.2秒
得意端茶杯：“跟我斗？我随便打几个招呼，她就别想在县城开成店。一个摆摊的命，还想开实体店？做梦。”
镜头3｜赵德发｜65mm｜3.5秒（听电话）
电话音原句：“赵总啊，对不住，我那间大铺面刚才租出去了，租给那个桂分卤味的李老板了，一签就是五年。你那事……实在不好意思啊。”
赵德发茶杯放下，茶水洒，嘴闭着听到后半。
镜头4｜赵德发｜50mm｜2.0秒
“什么？！她租了隔壁那间大的？！”
镜头5｜手下｜85mm｜2.2秒
“这……她怎么敢租那么贵的？那不是比原来还大还好吗！”
镜头6｜赵德发｜65mm｜1.8秒
咬牙：“李桂分！你好得很！”

本镜结束：赵德发站桌后，茶杯在桌上，茶水洒出一点。手下傻站。门开。`,
  }),
  pack({
    ep: 12, code: '12-1A', title: '终于有自己的实体店',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始（新场，桂芬卤味实体店，天刚亮）：
卤锅冒热气，玻璃柜干净。李桂芬在调招牌灯。张姨看着店面。不要赵德发。

本镜允许：张姨感慨；李桂芬回应。员工可在后景，不要给他们台词，不要多人中景。

分镜：
镜头1｜张姨｜50mm｜4.2秒
“李姐，真不敢相信，咱们居然有自己的实体店了！想当初在菜市场摆摊，连个遮雨的地方都没有。”
镜头2｜李桂芬｜65mm｜4.0秒
调灯：“是啊，一步一步走过来的。今天开业，大家都打起精神，争取开个好头！”
镜头3｜张姨｜85mm｜1.5秒（闭口应）
张姨点头闭口。

本镜结束：李桂芬在店门口内侧调灯。张姨在侧。卤锅在后厨方向冒热气。招牌未揭红布可有红布。`,
  }),
  pack({
    ep: 12, code: '12-1B', title: '开业排队·三斤酱牛肉',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：桂芬卤味店门口上午，卷帘开，有排队。李桂芬在柜台内忙。

无参考图人物（锁脸）：
顾客甲：县城中年妇女，短发，布外套。
顾客乙：中年男人，夹克。
禁止长成赵德发或张建国。

本镜允许：鞭炮声只做音效不要字幕。顾客甲乙开口。李桂芬道谢忙活，不要走到街心。避免全景人群；需要排队时只给单人顾客或李桂芬。

分镜：
镜头1｜顾客甲｜65mm｜3.2秒
“桂分，恭喜啊！终于开店了！以后买卤味更方便了！”
镜头2｜顾客乙｜65mm｜3.6秒
“我特意从城北过来的，就冲你家这味道！给我来三斤酱牛肉，真空包装，我给儿子寄外地去！”
镜头3｜李桂芬｜50mm｜3.0秒
一边切一边点头道谢，嘴可以动但禁止发明台词，只许短促“嗯”“好”或闭口点头。
镜头4｜硬切酱牛肉装盒｜1.8秒
手部动作。无字幕。

本镜结束：李桂芬在柜台内。队伍在门外。玻璃柜有卤味。`,
  }),
  pack({
    ep: 12, code: '12-1C', title: '妈您怎么来了',
    imgPairs: [A.lig, A.su, A.shop],
    audPairs: [A.ligA, A.suA],
    body: `本镜开始：同一店门口，李桂芬在柜台。苏婉清戴墨镜排在队尾。陈助理不要出画。

本镜允许：李桂芬抬头愣住开口；苏婉清摘墨镜开口；李桂芬再开口。可一起拉红布揭幕，但揭幕时仍切单人，不要双人中景。

分镜：
镜头1｜李桂芬｜50mm｜2.2秒
抬头：“妈？您怎么来了？”
镜头2｜苏婉清｜65mm｜4.0秒
摘墨镜笑：“我女儿开店，我怎么能不来。本来想偷偷买份卤味就走，还是被你发现了。”
镜头3｜李桂芬｜50mm｜3.0秒
眼眶红：“妈，您来正好，陪我一起揭幕吧。”
镜头4｜硬切牌匾红布拉开｜2.2秒
红布落下露出“桂芬卤味”。不要字幕叠字，牌匾本身可以有店名。
镜头5｜苏婉清｜85mm｜1.6秒（闭口笑）

本镜结束：牌匾红布已揭。李桂芬在门口。苏婉清在她侧前方，墨镜拿在手里。`,
  }),
  pack({
    ep: 12, code: '12-1D', title: '破万·去找职业打假',
    imgPairs: [A.lig, A.zhangyi, A.zhao, A.xiaodi, A.shop, A.office],
    audPairs: [A.zhangyiA, A.ligA, A.zhaoA],
    body: `注意：前半店内打烊，后半硬切对面车内/办公室赵德发。不要双人。

本镜开始：店内晚上打烊，几人坐着算账。张姨拿计算器。李桂芬在。

本镜允许：张姨报数；李桂芬请客。然后硬切赵德发在车里或办公，手下开口，赵德发下令找老刘。

分镜：
镜头1｜张姨｜50mm｜3.2秒
声音抖：“李姐……算出来了，今天一共卖了一万零八百！破万了！”
镜头2｜李桂芬｜65mm｜3.0秒
“大家今天都辛苦了，晚上我请客，咱们去吃顿好的！”
镜头3｜赵德发｜车内或办公室 50mm｜2.0秒（闭口阴）
看着店灯，脸色黑。
镜头4｜手下｜65mm｜2.6秒
“赵总，这开业第一天就这么火，再这么下去可就麻烦了。”
镜头5｜赵德发｜50mm｜4.0秒
阴：“火得快，凉得也快。你去联系那个职业打假的老刘，让他明天就上门。我要让她刚开业就栽个大跟头。”

本镜结束：赵德发拿着手机要拨。店内灯仍亮。张姨计算器在桌上。`,
  }),
  pack({
    ep: 13, code: '13-1A', title: '卤味里怎么有蟑螂',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：桂芬卤味店上午。店员在柜台。李桂芬先在后厨，后半才出。

无参考图人物（锁脸）：
老刘：穿夹克的瘦削男人，三十五到四十，小眼睛，痞。禁止长成赵德发手下。
店员小李：年轻女孩，围裙，短发。

本镜允许：老刘买酱牛肉；走到门口哎哟拍盒；打开盒子有一只死蟑螂（道具，不要特写成动画虫）。老刘演戏捂肚子。李桂芬从后厨走出开口。

分镜：
镜头1｜老刘｜50mm｜2.4秒
指酱牛肉：“给我来半斤酱牛肉，切好装盒。”
镜头2｜硬切装盒｜1.2秒
镜头3｜老刘｜50mm｜3.6秒
门口突然：“等等！你们这卤味里怎么有蟑螂！”打开盒子。
镜头4｜老刘｜65mm｜3.2秒
捂肚子：“哎哟……我刚才都吃了两口了，现在肚子就开始疼了！你们店怎么这么不卫生！”
镜头5｜李桂芬｜50mm｜3.0秒
从后厨出来平静：“这位先生，你先别着急。我们后厨卫生一直严格把控，不可能出现蟑螂。”

本镜结束：李桂芬在柜台内侧。老刘在门口柜台外，盒子打开，死蟑螂在盒里。`,
  }),
  pack({
    ep: 13, code: '13-1B', title: '没十万没完·调监控',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：对齐13-1A。老刘在门口撒泼。李桂芬在柜台内。蟑螂盒仍在。

无参考图：老刘、店员小李、顾客甲乙（甲中年女，乙中年男）锁脸同上一镜。

本镜允许：老刘敲诈；顾客短句；老刘掏手机；李桂芬拦住调监控。监控画面用店内真实电视/显示屏，不要UI字幕。

分镜：
镜头1｜老刘｜50mm｜4.2秒
“你的意思是我讹你？我好好的买卤味，还能自己带蟑螂不成？今天没十万块钱这事没完！我马上拍视频发网上，让你这店开不下去！”
镜头2｜顾客甲｜85mm｜1.8秒
“不会吧？看着挺干净的啊。”
镜头3｜顾客乙｜85mm｜1.8秒
“谁知道呢，后厨什么样咱们也看不见。”
镜头4｜李桂芬｜50mm｜4.0秒
伸手拦：“别急着拍。我们店里前后都有监控，操作间也全程录像，调出来看看就知道了。”

本镜结束：李桂芬转身去墙上显示屏。老刘手机没拍成。盒子仍在柜台。`,
  }),
  pack({
    ep: 13, code: '13-1C', title: '监控里他自己放的',
    imgPairs: [A.lig, A.shop, A.jing],
    audPairs: [A.ligA],
    body: `本镜开始：李桂芬在显示屏前。老刘在。

本镜允许：显示屏播放监控（男人接盒后从兜里掏死蟑螂丢进去）。顾客怒。老刘想跑。李桂芬报警。老刘求饶。李桂芬冷淡。警员可在最后进门。监控屏不要烧录字幕。

分镜：
镜头1｜硬切显示屏监控画面｜2.2秒
男人背身掏蟑螂丢进盒。无台词。
镜头2｜顾客甲｜85mm｜1.6秒
“我去！原来是自己放的！太缺德了吧！”
镜头3｜顾客乙｜85mm｜1.4秒
“职业碰瓷的吧！差点被他骗了！”
镜头4｜李桂芬｜50mm｜3.0秒
打电话：“警察同志，这里有人故意栽赃碰瓷，敲诈勒索，麻烦你们过来一趟。”
镜头5｜老刘｜65mm｜2.6秒
腿软：“大姐我错了！我一时糊涂！我再也不敢了！你放我这一次吧！”
镜头6｜李桂芬｜50mm｜3.0秒
冷淡：“现在知道错了？刚才敲诈十万的时候怎么不想想后果？做餐饮的名声有多重要，你这是砸人饭碗。”

本镜结束：李桂芬在柜台。老刘发白。显示屏仍亮。警员可出现在门口。`,
  }),
  pack({
    ep: 13, code: '13-1D', title: '后厨投屏到大厅',
    imgPairs: [A.lig, A.zhangyi, A.zhao, A.xiaodi, A.shop, A.office],
    audPairs: [A.zhangyiA, A.ligA, A.zhaoA],
    body: `本镜允许前半店内、后半硬切赵德发办公室摔杯。

本镜开始：店内，老刘已被带走。张姨松口气。李桂芬在。

分镜：
镜头1｜张姨｜50mm｜3.2秒
“李姐，幸好咱们装了监控，不然今天真是跳进黄河都洗不清了。”
镜头2｜李桂芬｜65mm｜3.6秒
“光有监控还不够。我打算把后厨全程投屏到大厅，让大家看得见操作，吃得更放心。”
镜头3｜赵德发｜办公室 50mm｜2.4秒
听汇报气得要摔茶杯，尚未说话。
镜头4｜手下｜65mm｜2.0秒（闭口慌）
镜头5｜赵德发｜50mm｜2.0秒（闭口摔杯，不要发明台词）

本镜结束：店内李桂芬站柜台。办公室茶杯碎在地上。赵德发站桌后。`,
  }),
  pack({
    ep: 14, code: '14-1A', title: '四个角度全程能看',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始：店内大厅墙上装大屏。李桂芬、张姨在。

无参考图：安装师傅，中年男，工具腰带，短袖工装。禁止长成工头那张脸也行，但不要赵德发。

本镜允许：师傅开口；李桂芬看屏；张姨心疼下本；李桂芬解释信任。

分镜：
镜头1｜安装师傅｜50mm｜4.2秒
“李老板，都调试好了。后厨四个角度，切配、卤制、打包、消毒，全程都能实时投到大屏上，一点不卡。”
镜头2｜李桂芬｜65mm｜2.0秒（闭口看屏）
镜头3｜张姨｜65mm｜2.8秒
“李姐，咱们这也太下本了。全县城也没几家卤味店敢这么干啊。”
镜头4｜李桂芬｜50mm｜4.0秒
笑：“做餐饮，信任最重要。顾客看不见后厨，心里总归不踏实。亮出来，大家吃得放心，我们也做得安心。”

本镜结束：大屏亮着后厨画面。李桂芬张姨在屏前。师傅在侧。`,
  }),
  pack({
    ep: 14, code: '14-1B', title: '这是后厨直播啊',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：开门营业，顾客进门看大屏。李桂芬在柜台。

无参考图顾客甲乙丙，锁不同脸，县城真人。

分镜：
镜头1｜顾客甲｜65mm｜2.4秒
“哟，这是后厨直播啊？真的假的？”
镜头2｜李桂芬｜50mm｜2.8秒
“真的，实时的。大家可以看着我们做，干净卫生看得见。”
镜头3｜顾客乙｜65mm｜2.6秒
“可以啊！看着就干净！以后买你家卤味更放心了！”
镜头4｜顾客丙｜65mm｜3.4秒
“可不是嘛，别家都藏着掖着，就你家敢亮出来。就冲这份实在，以后就买你家了！”
镜头5｜硬切大屏后厨｜1.6秒
戴手套口罩的操作。无字幕。

本镜结束：大屏亮。李桂芬柜台。顾客在屏前。`,
  }),
  pack({
    ep: 14, code: '14-1C', title: '每周三开放日',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始：下午不忙，李桂芬和张姨在柜台内侧说话。

分镜：
镜头1｜李桂芬｜50mm｜4.2秒
“张姨，我想搞个‘开放日’，每周三下午，邀请顾客免费进后厨参观，还可以试吃新品。你觉得怎么样？”
镜头2｜张姨｜65mm｜2.8秒
“好啊！这样大家更放心了！就是会不会太麻烦了？”
镜头3｜李桂芬｜50mm｜3.4秒
“麻烦点怕什么。咱们身正不怕影子斜，越多人看，越多人认可。”

本镜结束：两人仍在柜台内侧。告示尚未贴出也可，不要字幕海报乱字。`,
  }),
  pack({
    ep: 14, code: '14-1D', title: '比对面低三成',
    imgPairs: [A.zhao, A.deji],
    audPairs: [A.zhaoA, A.wangshiA],
    body: `本镜开始：桂芬对面商铺装修，挂“德记卤味”。赵德发背手站店里。

无参考图：王师傅，六十左右厨师服，发胖，胸有成竹。不要长成赵德发。

本镜允许：赵德发下令价格；王师傅接话；赵德发对着对面冷笑。

分镜：
镜头1｜赵德发｜50mm｜4.8秒
“王师傅，你可是城里老字号出来的，手艺肯定没问题。价格就按我说的，比对面低三成，开业前三天买一送一。我就不信抢不过她。”
镜头2｜王师傅｜65mm｜4.0秒
“赵总放心，我做卤味三十年了，味道绝对不比对面差。再加上价格便宜，肯定能把顾客都抢过来。”
镜头3｜赵德发｜50mm｜4.0秒
看着对面灯冷笑：“李桂分，你不是会搞透明厨房吗？我跟你打价格战，看谁耗得过谁。等把你挤垮了，这县城的卤味生意，就都是我的了。”

本镜结束：德记招牌亮。赵德发在店内。王师傅在侧。`,
  }),
  pack({
    ep: 15, code: '15-1A', title: '开业特惠全场七折',
    imgPairs: [A.zhao, A.deji],
    audPairs: [A.zhaoA],
    body: `本镜开始：德记开业，门口广告牌。赵德发站门口。王师傅在切肉后景不要双人。

无参考图王师傅锁上一镜的脸。

分镜：
镜头1｜赵德发｜50mm｜3.6秒
对王师傅：“看见没？价格才是硬道理。她李桂分再能折腾，也顶不住便宜啊。”
镜头2｜赵德发｜65mm｜4.4秒
得意：“别跟顾客谈良心，便宜两块他们就忘了你是谁。所谓忠诚、口碑，都是没钱做营销的人自我安慰！”
镜头3｜王师傅｜85mm｜2.0秒（闭口虚笑，手切肉发虚）

本镜结束：赵德发在德记门口。队伍可在他身侧虚化，不要全景多人。`,
  }),
  pack({
    ep: 15, code: '15-1B', title: '降价容易涨回来难',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始：桂芬卤味店冷清。李桂芬擦玻璃柜。张姨在。

无参考图：店员小李，年轻女孩围裙，可与13-1A同一人。

分镜：
镜头1｜小李｜65mm｜3.6秒
着急：“李姐，对面也太便宜了，好多顾客都被抢过去了。咱们要不要也搞点活动啊？再这么下去，生意都被抢光了！”
镜头2｜张姨｜65mm｜2.8秒
“是啊李姐，要不咱们也降点价？少赚点总比没人强啊。”
镜头3｜李桂芬｜50mm｜5.4秒
摇头擦柜：“降价容易，再涨回来就难了。而且真要降到那个价格，只能换便宜食材，砸的是咱们自己的招牌。放心吧，顾客不傻。好吃不好吃，新鲜不新鲜，一尝就知道。咱们做好自己的品质就行。”

本镜结束：李桂芬仍擦柜。店内人少。`,
  }),
  pack({
    ep: 15, code: '15-1C', title: '便宜没好货',
    imgPairs: [A.deji],
    audPairs: [],
    body: `本镜开始：街边，几个大妈拎德记袋子走。不要李桂芬。

无参考图大妈甲乙丙，县城中年妇女，三张不同脸。声音随机，口齿清。

分镜：
镜头1｜大妈甲｜50mm｜3.6秒
“唉，便宜没好货啊。这酱牛肉吃着发柴，一点都不香，跟桂分家的差远了。”
镜头2｜大妈乙｜65mm｜3.6秒
“可不是嘛！我孙子吃了两块就不吃了，说味道怪怪的。我刚才都有点拉肚子，不知道是不是肉不新鲜。”
镜头3｜大妈丙｜65mm｜4.2秒
“贪小便宜吃大亏。看着便宜，其实肉都不是好肉，算下来更亏。下午还是去桂分家买吧，贵点贵点，吃着放心。”

本镜结束：三人沿街走。德记袋子在手里。`,
  }),
  pack({
    ep: 15, code: '15-1D', title: '冻了大半年的肉',
    imgPairs: [A.zhao, A.deji],
    audPairs: [A.zhaoA, A.wangshiA],
    body: `本镜开始：德记后厨晚上。赵德发摔账本。王师傅在。退货在桌上。

分镜：
镜头1｜赵德发｜50mm｜3.4秒
摔账本：“怎么回事？才第三天就没人了？你不是说你手艺三十年吗？就这味道？”
镜头2｜王师傅｜65mm｜4.4秒
委屈：“赵总，这能怪我吗？你给的食材成本那么低，都是冻了大半年的肉，香料也是最差的，再好的手艺也做不出好味道啊！”
镜头3｜赵德发｜50mm｜4.0秒
抓冻肉摔进垃圾桶：“不行，不能就这么算了。她卖什么火，我就跟着卖什么，我就不信挤不走她！”

本镜结束：垃圾桶里有冻肉。赵德发胸口起伏。王师傅在。`,
  }),
  pack({
    ep: 16, code: '16-1A', title: '要是有真空包装就好了',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：桂芬店内。李桂芬在柜台。

无参考图：陈阿姨，六十左右短发，提卤味袋。顾客甲中年女。

分镜：
镜头1｜陈阿姨｜50mm｜4.0秒
“桂分啊，你家卤味这么好吃，要是有真空包装的就好了。我儿子在外地打工，总惦记这口，寄过去又怕坏。”
镜头2｜顾客甲｜65mm｜3.2秒
“对啊！我女儿在南方上学，就爱吃你家的酱鸭，每次回家都带一堆，就是带不多。”
镜头3｜李桂芬｜50mm｜3.0秒
记下：“阿姨们放心，我研究研究，尽快做出来。”

本镜结束：李桂芬手里有小本记下。陈阿姨在柜台外。`,
  }),
  pack({
    ep: 16, code: '16-1B', title: '再试两次再上架',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始：操作间深夜。真空机在。李桂芬调试。张姨在。

分镜：
镜头1｜张姨｜65mm｜2.8秒
“李姐，这机器都试了好几天了，差不多就行了吧？”
镜头2｜李桂芬｜50mm｜4.2秒
“不行，得确保保质期。万一寄过去坏了，砸的是咱们的招牌。再试两次，确保万无一失再上架。”
镜头3｜李桂芬｜65mm｜3.0秒
松口气：“成了。明天就上架真空装。”

本镜结束：真空机在操作台。李桂芬收工。灯还亮。`,
  }),
  pack({
    ep: 16, code: '16-1C', title: '真空装一上午卖空',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始：店内上午，真空袋摆柜。

无参考图顾客甲乙。

分镜：
镜头1｜顾客甲｜65mm｜3.2秒
“终于出真空装了！给我来四袋酱牛肉，两袋卤鸭，我给我儿子寄深圳去！”
镜头2｜顾客乙｜65mm｜2.8秒
“我要六袋素卤，我们单位同事拼的，都说你家好吃！”
镜头3｜张姨｜50mm｜3.2秒
忙打包：“李姐，这也太火了！光真空装一天就顶之前半天的营业额了！”
镜头4｜李桂芬｜65mm｜3.0秒
“嗯，这只是开始。以后咱们还能往更远的地方卖。”

本镜结束：真空袋所剩无几。李桂芬张姨在柜后。`,
  }),
  pack({
    ep: 16, code: '16-1D', title: '三天就臭了',
    imgPairs: [A.zhao, A.deji],
    audPairs: [A.zhaoA, A.wangshiA],
    body: `本镜开始：德记店下午。投诉顾客进门。赵德发、王师傅在。

无参考图投诉顾客：中年男人怒。

分镜：
镜头1｜顾客｜50mm｜3.6秒
“老板！你这真空装什么玩意！我买了才三天就臭了！我家人吃了都拉肚子！你必须赔钱！”
镜头2｜赵德发｜65mm｜2.2秒
铁青转头：“怎么回事？怎么会坏！”
镜头3｜王师傅｜50mm｜4.0秒
“真空包装得配合高温灭菌啊，你买个破机器就直接装，不坏才怪！这活我干不了了，你另请高明吧！”
镜头4｜硬切王师傅甩围裙走｜1.8秒
镜头5｜赵德发｜85mm｜1.6秒（闭口焦头烂额）

本镜结束：王师傅离开。赵德发在店里。投诉顾客仍在。`,
  }),
  pack({
    ep: 17, code: '17-1A', title: '店铺已经上线了',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始：店内。业务员帮看手机后台。李桂芬张姨在。

无参考图：外卖业务员，年轻男人，公司马甲。

分镜：
镜头1｜业务员｜50mm｜4.0秒
“李老板，店铺已经上线了，菜品和价格都设置好了。您这边出餐快一点，刚开始单量可能就不少。”
镜头2｜李桂芬｜65mm｜2.6秒
点头：“放心，我们后厨备足了货，肯定不耽误配送。”
镜头3｜张姨｜65mm｜3.0秒
搓手：“没想到咱们也能做外卖了，以后在家也能买咱们家卤味了。”

本镜结束：手机在业务员手里。李桂芬点头。`,
  }),
  pack({
    ep: 17, code: '17-1B', title: '一中午一百多单',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：中午饭点，出单机响。李桂芬盯品控。

无参考图：骑手甲乙，头盔；小李围裙女孩。避免全景，只切单人。

分镜：
镜头1｜骑手甲｜65mm｜2.0秒
“老板，23号单好了吗？”
镜头2｜骑手乙｜65mm｜2.0秒
“还有我的18号！麻烦快点！”
镜头3｜小李｜50mm｜3.2秒
满头汗：“李姐，太火了！一中午就一百多单了！比堂食还多！”
镜头4｜李桂芬｜50mm｜3.4秒
“大家再加把劲，别出错。等过了饭点我请大家喝奶茶。”

本镜结束：李桂芬在打包台。出单纸在。`,
  }),
  pack({
    ep: 17, code: '17-1C', title: '品质不能降这是根',
    imgPairs: [A.lig, A.zhangyi, A.shop],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始：晚上打烊。张姨看数据。李桂芬看手机评价。不要评价文字UI，只让她看手机，禁止屏幕字。

分镜：
镜头1｜张姨｜50mm｜3.4秒
“李姐，外卖也太猛了！照这么下去，咱们很快就能开二店了！”
镜头2｜李桂芬｜65mm｜4.2秒
“外卖是趋势，咱们得跟上。但不管怎么扩张，品质不能降。这是咱们的根。”
镜头3｜李桂芬｜85mm｜2.0秒（闭口微笑看手机）

本镜结束：打烊灯暗一点。两人坐店内。`,
  }),
  pack({
    ep: 17, code: '17-1D', title: '美食节当然要报',
    imgPairs: [A.zhao, A.xiaodi, A.office, A.lig, A.shop],
    audPairs: [A.xiaodiA, A.zhaoA, A.ligA],
    body: `前半办公室，后半可硬切李桂芬看宣传单。宣传单真实纸，不要额外字幕。

本镜开始：赵德发看亏损账单。手下递宣传单。

分镜：
镜头1｜手下｜65mm｜3.0秒
“赵总，德记那边撑不下去了，要么转让要么关门。这一波亏了十几万。”
镜头2｜赵德发｜50mm｜1.8秒
烦躁挥手：“转了吧！算我倒霉。”
镜头3｜手下｜65mm｜3.6秒
递宣传单：“赵总，县里下个月办美食节，评选县城名小吃，冠军有奖金还能上报纸。您看咱们要不要报名？”
镜头4｜赵德发｜50mm｜4.2秒
眼睛亮：“报！当然要报！我就不信，我做了十几年餐饮，还比不过一个摆摊出身的女人？通知后厨，全力准备美食节参赛作品！”

本镜结束：宣传单在赵德发手里。手下在。`,
  }),
  pack({
    ep: 18, code: '18-1A', title: '土包子上不了台面',
    imgPairs: [A.zhao, A.lig, A.shop],
    audPairs: [A.zhaoA],
    body: `本镜开始：美食节现场。赵德发摊位精致。李桂芬摊位朴实玻璃柜。场景随机生成县城美食节，不要现代博览会。

本镜允许：赵德发内心/轻蔑开口。李桂芬专心不接招，可给闭口单人。不要双人同框。

分镜：
镜头1｜赵德发｜50mm｜4.2秒
瞥对面不屑：“土包子就是土包子，上了台面也还是摆摊的样子。这种场合，比的就是档次。”
镜头2｜赵德发｜65mm｜4.0秒
“土味说好听叫接地气，说难听就是上不了台面。她靠老人捧场，也只配在菜市场转悠。”
镜头3｜李桂芬｜50mm｜3.0秒（闭口）
专心摆卤味，不看他。无台词。

本镜结束：赵德发在精致摊位。李桂芬在朴实摊位。`,
  }),
  pack({
    ep: 18, code: '18-1B', title: '华而不实·评委尝德味居',
    imgPairs: [A.zhao],
    audPairs: [A.zhaoA],
    body: `本镜开始：美食节评审，赵德发介绍。

无参考图评委甲乙，中年，工牌，不要字幕姓名条。

分镜：
镜头1｜赵德发｜50mm｜4.4秒
“各位评委老师，这是我们的招牌御品酱牛肉，选用进口牛腱肉，搭配十八味香料秘制而成，摆盘采用中式意境风格……”
镜头2｜评委甲｜65mm｜3.2秒
“摆盘不错，但是牛肉入味不够，香料味盖过了肉香，有点华而不实。”
镜头3｜评委乙｜65mm｜3.0秒
“口感偏柴，炖的火候差了点。形式大于内容了。”
镜头4｜赵德发｜85mm｜2.0秒
笑僵住，手指收紧，闭口。

本镜结束：赵德发在展位，笑容僵。评委已尝完。`,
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

async function waitFor10G() {
  log('waiting for previous 10-1G submit')
  for (let i = 0; i < 40; i++) {
    if (fs.existsSync(STOP)) {
      log('stopped while waiting 10-1G')
      return false
    }
    const t = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : ''
    if (t.includes('OK 10-1G video')) {
      log('detected 10-1G video, extra wait 120s')
      await sleep(INTERVAL_MS)
      return true
    }
    await sleep(15000)
  }
  log('timeout waiting 10-1G, continue anyway after 120s')
  await sleep(INTERVAL_MS)
  return true
}

if (shots.length !== 30) {
  log(`WARN shot count ${shots.length} expected 30`)
}

const db = new Database('/opt/hongguoduanju/data/huobao_drama.db')
const user = db.prepare('SELECT id, username, display_name, role, is_active FROM users WHERE username=?').get('qiao1')
if (!user?.is_active) throw new Error('qiao1 不可用')
const ep1 = db.prepare(`SELECT image_config_id, video_config_id, audio_config_id FROM episodes WHERE drama_id=32 AND episode_number=1 AND (deleted_at IS NULL OR deleted_at='')`).get()
const team = db.prepare('SELECT team_id FROM team_members WHERE user_id=? ORDER BY team_id').get(user.id)
const drama = db.prepare('SELECT team_id FROM dramas WHERE id=32').get()
const token = await signUserToken({ id: user.id, username: user.username, displayName: user.display_name || user.username, role: user.role })
const ctx = { db, ep1, token, teamId: team?.team_id || drama?.team_id }

log(`batch3 start count=${shots.length} ${shots[0].code}..${shots.at(-1).code}`)
const ok = await waitFor10G()
if (!ok) {
  db.close()
  process.exit(0)
}
for (let i = 0; i < shots.length; i++) {
  if (fs.existsSync(STOP)) {
    log('stopped by /tmp/qiao1-batch.stop')
    break
  }
  if (i > 0) {
    log(`wait 120s before ${shots[i].code}`)
    await sleep(INTERVAL_MS)
    if (fs.existsSync(STOP)) {
      log('stopped by /tmp/qiao1-batch.stop')
      break
    }
  }
  await submitShot(shots[i], ctx)
}
db.close()
log('batch3 done')
