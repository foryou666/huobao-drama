/**
 * 《请别叫醒我》台词对稿：从分镜 prompt 抽取对白，对照必收清单。
 * 提交前调用 assertDialogueCoverage(episodeNo, shots)
 */
export const REQUIRED_LINES = {
  1: {
    // 原剧本场1（泼咖啡）——此前整场漏拍，补拍后必须覆盖
    scene1: [
      '哎呀',
      '不好意思啊，手滑了',
      '你连看都没看我一眼',
      '看了呀',
      '你先看的是你自己的袖子',
      '你先确认，你的制服没脏',
      '我这不是怕耽误您时间嘛',
      '我的袖子脏了，你不在乎',
      '你的制服脏了，你要重洗',
      '要不要给您换条毯子',
      '这样湿着，容易着凉',
    ],
  },
  2: {
    all: [
      '你在拍我',
      '我在记录服务过程',
      '我们公司要求的',
      '公司要求你记录谁的服务',
      '都有',
      '阿姨，喝点热水吗',
      '喝点吧',
      '哎呀对不起对不起',
      '没事没事，不烫',
      '阿姨您脾气真好',
      '不像有些人',
      '她刚才那句话，不是说给我听的',
      '是说给您听的',
      '她想让您觉得，是我没教养',
      '这样您就不会帮我说话',
      '我就喝口水',
      '怎么了',
      '没什么',
      '你看这张',
      '你拍这个干嘛',
      '留着干嘛',
      '她要是投诉，我就说她耽误发餐',
      '你怕什么',
      '谁还不是靠人进来的',
      '你等着',
    ],
  },
  3: {
    all: [
      '您这脾气，在家里也这样吗',
      '我就是好奇',
      '同事受得了您吗',
      '我就不出门了',
      '怎么了怎么了',
      '周晓',
      '0471',
      '什么',
      '你的工号',
      '在我面前晃了两个小时',
      '你刚才问我的每一句话',
      '都在这里',
      '你可以继续',
      '我不打断你',
      '我这本子越厚',
      '哭什么',
      '姐，她在录音',
      '从头开始录的',
      '我不知道',
      '她说过她是谁吗',
      '没说',
      '她坐哪个座位',
      // 全剧锁座：对白用 14A（原剧本 12A 已按座位锁改）
      '14A',
      '你先把她工号记住',
      '回头查一下这个人',
      '查她干嘛',
      '查清楚她是谁，才知道该怎么说',
      '擦干净',
      '一句话都别跟她说',
      '我去',
    ],
  },
  4: {
    all: [
      '苏女士',
      '我是本次航班的乘务长，周岚',
      '嗯',
      '今天的事，我替我们乘务员向您道个歉',
      '她年纪小，不懂事',
      '不过我也得说一句公道话',
      '机上服务有流程',
      '我们总不能因为一个客人睡觉，就不发餐了',
      '您说是不是',
      '我没说不让你们发餐',
      '我说的是，不要叫醒我',
      '可我们得确认您不吃啊',
      '你没确认',
      '你确认了两次',
      '这样吧',
      '我们各退一步',
      '这件事，我们互相都不再提了',
      '你说的「这件事」，是哪件事',
      '是叫醒我两次',
      '是当众问我懂不懂中文',
      '她拿手机拍我的脸',
      '您说拍脸',
      '你去问她',
      '顺便告诉她，删不删由她',
      '我这儿有',
      '您这一路，慢慢坐',
      '姑娘',
      '你刚才那句「你确认了两次」，说得在理',
      '一开始没看清楚',
      '这服务，是有点不像话',
      '谢谢',
      '您现在看清楚了，也不晚',
    ],
  },
  5: {
    all: [
      '宝宝要不要吃点东西呀',
      '我们有儿童餐，免费的哦',
      '她刚睡着……不用了，谢谢',
      '真的不用吗',
      '一会儿饿了就没有了',
      '她刚吃完奶',
      '那我放这儿，您随时',
      '我说了不用',
      '好嘞',
      '不吃的话，辛苦您填一下',
      '反馈下具体原因',
      '不要只填选择题',
      '谢谢',
      '她昨天也划了我一下',
      '我孩子的手背',
      '你投诉了吗',
      '投诉了',
      '客服说，三天内答复',
      '今天第四天',
      '你留证据了吗',
      '留了照片',
      '不够',
      '要留的东西，是他们的回复',
      '那就不急了',
    ],
  },
}

function normalize(s) {
  return String(s || '')
    .replace(/[“”"‘’']/g, '')
    .replace(/\s+/g, '')
    .replace(/[，。！？、…—～~：:；;（）()【】\[\]\|｜]/g, '')
}

export function collectShotDialogueText(shots) {
  return (shots || []).map((s) => String(s.prompt || '')).join('\n')
}

/**
 * 允许批量脚本在提交前动态写入 REQUIRED_LINES[n] = { all: [...] }
 * @param {number} episodeNo
 * @param {Array<{code:string,prompt:string}>} shots
 * @param {{extraKeys?: string[]}} [opts]
 */
export function assertDialogueCoverage(episodeNo, shots, opts = {}) {
  const pack = REQUIRED_LINES[episodeNo]
  if (!pack) throw new Error(`无第${episodeNo}集必收台词清单，禁止盲提`)
  const blob = normalize(collectShotDialogueText(shots))
  const keys = opts.extraKeys || Object.keys(pack)
  const missing = []
  for (const key of keys) {
    const lines = pack[key] || []
    for (const line of lines) {
      const n = normalize(line)
      if (!n) continue
      if (!blob.includes(n)) missing.push(`[${key}] ${line}`)
    }
  }
  if (missing.length) {
    throw new Error(
      `第${episodeNo}集台词对稿失败，漏 ${missing.length} 条：\n- ${missing.join('\n- ')}\n` +
        `禁止提交。须先把原剧本对白写进 SHOTS，或经用户明确批准砍戏后再改清单。`,
    )
  }
  console.log(`dialogue_coverage ep${episodeNo} OK shots=${(shots || []).length}`)
}
