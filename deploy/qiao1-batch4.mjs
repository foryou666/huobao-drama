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
  zhao: ['赵德发', 'static/assets/cc0693b9-bf24-4d5a-8999-9ad9efe27e53.png'],
  zhaoA: ['赵德发的声音', 'static/assets/db0b094f-d834-4ba7-afab-ee665dff9aa2.mp3'],
  xiaodi: ['赵德发小弟', 'static/uploads/20ca5ba2-0e75-4328-813e-c746332d79e0.png'],
  xiaodiA: ['赵德发手下的声音', 'static/assets/5d0831dc-707d-4f69-b207-e1e7c6f75f63.mp3'],
  xiaozhou: ['小周', 'static/uploads/2b55486a-659d-49fc-be60-d75b3f002050.png'],
  officeG: ['桂芬餐饮办公室', 'static/assets/f5bce366-a3f9-46a1-8307-723acebab465.png'],
  officeD: ['德味居办公室', 'static/assets/f6a26647-1457-4e19-a0bb-c526b088674a.png'],
  bid: ['招标办公室', 'static/uploads/67d5a413-b158-46ac-be81-4f70c4e7d968.png'],
  canteen: ['机关食堂大厅', 'static/assets/2d3b4b40-bb97-468d-aa4c-e75b2e81d80e.png'],
  plaza: ['周年庆公益活动广场', 'static/assets/969bf71b-d1b2-4ad0-9db8-cd45b70b60b5.png'],
  shop: ['桂芬卤味实体店', 'static/assets/c285f5e6-a12a-4179-8045-befb75b7ff46.png'],
  kitchen: ['卤味后厨', 'static/assets/50c5802e-4d7e-4457-ba09-cca764bc0991.png'],
  ping1: ['评委甲', 'static/uploads/d66ecbaf-4f73-4bb2-9f9d-e9db542901ab.png'],
  ping2: ['评委乙', 'static/uploads/c09b5d20-e527-463a-948f-c4f00b523e1c.png'],
  host: ['主持人', 'static/uploads/0df60658-5d3a-4013-95bf-40190d9b61b9.png'],
  jing: ['民警', 'static/uploads/cc526d6c-9229-420e-8063-160ace1880ea.png'],
  baoan: ['保安', 'static/uploads/da9eb9d9-d4ec-4263-a694-83ef2601bf50.png'],
  wanglao: ['王老太', 'static/assets/a460b383-d5f5-491b-9a68-80af850ea373.png'],
  wanglaoA: ['王老太的声音', 'static/assets/71fb9dc5-1912-4077-8658-dddb9cea860c.mp3'],
  mei: ['张美玲', 'static/assets/7e724330-cf1b-4c7a-b8dc-3ca107d97e14.png'],
  meiA: ['张美玲的声音', 'static/assets/49b07fce-23ff-47e7-a992-ab00f5080979.mp3'],
  wangke: ['市场监管王科长', 'static/assets/3726b86f-7526-47de-97fa-a9d3cc29b165.png'],
  wangkeA: ['王科长的声音', 'static/assets/9ad811ce-f066-4b59-b34f-6f4ee6ab831f.mp3'],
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
  return pairs.map(([label, url]) => {
    const isAud = String(url).endsWith('.mp3')
    return { type: isAud ? 'audio' : 'image', role: isAud ? 'reference_audio' : 'reference_image', label, url }
  })
}
function pack({ ep, code, title, imgPairs, audPairs, body }) {
  const images = imgPairs.map((x) => x[0].replace(/（1）/, '').replace('小弟', '手下').replace('市场监管', ''))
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
    ep: 16, code: '16-1G', title: '鼠标不是放这儿的',
    imgPairs: [A.lig, A.zhangyi, A.xiaozhou, A.officeG],
    audPairs: [A.ligA, A.zhangyiA],
    body: `本镜开始（接清华16-1F结束位：午休后的桂芬餐饮办公室，台式电脑+独立主机，小周已坐回自己工位假装工作，蓝色U盘已收进她小包，李桂芬桌上文件已恢复普通界面）：
李桂芬刚吃完饭推门回来，走到自己固定办公桌。张姨跟进来。小周在自己工位低头装忙，禁止开口。赵德发不在。

本镜允许：李桂芬发现鼠标位置不对；张姨紧张开口；李桂芬笑着揭穿废稿。鼠标可被挪回。不要打开黑客界面。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜3.2秒
一碰鼠标，皱眉：“我走的时候鼠标不是放这儿的。”
镜头2｜张姨｜65mm｜2.6秒
紧张：“不会有人动过电脑吧？方案不会泄露了吧？”
镜头3｜李桂芬｜50mm｜4.0秒
反而笑：“泄露就泄露吧。桌面上这份本来就是废弃的初稿，真正的方案我存在加密U盘里了。”
镜头4｜张姨｜85mm｜2.2秒
眼睛一亮：“李姐，你早有防备啊？”
镜头5｜李桂芬｜65mm｜3.0秒
“防人之心不可无。赵德发什么德行，我们又不是不知道。既然他想偷，那就给他好了。”

本镜结束：李桂芬站自己桌前。废稿文件在台式电脑上。张姨在侧。小周仍在自己工位装忙，嘴闭着。`,
  }),
  pack({
    ep: 16, code: '16-1H', title: '就这水平还敢来竞标',
    imgPairs: [A.zhao, A.xiaodi, A.officeD],
    audPairs: [A.xiaodiA, A.zhaoA],
    body: `本镜开始：德味居办公室晚上。赵德发坐老板椅。手下把一个蓝色U盘递过来。不要李桂芬、不要小周本人。

本镜允许：手下邀功；赵德发看文件嗤笑；手下再捧；赵德发把U盘扔到一边。U盘必须是蓝色，从手下手里到桌上。

分镜（台词原句）：
镜头1｜手下｜65mm｜3.6秒
“赵总，到手了！李桂分的完整竞标方案，她那边新来的实习生给拷出来的，绝对原版。”
镜头2｜赵德发｜50mm｜4.0秒
看着屏幕嗤笑：“我当是什么高明的东西呢，就这？普普通通，一点亮点都没有。就这水平还敢来竞标？”
镜头3｜手下｜85mm｜2.4秒
“就是！跟赵总您的方案比差远了！这次咱们稳赢了！”
镜头4｜赵德发｜50mm｜3.2秒
把U盘扔一边：“行了，知道她底就放心了。明天按照咱们的思路好好准备，竞标会上让她见识见识什么叫专业。”

本镜结束：赵德发靠椅背得意。蓝色U盘在桌角。手下站桌侧。`,
  }),
  pack({
    ep: 16, code: '16-1I', title: '真正的好戏留到竞标会',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：同一桂芬餐饮办公室夜晚，只剩李桂芬。小周不在。桌上是加密U盘和真正方案，不要再出现那份废稿当主文件。

本镜允许：李桂芬独自改方案；开口原句。可伸懒腰。窗外夜色。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜5.0秒
对着加密U盘里的方案：“赵德发，你以为偷到的是底牌，其实只是张废牌。真正的好戏，留到竞标会上再演。”
镜头2｜硬切加密U盘特写｜2.0秒
U盘在灯下。无字幕。
镜头3｜李桂芬｜85mm｜3.0秒（闭口）
眼神亮，看向窗外夜色。

本镜结束：李桂芬独自在夜办公室。加密U盘在桌上。废稿电脑已关。`,
  }),
  pack({
    ep: 17, code: '17-1A', title: '德味居上台·高端食堂',
    imgPairs: [A.zhao, A.host, A.bid],
    audPairs: [A.zhaoA],
    body: `本镜开始（新场，招标会大厅，主席台评委席，横幅可有“机关食堂外包项目”四字在横幅实物上，不要字幕条）：
主持人在台口。赵德发整理西装上台。李桂芬不要出画。

无参考图人物（锁脸）：评委席只作后景虚化，不要给评委台词。

本镜允许：主持人请一号；赵德发阐述。

分镜（台词原句）：
镜头1｜主持人｜50mm｜3.2秒
“下面有请一号竞标方，德味居餐饮有限公司，上台阐述方案。”
镜头2｜赵德发｜50mm｜6.0秒
自信：“各位评委领导好，我们德味居做餐饮十五年，经验丰富。如果中标，我们将引入高端食材、星级厨师，打造全县最高端的机关食堂，提供精品自助餐、定制餐服务……”
镜头3｜赵德发｜85mm｜2.0秒（闭口得意）

本镜结束：赵德发站台上。PPT华丽可有，不要可读长字幕。`,
  }),
  pack({
    ep: 17, code: '17-1B', title: '餐标一问就卡壳',
    imgPairs: [A.zhao, A.ping1, A.ping2, A.bid],
    audPairs: [A.zhaoA],
    body: `本镜开始：同一招标会提问环节。赵德发还在台上。李桂芬不要出画。

本镜允许：评委甲乙提问；赵德发支吾。额头可出汗。

分镜（台词原句）：
镜头1｜评委甲｜65mm｜3.6秒
“赵总，你方案里说全高端食材，那人均餐标控制在多少？机关食堂有餐标限制，你们怎么平衡？”
镜头2｜赵德发｜50mm｜3.0秒
一愣：“这个……餐标可以谈嘛，高端食材也有不同档次……”
镜头3｜评委乙｜65mm｜3.6秒
“机关里有不少基层职工，还有保洁、安保人员，口味偏家常，你们的高端定位能适配吗？有没有平价窗口方案？”
镜头4｜赵德发｜50mm｜3.2秒
额头冒汗：“这……可以后续调整……我们可以增设窗口……”

本镜结束：赵德发在台上发虚。评委皱眉。`,
  }),
  pack({
    ep: 17, code: '17-1C', title: '营养实惠透明贴心',
    imgPairs: [A.lig, A.host, A.bid],
    audPairs: [A.ligA],
    body: `本镜开始：同一招标会。赵德发已下台不在画里。主持人请二号。李桂芬穿简洁西装上台。

本镜允许：主持人请二号；李桂芬讲八个字核心。可放一段真实运营画面作她身后屏幕，不要字幕条。

分镜（台词原句）：
镜头1｜主持人｜50mm｜2.8秒
“下面有请二号竞标方，桂分餐饮管理有限公司，上台阐述方案。”
镜头2｜李桂芬｜50mm｜7.0秒
从容：“各位评委老师好。我们桂分餐饮做社区助餐点一年，服务过两百多位老人，零投诉、零食品安全事故。针对机关食堂，我们的方案核心是八个字：营养、实惠、透明、贴心。”
镜头3｜李桂芬｜85mm｜2.0秒（闭口）

本镜结束：李桂芬站台上。评委席后景虚化。`,
  }),
  pack({
    ep: 17, code: '17-1D', title: '方案务实·评委点头',
    imgPairs: [A.lig, A.ping1, A.ping2, A.bid],
    audPairs: [A.ligA],
    body: `本镜开始：李桂芬仍在台上提问环节。赵德发不要出画。

本镜允许：评委甲乙称赞。李桂芬可短促点头闭口。

分镜（台词原句）：
镜头1｜评委甲｜65mm｜3.6秒
“李总，你的方案很务实，考虑得也全面，特别是公益帮扶这一块，很有意义。”
镜头2｜评委乙｜65mm｜3.4秒
“成本控制做得很细，餐标也完全符合要求，落地性很强。”
镜头3｜李桂芬｜50mm｜2.4秒（闭口点头）
从容收下评价，不发明台词。

本镜结束：李桂芬在台上。评委点头。`,
  }),
  pack({
    ep: 17, code: '17-1E', title: '偷到的方案是假的',
    imgPairs: [A.zhao, A.bid],
    audPairs: [A.zhaoA],
    body: `本镜开始：台下座位。赵德发听完脸色煞白。李桂芬不要同框。

本镜允许：赵德发内心用极低气声或咬牙原意，不要字幕。手心出汗。

分镜：
镜头1｜赵德发｜50mm｜4.0秒
咬牙气声：“不可能！她的方案怎么会是这样？我拿到的明明是……”
镜头2｜赵德发｜85mm｜3.5秒
反应过来被耍，又气又急，手心全是汗，嘴可以再喘，不要新台词。
镜头3｜赵德发｜65mm｜2.5秒（闭口阴狠）
死死盯台上方向。

本镜结束：赵德发坐台下，脸色白，手心汗。`,
  }),
  pack({
    ep: 17, code: '17-1F', title: '中标单位桂分餐饮',
    imgPairs: [A.host, A.zhangyi, A.lig, A.bid],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始：下午公示。主持人拿结果上台。现场安静。赵德发不要出画。

本镜允许：主持人宣布；张姨激动；李桂芬松口气。鼓掌只做音效。禁止双人中景，张姨抓胳膊时仍切单人。

分镜（台词原句）：
镜头1｜主持人｜50mm｜4.0秒
“经过评标委员会综合打分，本次机关食堂外包项目，中标单位是——桂分餐饮管理有限公司！”
镜头2｜张姨｜65mm｜2.6秒
抓住方向：“李姐！我们中了！我们真的中了！”
镜头3｜李桂芬｜50mm｜3.0秒
松口气，嘴角笑，可短促“嗯”或闭口，不要发明长台词。

本镜结束：李桂芬在台下座位区微笑。张姨在侧。`,
  }),
  pack({
    ep: 17, code: '17-1G', title: '等等我有意见',
    imgPairs: [A.zhao, A.lig, A.bid],
    audPairs: [A.zhaoA, A.ligA],
    body: `本镜开始：同一大厅。赵德发突然站起来。李桂芬神色平静。不要双人中景。

本镜允许：赵德发喊黑幕；再煽动；李桂芬回怼。

分镜（台词原句）：
镜头1｜赵德发｜50mm｜4.4秒
突然站起大声：“等等！我有意见！我怀疑这次招标有黑幕！李桂分一个刚成立的小公司，凭什么中标？肯定是走了关系、暗箱操作！我要求纪检介入，重新核查！”
镜头2｜赵德发｜65mm｜3.6秒
“一个没学历、没背景的中年女人突然赢了专业公司，谁信是靠本事？她越励志，我越觉得有人替她铺路！”
镜头3｜李桂芬｜50mm｜3.2秒
平静：“赵总，饭可以乱吃，话不能乱讲。你说有黑幕，有证据吗？”
镜头4｜赵德发｜65mm｜2.4秒
梗脖子：“有没有黑幕，查了就知道！不敢查就是心虚！”

本镜结束：赵德发站着喊完。李桂芬仍坐着平静。`,
  }),
  pack({
    ep: 17, code: '17-1H', title: '核查合规·纳入黑名单',
    imgPairs: [A.zhao, A.lig, A.bid],
    audPairs: [A.zhaoA],
    body: `本镜开始：傍晚招标办门口/大厅。核查结束。

无参考图人物（锁脸）：纪检工作人员，中年男人，深色夹克，短发，别工作证。禁止长成赵德发或王科长。

本镜允许：纪检宣布合规；再点名批评赵德发。李桂芬只听闭口。

分镜（台词原句）：
镜头1｜纪检工作人员｜50mm｜4.4秒
“经过核查，本次招标流程合规、打分公正，所有环节都有记录可查，不存在暗箱操作。桂分餐饮中标有效。”
镜头2｜纪检工作人员｜65mm｜4.0秒
看向赵德发：“赵先生，你没有任何证据就恶意举报，扰乱招标秩序，我们会对你进行通报批评，并纳入政府采购不良行为名单。”
镜头3｜赵德发｜50mm｜2.8秒
脸色惨白，站不稳，嘴闭着。

本镜结束：赵德发惨白要逃。纪检在前。李桂芬在远处后景不要抢戏。`,
  }),
  pack({
    ep: 17, code: '17-1I', title: '没人供货就开天窗',
    imgPairs: [A.zhao, A.xiaodi, A.officeD],
    audPairs: [A.zhaoA, A.xiaodiA],
    body: `本镜开始：德味居办公室晚上。赵德发摔门回来。茶杯可砸，不要碎出新道具形状。

本镜允许：赵德发暴怒；手下问怎么办；赵德发下令断供。

分镜（台词原句）：
镜头1｜赵德发｜50mm｜4.0秒
砸杯子：“欺人太甚！李桂分这个女人，三番五次跟我作对！现在还抢了机关食堂的项目！我绝不会让她好过！”
镜头2｜手下｜65mm｜2.4秒
“赵总，那现在怎么办？她中标都成定局了。”
镜头3｜赵德发｜50mm｜5.5秒
阴狠：“中标又怎么样？没人给她供货，我看她怎么开食堂！你去联系县里那几家大的食材供应商，就说我赵德发话放这儿了，谁敢给桂分餐饮供货，就是跟我过不去。”
镜头4｜手下｜85mm｜1.8秒
“好嘞赵总，我这就去联系！”

本镜结束：赵德发站窗边。手下要出门。杯子已砸在桌上。`,
  }),
  pack({
    ep: 18, code: '18-1A', title: '桂分餐饮吃死人了',
    imgPairs: [A.lig, A.zhangyi, A.plaza],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始（新场，周年庆广场试吃区白天）：
十几个男人冲进试吃区掀翻餐盘。李桂芬在。张姨在。

无参考图人物（锁脸）：领头人，三十多岁男人，短袖，捂肚子。禁止长成赵德发。

本镜允许：领头人喊；张姨喊保安；李桂芬让演完。

分镜（台词原句）：
镜头1｜领头人｜50mm｜3.2秒
捂肚倒地：“桂分餐饮吃死人了！我兄弟都送医院了！”
镜头2｜张姨｜65mm｜2.2秒
“他们故意的！我叫保安！”
镜头3｜李桂芬｜50mm｜3.0秒
“别拦。让他们演完，镜头都开着。”

本镜结束：餐盘掀翻。领头人捂肚。李桂芬没跪。张姨在侧。`,
  }),
  pack({
    ep: 18, code: '18-1B', title: '第一段录像只是开胃菜',
    imgPairs: [A.lig, A.plaza],
    audPairs: [A.ligA],
    body: `本镜开始：同一广场。李桂芬先关试吃区。领头人同一张脸。赵德发可在人群后但不给双人中景。

本镜允许：领头人要一百万；李桂芬回怼。

分镜（台词原句）：
镜头1｜领头人｜50mm｜3.0秒
“现在赔一百万，我们还能删视频！”
镜头2｜李桂芬｜50mm｜3.4秒
“别急，第一段录像只是开胃菜。”
镜头3｜李桂芬｜65mm｜3.6秒
拿话筒：“今天的餐还没开封，你们吃的是空气？”

本镜结束：李桂芬拿话筒。试吃区已关。领头人还在。`,
  }),
  pack({
    ep: 18, code: '18-1C', title: '大屏录像·就是这个姓赵的',
    imgPairs: [A.zhao, A.plaza],
    audPairs: [A.zhaoA],
    body: `本镜开始：广场大屏播放停车场录像：赵德发发现金、分台词卡。赵德发在人群后。

无参考图人物（锁脸）：老人，七十岁短发布衫，不要长成王老太。

本镜允许：老人指认；赵德发可闭口阴。大屏画面不要烧出可读字幕。

分镜（台词原句）：
镜头1｜老人｜65mm｜3.2秒
“就是这个姓赵的！上回也来害助餐点！”
镜头2｜赵德发｜50mm｜3.0秒（闭口）
人群后表情崩，想退。
镜头3｜硬切大屏倒计时画面｜2.0秒
只见赵德发发钱动作，不要字幕。

本镜结束：赵德发在人群后暴露。大屏还亮。`,
  }),
  pack({
    ep: 18, code: '18-1D', title: '我只收了五百',
    imgPairs: [A.plaza, A.jing, A.zhao],
    audPairs: [A.zhaoA],
    body: `本镜开始（广场白天）：
领头人被当场拦住。赵德发在另一侧。民警在。不要双人中景。

无参考图人物（锁脸，与18-1A同一人）：领头人，三十多岁男人，短袖，短发，普通路人脸。禁止长成赵德发。禁止长成民警。禁止使用赵德发参考图。

本镜允许：领头人招供；赵德发嘴硬；民警开口带走。全程开口，不许闭口。

分镜：
镜头1｜领头人（不是赵德发）｜50mm｜5.0秒
对着说：“我只收了五百！都是赵德发叫我们来的！台词卡也是他发的！”
镜头2｜赵德发｜50mm｜5.4秒
对着说：“我花钱请人说几句话怎么了？现在谁不做舆论？她经不起质疑，只能说明她心虚！”
镜头3｜民警｜50mm｜4.6秒
对着说：“先把人带离现场，事情问清楚再说。”

本镜结束：领头人还是那张群众脸。赵德发在侧。民警在。`,
  }),
  pack({
    ep: 18, code: '18-1E', title: '你等着我还有最后一招',
    imgPairs: [A.lig, A.zhao, A.jing, A.plaza],
    audPairs: [A.ligA, A.zhaoA],
    body: `本镜开始：赵德发转身要跑，被拦住。李桂芬在前。民警在。

无参考图：农户中年男人草帽，只堵人不说话。

本镜允许：李桂芬嘲；赵德发被带走前回头。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜3.4秒
“赵老板，你一次次送我流量，我都不知道怎么谢你。”
镜头2｜赵德发｜50mm｜3.0秒
被带走前回头：“你等着，我还有最后一招！”
镜头3｜民警｜85mm｜2.0秒（闭口押人）

本镜结束：赵德发被带走回头。李桂芬站广场。`,
  }),
  pack({
    ep: 19, code: '19-1A', title: '退单两百多份',
    imgPairs: [A.zhangyi, A.lig, A.shop],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始（新场，桂芬卤味实体店早上，店内空）：
手机里“多人中毒”短视频声可作画外，不要字幕。

无参考图：水军主播男，耳机，只给画外或单人手机画面。禁止长成赵德发。

本镜允许：水军主播画外/单人；张姨报退单；李桂芬看病历。

分镜（台词原句）：
镜头1｜水军主播｜65mm｜3.6秒
“先别管真假，食品的事宁可信其有！她要真清白，怎么偏偏有人中毒？苍蝇不叮无缝的蛋！”
镜头2｜张姨｜50mm｜2.8秒
“退单两百多份，今天一锅也卖不掉！”
镜头3｜李桂芬｜50mm｜3.2秒
放大病历，闭口看，可短促：“假的越多，证据越多。”之外不要新词。

本镜结束：店空。李桂芬拿病历打印件。张姨急。`,
  }),
  pack({
    ep: 19, code: '19-1B', title: '关门就说畏罪潜逃',
    imgPairs: [A.zhangyi, A.lig, A.shop],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始：同一空店。张姨动摇。李桂芬不关。

分镜（台词原句）：
镜头1｜张姨｜50mm｜2.6秒
“要不先关门避一避？”
镜头2｜李桂芬｜50mm｜3.6秒
“今天关门，明天他们就敢说我畏罪潜逃。”
镜头3｜李桂芬｜65mm｜3.0秒
对记者方向（记者可不出镜）：“他要几次，我就查几次。”

本镜结束：店门仍开。李桂芬不退。`,
  }),
  pack({
    ep: 19, code: '19-1C', title: '怕问题才藏',
    imgPairs: [A.lig, A.wangke, A.shop],
    audPairs: [A.ligA, A.wangkeA],
    body: `本镜开始：后厨/店内开门接受检查。王科长作为监管抽检在场，必须出声。

无参考图：女记者短发，胸前话筒，禁止长成苏婉清。

本镜允许：记者问；李桂芬答；监管宣布合格。

分镜（台词原句）：
镜头1｜记者｜65mm｜2.4秒
“你不怕我们真挑出问题？”
镜头2｜李桂芬｜50mm｜3.4秒
“怕问题才藏，怕害人才公开。今天谁都可以查。”
镜头3｜王科长｜50mm｜2.6秒
“随机样品全部合格。”

本镜结束：门全开。样品合格。王科长在。李桂芬在。`,
  }),
  pack({
    ep: 19, code: '19-1D', title: '你让我配合造谣',
    imgPairs: [A.zhao, A.officeD],
    audPairs: [A.zhaoA],
    body: `本镜开始：德味居包间/办公室。赵德发推红包。

无参考图：男记者，同上一镜女记者不是同一人；本镜男记者西装。锁脸。

本镜允许：赵德发塞红包开口可短；记者亮录音；赵德发抢手机。

分镜：
镜头1｜赵德发｜50mm｜3.0秒
推红包，压声：“检测结果压一压。”
镜头2｜记者｜65mm｜3.0秒
亮出录音笔：“赵老板，你让我配合造谣？”
镜头3｜赵德发｜50mm｜3.0秒
抢手机，慌，不要新长台词。

本镜结束：红包在桌上。记者录音笔亮着。赵德发伸手抢。`,
  }),
  pack({
    ep: 19, code: '19-1E', title: '我偏把每扇门都打开',
    imgPairs: [A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始：傍晚店内，订单声接连响起。官方报告不要做成字幕条，可作纸质文件。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜4.0秒
“有人想让我闭门，我偏把每扇门都打开。”
镜头2｜硬切手里报告｜2.0秒
纸质合格报告。无字幕。
镜头3｜李桂芬｜85mm｜2.4秒（闭口）
店门仍开。

本镜结束：店门开。订单声。李桂芬在门口内侧。`,
  }),
  pack({
    ep: 19, code: '19-1F', title: '三道黑影翻过后墙',
    imgPairs: [A.zhao, A.wanglao, A.mei, A.kitchen],
    audPairs: [A.zhaoA],
    body: `本镜开始（卡点，夜，卤味店后墙外）：
三道黑影翻墙。赵德发、王老太、张美玲。其中一人掏出白色药粉袋。先不要进门倒药。禁止字幕。

本镜允许：只给翻墙和掏药袋动作。三人可闭口。白色药袋必须出现。

分镜：
镜头1｜赵德发｜50mm｜3.0秒（闭口翻墙）
镜头2｜王老太｜65mm｜2.6秒（闭口跟着）
镜头3｜张美玲｜65mm｜2.6秒（闭口）
镜头4｜硬切白色药粉袋｜2.8秒
一人从怀里掏出。无字幕。

本镜结束：三人已翻过后墙内侧。白色药袋在手里。门还没进后厨倒锅。`,
  }),
  pack({
    ep: 20, code: '20-1A', title: '真不会死人吧',
    imgPairs: [A.zhao, A.wanglao, A.mei, A.kitchen],
    audPairs: [A.wanglaoA, A.zhaoA, A.meiA],
    body: `本镜开始（接19-1F，后门外侧/后厨门外）：
三人还没倒药。王老太盯药袋。

本镜允许：王老太问；再自我开脱；赵德发答；张美玲说监控黑了。

分镜（台词原句）：
镜头1｜王老太｜50mm｜3.2秒
盯药袋：“真不会死人吧？我只想让她关门！”
镜头2｜王老太｜65mm｜4.0秒
“我这么大年纪，做什么不都是被她逼的？她早把钱分给家里，我能走到这一步吗？说到底是她太绝情！”
镜头3｜赵德发｜50mm｜2.6秒
“不出人命，她怎么翻不了身？”
镜头4｜张美玲｜65mm｜2.6秒
“监控都黑了，她不可能知道。”

本镜结束：三人在后门。药袋未倒。`,
  }),
  pack({
    ep: 20, code: '20-1B', title: '都是他逼我的',
    imgPairs: [A.wanglao, A.zhao, A.jing, A.kitchen],
    audPairs: [A.wanglaoA, A.zhaoA],
    body: `本镜开始：灯突然亮。王老太把药包塞给赵德发。民警将到未完全按住。

本镜允许：王老太甩锅；赵德发反咬。

分镜（台词原句）：
镜头1｜王老太｜50mm｜3.0秒
把药包塞过去：“都是他逼我的！”
镜头2｜赵德发｜50mm｜3.0秒
“老太婆，主意明明是你出的！”
镜头3｜民警｜65mm｜2.0秒（闭口上前）

本镜结束：药包到赵德发手里。灯亮。三人开始互咬。`,
  }),
  pack({
    ep: 20, code: '20-1C', title: '到了这一步还装好人',
    imgPairs: [A.zhao, A.mei, A.kitchen],
    audPairs: [A.zhaoA, A.meiA],
    body: `本镜开始：后厨卤汤锅。赵德发撬盖，把药袋递给张美玲。粉末将落未落。

本镜允许：张美玲拒倒；赵德发抢过。不要真的粉尘满锅特效过大。

分镜（台词原句）：
镜头1｜张美玲｜50mm｜3.0秒
“这锅明天给老人吃……我不倒。”
镜头2｜赵德发｜50mm｜3.2秒
抢过：“到了这一步还装好人？”
镜头3｜硬切药袋倾斜｜2.4秒
将落。无字幕。

本镜结束：药袋在赵德发手里倾斜。锅盖已开。张美玲退开。`,
  }),
  pack({
    ep: 20, code: '20-1D', title: '我等你们很久了',
    imgPairs: [A.lig, A.wanglao, A.jing, A.kitchen],
    audPairs: [A.ligA, A.wanglaoA],
    body: `本镜开始：灯光全亮，卷帘门轰然落下。李桂芬出现。安保/民警在。

本镜允许：李桂芬开口；王老太求；李桂芬再拒；民警宣布带走。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜2.4秒
“我等你们很久了。”
镜头2｜王老太｜65mm｜2.4秒
“桂分！妈一时糊涂！”
镜头3｜李桂芬｜50mm｜3.6秒
“你砸锅我能重买；你要毒老人，我绝不讲情。”
镜头4｜民警｜50mm｜3.0秒
“涉嫌投放危险物质，全部带走！”

本镜结束：药粉被封存。三人要被带走。李桂芬不讲情。`,
  }),
  pack({
    ep: 20, code: '20-1E', title: '主意不是我先提的',
    imgPairs: [A.zhao, A.jing],
    audPairs: [A.zhaoA],
    body: `本镜开始（新场，审讯室夜，硬切）：
赵德发被按在桌后。民警在对面。不要李桂芬。

无参考图场景：普通派出所审讯室，白墙，木桌。

本镜允许：赵德发拍桌。

分镜（台词原句）：
镜头1｜赵德发｜50mm｜3.6秒
拍桌：“主意不是我先提的！”
镜头2｜民警｜65mm｜2.4秒（闭口盯他）
镜头3｜赵德发｜85mm｜3.0秒
喘，嘴闭，眼神崩。

本镜结束：赵德发拍完桌。审讯室灯白。`,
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

if (shots.length !== 28) {
  log(`WARN shot count ${shots.length} expected 28`)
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

log(`batch4 start count=${shots.length} ${shots[0].code}..${shots.at(-1).code} resume after 清华16-1F`)
log('wait 120s before first 16-1G')
await sleep(INTERVAL_MS)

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
log('batch4 done')
