/** 企业微短剧的行业选项和成型剧本。剧本按用户填的店、产品和形象填空，不出片。 */

export const ENTERPRISE_INDUSTRIES = [
  { id: 'food', label: '餐饮门店' },
  { id: 'apparel', label: '服装门店' },
  { id: 'factory', label: '工厂制造' },
  { id: 'farm', label: '农产品' },
  { id: 'shop', label: '电商零售' },
  { id: 'local', label: '本地生活' },
  { id: 'home', label: '家居建材' },
  { id: 'edu', label: '教育培训' },
  { id: 'service', label: '企业服务' },
]

export const ENTERPRISE_AUDIENCES = [
  { id: 'walkin', label: '到店顾客' },
  { id: 'dealer', label: '经销商' },
  { id: 'family', label: '家庭用户' },
  { id: 'buyer', label: '企业采购' },
  { id: 'neighbor', label: '同城邻居' },
]

function names(ctx) {
  return {
    company: ctx.company?.trim() || '这家店',
    product: ctx.product?.trim() || '这款产品',
    pitch: ctx.pitch?.trim() || '把今天这一件卖点说清楚',
    lead: ctx.lead || '主口播',
    other: ctx.support || '配角',
    industry: ctx.industry || '这行',
    audience: ctx.audience || '客人',
  }
}

/** 用户那一句里，只留下要说出口的卖点。时长、生成视频、做一条片子是制作要求，不能当台词。 */
export function spokenPitchFromLine(text) {
  let raw = String(text || '').trim()
  if (!raw) return ''
  const colon = raw.match(/^([\s\S]{0,48})[:：]\s*(.+)$/)
  if (colon && /片子|视频|短剧|成片|时长|生成|秒|\ds\b|做一/i.test(colon[1])) {
    raw = colon[2].trim()
  }
  raw = raw
    .replace(/(?:请|帮我|给我)?(?:的店)?(?:做|生成|出)(?:一个|一条|个)?(?:\d+\s*(?:s|秒)\s*(?:的)?)?(?:视频|片子|短剧|成片|微短剧)/gi, '')
    .replace(/时长\s*\d+\s*(?:s|秒)/gi, '')
    .replace(/(?:生成|做|出)?\s*\d+\s*(?:s|秒)\s*的?\s*(?:视频|片子|短剧|成片|微短剧)?/gi, '')
    .replace(/竖屏|横屏|9\s*[:：]\s*16|16\s*[:：]\s*9|标清|高清/g, '')
  for (let i = 0; i < 3; i += 1) {
    const next = raw
      .replace(/^[，,、：:\s]+|[，,、：:\s]+$/g, '')
      .replace(/^(?:说|讲|口播|内容是|卖点是|关于)\s*/, '')
      .trim()
    if (next === raw) break
    raw = next
  }
  return raw.replace(/[，,、]{2,}/g, '，')
}

const TRADES = [
  { re: /女装|时装|服装|衣服|童装|婚纱/, industryId: 'apparel', goods: '衣服' },
  { re: /男装/, industryId: 'apparel', goods: '男装' },
  { re: /鞋店|女鞋|男鞋|运动鞋/, industryId: 'apparel', goods: '鞋' },
  { re: /珠宝|黄金|首饰|金店/, industryId: 'shop', goods: '首饰' },
  { re: /面馆|拉面|牛肉面|螺蛳粉|螺狮粉|饭店|餐厅|奶茶|咖啡|火锅|烧烤|小吃/, industryId: 'food', goods: '' },
  { re: /工厂|制造|车间/, industryId: 'factory', goods: '' },
  { re: /农产品|果园|蔬菜|农场/, industryId: 'farm', goods: '' },
  { re: /家居|建材|家具/, industryId: 'home', goods: '' },
  { re: /培训|课程|学校/, industryId: 'edu', goods: '' },
]

/** 用户写的那一句就是这家店。样片里的店名不能盖过来。 */
export function storeFromLine(text) {
  const spoken = spokenPitchFromLine(text)
  const head = spoken.split(/[，,]/).map((part) => part.trim()).filter(Boolean)[0] || spoken
  const of = head.match(/^(.{2,18})的(.{1,18})$/)
  let company = head
  let product = ''
  if (of) {
    company = of[1].trim()
    product = of[2].trim()
  }
  const trade = TRADES.find((item) => item.re.test(spoken))
  if (!product) product = trade?.goods || company
  return {
    company: (company || '我的店').slice(0, 24),
    product: (product || '店里的货').slice(0, 24),
    pitch: spoken,
    industryId: trade?.industryId || '',
  }
}

export const ENTERPRISE_SCRIPTS = [
  {
    id: 'talk',
    title: '口播型',
    fit: '默认。一个人面对镜头把六句说完',
    summary: '走进自己的店，从第一秒把这一行业的口播说完。',
    beats(ctx) {
      const n = names(ctx)
      return [`${n.lead || '主口播'}在${n.company}面向镜头，从第1秒按口播型把六句说完。只讲${n.product}。`]
    },
  },
  {
    id: 'story',
    title: '剧情型',
    fit: '店员和顾客在店里对话',
    summary: '按这一行业的剧情型，几个人把六句轮流说完。',
    beats(ctx) {
      const n = names(ctx)
      return [`${n.lead || '主口播'}和${n.other || '顾客'}在${n.company}里按剧情型轮流说完。只讲${n.product}。`]
    },
  },
  {
    id: 'doc',
    title: '纪实型',
    fit: '旁白跟着店里的动作走',
    summary: '旁白从第一秒说完，画面跟着这家店的动作。',
    beats(ctx) {
      const n = names(ctx)
      return [`旁白在${n.company}按纪实型从第1秒说完。只讲${n.product}。`]
    },
  },
]
