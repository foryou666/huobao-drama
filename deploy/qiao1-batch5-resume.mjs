import 'dotenv/config'
import fs from 'fs'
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
  zhao: ['赵德发', 'static/assets/cc0693b9-bf24-4d5a-8999-9ad9efe27e53.png'],
  zhaoA: ['赵德发的声音', 'static/assets/db0b094f-d834-4ba7-afab-ee665dff9aa2.mp3'],
  wanglao: ['王老太', 'static/assets/a460b383-d5f5-491b-9a68-80af850ea373.png'],
  wanglaoA: ['王老太的声音', 'static/assets/71fb9dc5-1912-4077-8658-dddb9cea860c.mp3'],
  mei: ['张美玲', 'static/assets/7e724330-cf1b-4c7a-b8dc-3ca107d97e14.png'],
  meiA: ['张美玲的声音', 'static/assets/49b07fce-23ff-47e7-a992-ab00f5080979.mp3'],
  jianguo: ['张建国', 'static/assets/16079e36-9b77-43b6-9aeb-bb795ffb5432.png'],
  jianguoA: ['张建国的声音', 'static/assets/5014c4d4-39b9-49d2-8a58-4620fa31ad6b.mp3'],
  wei: ['张薇', 'static/assets/7fa5d57d-09f0-4328-a073-48336712bff5.png'],
  su: ['苏婉清', 'static/assets/cd59a7d5-3094-413e-9638-fbe8c6dc6c29.png'],
  suA: ['苏婉晴的声音', 'static/assets/cc2da899-b215-4900-a130-f8cc47d45a76.mp3'],
  jing: ['民警', 'static/uploads/cc526d6c-9229-420e-8063-160ace1880ea.png'],
  officeG: ['桂芬餐饮办公室', 'static/assets/f5bce366-a3f9-46a1-8307-723acebab465.png'],
  shop: ['桂芬卤味实体店', 'static/assets/c285f5e6-a12a-4179-8045-befb75b7ff46.png'],
  kitchen: ['卤味后厨', 'static/assets/50c5802e-4d7e-4457-ba09-cca764bc0991.png'],
  court: ['法庭审判区', 'static/assets/01e0dabd-040c-4d60-82bf-440f91897714.png'],
  police: ['派出所调解室与审讯区', 'static/assets/04ebb56b-4d32-4dd9-b37a-e8fe9ab2dc8c.png'],
  deji: ['德记卤味店', 'static/assets/d4cb4a2b-00f6-4ffe-ae5e-a4fb1fedec8a.png'],
  officeD: ['德味居办公室', 'static/assets/f6a26647-1457-4e19-a0bb-c526b088674a.png'],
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

const allShots = [
  pack({
    ep: 21, code: '21-1A', title: '药是张美玲拿的',
    imgPairs: [A.zhao, A.mei, A.jing, A.police],
    audPairs: [A.zhaoA, A.meiA],
    body: `本镜开始（接20-1E，同一派出所审讯室白灯木桌，赵德发刚拍完桌）：
三人分开审讯，不要三块分屏同框。先赵德发，再切张美玲。王老太本镜不出画。

本镜允许：赵德发甩锅；张美玲反咬。民警只听闭口。

分镜（台词原句）：
镜头1｜赵德发｜50mm｜3.2秒
“药是张美玲拿的！”
镜头2｜张美玲｜50mm｜3.4秒
“钱和渠道都是赵德发的！”
镜头3｜民警｜65mm｜2.4秒（闭口）
把材料往桌上一放。

本镜结束：张美玲还在座位上。赵德发不在同框。审讯室灯白。`,
  }),
  pack({
    ep: 21, code: '21-1B', title: '我什么都不知道',
    imgPairs: [A.wanglao, A.jing, A.police],
    audPairs: [A.wanglaoA],
    body: `本镜开始：隔壁审讯室。王老太。民警在。不要赵德发张美玲。

本镜允许：王老太先装不知道；再讲糊涂不孝。

分镜（台词原句）：
镜头1｜王老太｜50mm｜2.6秒
“我什么都不知道！”
镜头2｜王老太｜50mm｜5.2秒
“老人犯错叫糊涂，晚辈不原谅才叫不孝！我都认错了她还追究，这不是讲法律，是要逼死亲婆婆！”
镜头3｜民警｜85mm｜2.0秒（闭口）

本镜结束：王老太还在喊。民警不接话。`,
  }),
  pack({
    ep: 21, code: '21-1C', title: '不出人命她怎么翻不了身',
    imgPairs: [A.zhao, A.jing, A.police],
    audPairs: [A.zhaoA],
    body: `本镜开始：赵德发审讯室。他坚持只是陪着去看看。

无参考图：民警播放手机录音，不要字幕条，只出原声音效。

本镜允许：赵德发辩；民警播录音原句。赵德发脸色惨白。

分镜：
镜头1｜赵德发｜50mm｜3.4秒
“我没亲手倒药，我就是陪着去看看。”
镜头2｜民警｜65mm｜3.2秒
举起手机播放，录音里是赵德发原声：“不出人命，她怎么翻不了身？”
镜头3｜赵德发｜50mm｜3.0秒
脸色瞬间惨白，嘴闭着。

本镜结束：录音已放完。赵德发惨白。`,
  }),
  pack({
    ep: 21, code: '21-1D', title: '你每喊一声妈',
    imgPairs: [A.lig, A.wanglao, A.police],
    audPairs: [A.wanglaoA, A.ligA],
    body: `本镜开始：会见室玻璃窗。王老太隔着玻璃先骂后求。李桂芬在对面。禁止双人中景，正反打单人。

本镜允许：王老太威胁；李桂芬回怼。

分镜（台词原句）：
镜头1｜王老太｜50mm｜3.0秒
隔玻璃喊，先骂后求，可落到：“救救我！”前半不要发明新词，用哭喊即可。
镜头2｜李桂芬｜50mm｜4.0秒
“你每喊一声“妈”，我就想起你骂我的每一句。”
镜头3｜王老太｜85mm｜2.4秒
见不松口，梗着。

本镜结束：玻璃两边分开。李桂芬不松口。`,
  }),
  pack({
    ep: 21, code: '21-1E', title: '证据闭环依法追责',
    imgPairs: [A.lig, A.su, A.officeG],
    audPairs: [A.suA, A.ligA],
    body: `本镜开始（新场，桂芬餐饮办公室白天）：
苏婉清在。李桂芬在。

无参考图人物（锁脸）：法务，三十多岁男人，白衬衫，文件夹。禁止长成赵德发或张建国。

本镜允许：法务汇报；苏婉清请律师；李桂芬依法追责。

分镜（台词原句）：
镜头1｜法务｜50mm｜3.6秒
“断供、碰瓷、造谣、投毒证据闭环，十七家供应商也起诉追债。”
镜头2｜苏婉清｜65mm｜2.4秒
“妈请最好的律师。”
镜头3｜李桂芬｜50mm｜3.6秒
“依法追责。我不要特权，我要以后没人敢拿食品安全报复。”

本镜结束：李桂芬站办公桌后。苏婉清在侧。文件夹在桌上。`,
  }),
  pack({
    ep: 21, code: '21-1F', title: '我照顾过你二十年',
    imgPairs: [A.wanglao, A.lig, A.police],
    audPairs: [A.wanglaoA, A.ligA],
    body: `本镜开始：会见室。王老太再求。李桂芬答。

分镜（台词原句）：
镜头1｜王老太｜50mm｜3.0秒
“我照顾过你二十年，救救我！”
镜头2｜李桂芬｜50mm｜4.6秒
“是我照顾你二十年。你病八年，我端了八年屎尿。你把善当成了怕。”
镜头3｜王老太｜85mm｜2.0秒
哑住。

本镜结束：李桂芬起身要走。王老太还坐着。`,
  }),
  pack({
    ep: 21, code: '21-1G', title: '我有关键证据',
    imgPairs: [A.jianguo, A.lig, A.shop],
    audPairs: [A.jianguoA],
    body: `本镜开始（卡点，店门外白天）：
张建国拄拐拦路。李桂芬刚出来。不要王老太。

本镜允许：张建国开口。李桂芬只听闭口。

分镜（台词原句）：
镜头1｜张建国｜50mm｜4.0秒
拄拐拦住：“我有关键证据，但你得答应一个条件。”
镜头2｜李桂芬｜65mm｜2.6秒（闭口冷）
镜头3｜张建国｜85mm｜2.4秒
手里晃着旧手机。

本镜结束：张建国拦在门口。李桂芬停步。拐杖在他手里。`,
  }),
  pack({
    ep: 22, code: '22-1A', title: '你复婚我就交',
    imgPairs: [A.jianguo, A.lig],
    audPairs: [A.jianguoA, A.ligA],
    body: `本镜开始（接21-1G，检察院门外或街道白天，随机真实机关门口，不要大广场全景）：
张建国晃手机。李桂芬按下自己手机录音。

本镜允许：张建国要挟；李桂芬反问。

分镜（台词原句）：
镜头1｜张建国｜50mm｜3.4秒
晃手机：“我有他们的语音。你复婚，我就交。”
镜头2｜李桂芬｜50mm｜4.0秒
按下录音：“拿证据换婚姻，跟拿拆迁款逼我净身出户，有区别？”
镜头3｜张建国｜65mm｜2.4秒
急了。

本镜结束：李桂芬手机还在录。张建国举着他的手机。`,
  }),
  pack({
    ep: 22, code: '22-1B', title: '不叫完整叫烂透',
    imgPairs: [A.jianguo, A.lig],
    audPairs: [A.jianguoA, A.ligA],
    body: `本镜开始：同一门口。张建国道德绑架。

分镜（台词原句）：
镜头1｜张建国｜50mm｜2.4秒
“女儿需要完整的家！”
镜头2｜张建国｜50mm｜4.4秒
“你拒绝复婚，就是拿自己的情绪毁孩子一辈子。一个母亲只顾自己痛快，算什么好母亲？”
镜头3｜李桂芬｜50mm｜3.4秒
“会勒索的爸、会投毒的奶奶，不叫完整，叫烂透。”

本镜结束：李桂芬不让步。张建国愣。`,
  }),
  pack({
    ep: 22, code: '22-1C', title: '你是来卖你亲妈',
    imgPairs: [A.jianguo, A.lig],
    audPairs: [A.jianguoA, A.ligA],
    body: `本镜开始：张建国狮子大开口。

分镜（台词原句）：
镜头1｜张建国｜50mm｜3.6秒
“复婚，再给我一间店，我保证他们坐牢。”
镜头2｜李桂芬｜50mm｜3.2秒
“你不是来帮我，你是来卖你亲妈。”
镜头3｜张建国｜85mm｜2.4秒
脸色变。

本镜结束：条件被拒。手机还在他手里。`,
  }),
  pack({
    ep: 22, code: '22-1D', title: '隐匿证据可能承担责任',
    imgPairs: [A.jianguo, A.lig, A.police],
    audPairs: [A.jianguoA],
    body: `本镜开始（接待室）：
检察官当面告知。张建国腿软交手机。

无参考图人物（锁脸）：女检察官，四十岁，深色制服，盘发。禁止长成苏婉清或李桂芬。

本镜允许：检察官说；张建国交手机。李桂芬可闭口看。

分镜（台词原句）：
镜头1｜检察官｜50mm｜3.0秒
“隐匿证据可能承担责任。”
镜头2｜张建国｜50mm｜3.2秒
脸色发白，交出手机。
镜头3｜李桂芬｜65mm｜2.8秒（闭口）
把离婚证和旧账本放下。无新台词。

本镜结束：手机在检察官手里。张建国腿软。`,
  }),
  pack({
    ep: 22, code: '22-1E', title: '受害者将是数百名老人',
    imgPairs: [A.court, A.mei],
    audPairs: [A.meiA],
    body: `本镜开始（新场，法庭审判区）：
大屏可有监控画面，不要字幕条。

无参考图：公诉人，四十岁男人，检察制服。审判长后景虚化。

本镜允许：公诉人陈述；张美玲辩。

分镜（台词原句）：
镜头1｜公诉人｜50mm｜3.6秒
“若非及时制止，受害者将是数百名老人。”
镜头2｜张美玲｜50mm｜2.6秒
“我最后没敢倒！”
镜头3｜公诉人｜65mm｜3.2秒
“未遂是因为被抓，不是因为你回头。”

本镜结束：张美玲在被告席。法庭在。`,
  }),
  pack({
    ep: 22, code: '22-1F', title: '全体起立现在宣判',
    imgPairs: [A.court, A.zhao],
    audPairs: [A.zhaoA],
    body: `本镜开始：同一法庭。赵德发还在否认后被三段录音打脸，本镜落到宣判口令。

无参考图：审判长，六十岁男人，法袍。锁脸全片同一人。

本镜允许：审判长口令。赵德发只听闭口。

分镜（台词原句）：
镜头1｜审判长｜50mm｜3.6秒
举起法槌：“全体起立，现在宣判。”
镜头2｜赵德发｜65mm｜3.0秒（闭口）
站起，牙咬紧。
镜头3｜硬切法槌｜2.0秒
槌未落下或刚要落。无字幕。

本镜结束：全体起立。槌在审判长手里。`,
  }),
  pack({
    ep: 23, code: '23-1A', title: '法槌落下',
    imgPairs: [A.court, A.zhao, A.mei, A.wanglao],
    audPairs: [],
    body: `本镜开始：法槌落下。三人在被告席分别单人切。不要宣读长罪名字幕。

无参考图：审判长同一张脸。只作法槌动作和口型，不要发明数字台词；可用短促“宣判如下”后切走，不要念完长名单。

分镜：
镜头1｜硬切法槌落下｜2.0秒
镜头2｜赵德发｜50mm｜3.0秒（闭口）
笑容消失。
镜头3｜张美玲｜85mm｜2.4秒（闭口）
镜头4｜王老太｜85mm｜2.4秒（闭口）

本镜结束：槌已落。三人还在席上。`,
  }),
  pack({
    ep: 23, code: '23-1B', title: '一个卖卤味的凭什么赢我',
    imgPairs: [A.zhao, A.lig, A.court],
    audPairs: [A.zhaoA, A.ligA],
    body: `本镜开始：宣判后赵德发还嘴硬。李桂芬在旁听席。

分镜（台词原句）：
镜头1｜赵德发｜50mm｜3.2秒
“我不服！一个卖卤味的凭什么赢我！”
镜头2｜赵德发｜50mm｜5.0秒
“她不就是会在镜头前装可怜吗？网友就吃苦命女人这一套！我输的不是良心，是她更会卖惨！”
镜头3｜李桂芬｜50mm｜3.4秒
“我赢你，不是因为我卖得好，是因为我不害人。”

本镜结束：李桂芬说完。赵德发还站着。`,
  }),
  pack({
    ep: 23, code: '23-1C', title: '以后每一口饭我都守好',
    imgPairs: [A.lig, A.court],
    audPairs: [A.ligA],
    body: `本镜开始：旁听席老人握住桂芬的手——只切李桂芬单人，老人手入画即可。

无参考图：老人同一之前广场老人或新的七十岁短发，不要长成王老太。

分镜（台词原句）：
镜头1｜老人｜65mm｜3.0秒
“这回我们能放心吃饭了。”
镜头2｜李桂芬｜50mm｜3.6秒
“以后每一口饭，我都给你们守好。”
镜头3｜李桂芬｜85mm｜2.4秒（闭口）

本镜结束：李桂芬在旁听席。老人手还在。`,
  }),
  pack({
    ep: 23, code: '23-1D', title: '德味居招牌被摘',
    imgPairs: [A.jianguo, A.deji],
    audPairs: [A.jianguoA],
    body: `本镜开始（新场，德记/德味居门店外白天）：
门口贴了停业告示，有人在卸招牌。张建国冲。不要封条红章、不要制服、不要手铐。

无参考图：男工作人员便装马甲；供应商中年男人。锁脸。

本镜允许：张建国喊；工作人员答；供应商补刀。

分镜：
镜头1｜张建国｜50mm｜3.0秒
“这是我妈留给我的房子，凭什么停业？”
镜头2｜工作人员｜65mm｜3.0秒
“债务和赔偿还没结清，先按流程停业。”
镜头3｜供应商｜65mm｜3.4秒
“当初赶桂分走时，你们可没想过她什么都没了。”

本镜结束：停业告示在门上。张建国还站门口。招牌在卸。`,
  }),
  pack({
    ep: 23, code: '23-1E', title: '张建国瘫坐台阶',
    imgPairs: [A.jianguo, A.deji],
    audPairs: [A.jianguoA],
    body: `本镜开始：张建国求收留失败后瘫坐台阶。顾客从他身边过，不要多人中景，只切他和过路单人脚。

无参考图：张薇电话画外女声，不要出张薇本人。

本镜允许：张建国求；电话冷打断。可短。

分镜：
镜头1｜张建国｜50mm｜3.4秒
冲着空处求：“桂分，你收留我……”不要加新条件。
镜头2｜硬切手机｜2.0秒
听筒里女声冷冷：“别去找她。”不要字幕。
镜头3｜张建国｜50mm｜3.6秒（闭口）
瘫坐台阶。

本镜结束：张建国坐台阶。停业告示在门上。`,
  }),
  pack({
    ep: 23, code: '23-1F', title: '张薇抓起背包冲车站',
    imgPairs: [A.wei],
    audPairs: [],
    body: `本镜开始（卡点，外地出租屋）：
张薇刷到新闻，抓背包冲向门口。无参考图场景：廉价单间，手机屏幕不要可读长文案。

本镜允许：张薇可短促呼吸/哭，禁止发明长台词。可说“妈……”一声。

分镜：
镜头1｜张薇｜50mm｜4.0秒
看手机新闻，眼泪下来。
镜头2｜张薇｜65mm｜3.0秒
抓起背包。
镜头3｜张薇｜50mm｜3.0秒
冲向房门。

本镜结束：门开，人要出门。背包在肩上。`,
  }),
  pack({
    ep: 24, code: '24-1A', title: '妈对不起',
    imgPairs: [A.wei, A.lig, A.shop],
    audPairs: [A.ligA],
    body: `本镜开始（新场，桂芬卤味实体店打烊后夜晚）：
张薇进门跪下。李桂芬在。

本镜允许：张薇道歉；李桂芬扶她说话。禁止双人中景。

分镜（台词原句）：
镜头1｜张薇｜50mm｜4.0秒
跪下：“妈，对不起。我以前信奶奶，说你为了钱不要家。”
镜头2｜李桂芬｜50mm｜4.2秒
扶的方向：“一句对不起换不回那一晚。要留下，用日子证明。”
镜头3｜张薇｜85mm｜2.0秒
低头。

本镜结束：张薇还跪着。店已打烊。李桂芬站她前方。`,
  }),
  pack({
    ep: 24, code: '24-1B', title: '连地都扫不净管谁',
    imgPairs: [A.wei, A.lig, A.kitchen],
    audPairs: [A.ligA],
    body: `本镜开始：后厨凌晨。李桂芬递围裙和扫帚。张薇以为学管理。

分镜（台词原句）：
镜头1｜张薇｜50mm｜2.6秒
“不是让我学管理吗？”
镜头2｜李桂芬｜50mm｜3.6秒
“连地都扫不净，管谁？工资跟新人一样。”
镜头3｜张薇｜65mm｜2.8秒（闭口接扫帚）

本镜结束：扫帚在张薇手里。围裙未完全穿好。李桂芬转身。`,
  }),
  pack({
    ep: 24, code: '24-1C', title: '你妈最难的时候你在哪儿',
    imgPairs: [A.wei, A.shop],
    audPairs: [],
    body: `本镜开始：门店白天。张薇擦地。

无参考图：老顾客中年妇女。锁脸。禁止长成张姨。

本镜允许：顾客质问。张薇无言擦地。

分镜：
镜头1｜老顾客｜65mm｜3.6秒
“你妈最难的时候，你在哪儿？”
镜头2｜张薇｜50mm｜4.0秒
无言以对，低头继续擦地，不要发明台词。
镜头3｜硬切拖布｜2.0秒

本镜结束：张薇仍在擦地。顾客已走过。`,
  }),
  pack({
    ep: 24, code: '24-1D', title: '正因为是亲女儿',
    imgPairs: [A.zhangyi, A.lig, A.kitchen],
    audPairs: [A.zhangyiA, A.ligA],
    body: `本镜开始：后厨。张姨求情。张薇可在后景虚化不要抢戏。

分镜（台词原句）：
镜头1｜张姨｜50mm｜2.8秒
“亲女儿，差不多得了。”
镜头2｜李桂芬｜50mm｜3.4秒
“正因为是亲女儿，才不能靠关系。”
镜头3｜张姨｜85mm｜2.0秒（闭口）

本镜结束：李桂芬不松。张姨闭嘴。`,
  }),
  pack({
    ep: 24, code: '24-1E', title: '十元零钱追出两条街',
    imgPairs: [A.wei, A.shop],
    audPairs: [],
    body: `本镜开始：一个月后，张薇追零钱跑。不要全景街道，只切她跑和停。

本镜允许：张薇喘气，可短促“您的十块！”不要长台词。员工鼓掌只做音效。

分镜：
镜头1｜张薇｜50mm｜4.0秒
跑着追上：“您的十块！”
镜头2｜张薇｜65mm｜3.0秒
把钱递出，喘。
镜头3｜张薇｜85mm｜2.4秒（闭口）
第一次被认可，眼红。

本镜结束：零钱已交还。张薇在店门口喘。`,
  }),
  pack({
    ep: 24, code: '24-1F', title: '福康苑要做养老餐',
    imgPairs: [A.su, A.lig, A.shop],
    audPairs: [A.suA],
    body: `本镜开始：店内。苏婉清递方案。李桂芬接。

分镜（台词原句）：
镜头1｜苏婉清｜50mm｜3.6秒
递文件：“福康苑要做养老餐，希望你们参与。”
镜头2｜李桂芬｜65mm｜3.0秒（闭口看方案）
镜头3｜苏婉清｜85mm｜2.4秒（闭口）

本镜结束：方案在李桂芬手里。苏婉清在侧。`,
  }),
  pack({
    ep: 24, code: '24-1G', title: '让卖卤味的管养老餐',
    imgPairs: [A.su, A.officeG],
    audPairs: [],
    body: `本镜开始（卡点，董事会会议室，随机真实公司会议室，不要豪华宫殿）：
有人摔方案。苏婉清在场可听。李桂芬本镜可不出。

无参考图人物（锁脸）：周副总，五十岁男人，西装，油头。禁止长成赵德发。全片同一张脸。

本镜允许：周副总嘲讽。

分镜（台词原句）：
镜头1｜周副总｜50mm｜3.0秒
摔方案：“让卖卤味的管养老餐？她配吗？”
镜头2｜周副总｜50mm｜5.5秒
“别一听励志女性就感动。中年离婚、摆摊翻身，这套故事网上最值钱。董事会不是直播间，眼泪换不来能力！”
镜头3｜苏婉清｜85mm｜2.0秒（闭口忍）

本镜结束：方案摔在桌上。周副总站着。苏婉清忍着没开口。`,
  }),
  pack({
    ep: 25, code: '25-1A', title: '平价养老餐十家有九家亏',
    imgPairs: [A.su, A.lig, A.officeG],
    audPairs: [],
    body: `本镜开始（接24-1G，福康苑会议室白天，同一周副总脸）：
三份失败案例摔在桌上。李桂芬在。苏婉清在。禁止双人中景。

本镜允许：周副总继续贬。

分镜（台词原句）：
镜头1｜周副总｜50mm｜4.0秒
“平价养老餐，十家有九家亏。你会做饭，不代表你懂经营。”
镜头2｜周副总｜65mm｜3.6秒
“离开苏董，你连坐在这里的资格都没有。”
镜头3｜李桂芬｜85mm｜2.0秒（闭口听）

本镜结束：失败案例在桌上。周副总还站着。李桂芬没接话。`,
  }),
  pack({
    ep: 25, code: '25-1B', title: '先谈三百位老人今天吃什么',
    imgPairs: [A.lig, A.su, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：同一会议室。周副总攻击关系。李桂芬拦苏婉清。

本镜允许：李桂芬先回；周副总再说关系；李桂芬请苏董别替说。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜3.2秒
“那就不谈空话，先谈三百位老人今天吃什么。”
镜头2｜周副总｜50mm｜4.4秒
“别把靠关系包装成女性独立。你要真独立，就该从门口排队，而不是认了董事长母亲就坐主位。”
镜头3｜李桂芬｜50mm｜2.8秒
抬手拦住苏婉清方向：“请苏董今天别替我说一句。”

本镜结束：李桂芬自己说。苏婉清闭嘴。周副总还站。`,
  }),
  pack({
    ep: 25, code: '25-1C', title: '这些数字都姓干',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：李桂芬打开投影。不要可读长字幕，数字只口头说。

分镜（台词原句）：
镜头1｜李桂芬｜50mm｜4.6秒
“食品事故零次、复购率百分之九十二、送餐一万八千份。这些数字没有一项姓苏，都姓“干”。”
镜头2｜周副总｜65mm｜2.8秒
“数据可以做，感谢信也可以买。”
镜头3｜李桂芬｜85mm｜2.4秒（闭口）
投影光打在脸上。

本镜结束：李桂芬站投影前。周副总不信。`,
  }),
  pack({
    ep: 25, code: '25-1D', title: '下雪那天她爬六层楼',
    imgPairs: [A.lig, A.officeG],
    audPairs: [A.ligA],
    body: `本镜开始：老人代表视频接通。不要多人会议全景。先切视频里老人，再切李桂芬。

无参考图：老人代表，七十岁男人，居家衣服。不要长成之前广场老人以外也可以新锁一张。

本镜允许：老人作证。李桂芬可闭口听。

分镜（台词原句）：
镜头1｜老人代表｜50mm｜3.8秒
视频里举起送餐记录：“下雪那天，是她爬六层楼把热饭送上来。”
镜头2｜李桂芬｜65mm｜3.0秒（闭口眼热）
镜头3｜硬切送餐记录纸｜2.0秒
无字幕。

本镜结束：视频还亮。李桂芬在会议室。`,
  }),
]

const KEEP = new Set(['23-1D','23-1E','23-1F','24-1A','24-1B','24-1C','24-1D','24-1E','24-1F','24-1G','25-1A','25-1B','25-1C','25-1D'])
const shots = allShots.filter((s) => KEEP.has(s.code))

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

if (shots.length !== 14) {
  log(`WARN shot count ${shots.length} expected 14`)
}

async function waitRetryDone() {
  log('waiting for retry-inplace done')
  for (let i = 0; i < 80; i++) {
    if (fs.existsSync(STOP)) return false
    const t = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : ''
    if (t.includes('retry-inplace done')) {
      const w = randomWaitMs()
      log(`retry finished, extra wait ${Math.round(w / 1000)}s`)
      await sleep(w)
      return true
    }
    await sleep(15000)
  }
  log('timeout waiting retry, continue after extra 90s')
  await sleep(90000)
  return true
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

log(`batch5-resume start count=${shots.length} ${shots[0].code}..${shots.at(-1).code}`)
const ready = await waitRetryDone()
if (!ready) {
  db.close()
  process.exit(0)
}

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
log('batch5 done')
