import { Hono } from 'hono'
import { denyUnlessAdmin, type AuthVariables } from '../middleware/auth.js'
import { isOssConfigured, signOssObjectKey } from '../utils/oss-upload.js'
import { success } from '../utils/response.js'

const CASES = [
  { id: 'ec-shop', title: '你们做电商还赚米吗', kind: 'cut' },
  { id: 'ec-software', title: '你们做软件还赚米吗', kind: 'cut' },
  { id: 'industry-subs', title: '做短剧行业是这样的 · 字幕版', kind: 'cut' },
  { id: 'industry-clean', title: '做短剧行业是这样的 · 纯画面', kind: 'cut' },
  { id: 'farm-tomato', title: '农产品宣传片 · 田园番茄', kind: 'cut' },
  { id: 'farm-basket', title: '农产品宣传片 · 丰收果篮', kind: 'cut' },
  { id: 'pillow', title: '大郎监控 · 乳胶枕', kind: 'cut' },
  { id: 'pillow-timecode', title: '大郎监控 · 乳胶枕 · 带时标', kind: 'cut' },
  { id: 'mahjong', title: '开自助棋牌室', kind: 'cut' },
  { id: 'red-text', title: '做短剧 · 红字版', kind: 'cut' },
  { id: 'red-text-2', title: '做短剧 · 红字版 2', kind: 'cut' },
  { id: 'luosifen', title: '护送太子回京 · 螺蛳粉', kind: 'cut' },
  { id: 'moon-market', title: '月球集市卖四件套', kind: 'cut' },
  { id: 'moon-market-2', title: '月球集市卖四件套 2', kind: 'cut' },
  { id: 'palace', title: '电商人穿越金銮殿', kind: 'cut' },
  { id: 'palace-2', title: '电商人穿越金銮殿 2', kind: 'cut' },
  { id: 'coder', title: '程序员月入百万', kind: 'cut' },
  { id: 'coder-2', title: '程序员月入百万 2', kind: 'cut' },
  { id: 'bbq', title: '答应我一定要嫁干烧烤的', kind: 'cut' },
  { id: 'bbq-2', title: '答应我一定要嫁干烧烤的 2', kind: 'cut' },
  { id: 'bear', title: '雪地巨熊与美女', kind: 'cut' },
  { id: 'src-pearl', title: '全世界只有我会做珍珠棉', kind: 'source' },
  { id: 'src-electric', title: '他是干电气的', kind: 'source' },
  { id: 'src-steel-moon', title: '月球卖钢材', kind: 'source' },
  { id: 'src-window', title: '五年前带你做门窗', kind: 'source' },
  { id: 'src-catering', title: '就凭你干餐饮', kind: 'source' },
  { id: 'src-print', title: '大师我是做印刷包装的', kind: 'source' },
  { id: 'src-stock', title: '谁逼着我囤这么多货', kind: 'source' },
  { id: 'src-tiger', title: '雪地老虎与美女', kind: 'source' },
  { id: 'src-fresh', title: '闺蜜都嫁给开生鲜超市的了', kind: 'source' },
  { id: 'src-kpi', title: '今年取经项目绩效出来了', kind: 'source' },
  { id: 'src-bike', title: '明故宫送鸭血粉丝', kind: 'source' },
  { id: 'src-pillow', title: '大郎监控', kind: 'source' },
  { id: 'src-wedding', title: '你老公居然卖钢材的', kind: 'source' },
  { id: 'src-cabinet', title: '配电箱，配电柜', kind: 'source' },
  { id: 'src-orange', title: '果园抛橙子', kind: 'source' },
  { id: 'src-basket', title: '丰收果篮 · 原片', kind: 'source' },
  { id: 'src-tomato', title: '田园番茄 · 原片', kind: 'source' },
] as const

const app = new Hono<{ Variables: AuthVariables }>()

app.get('/', (c) => {
  const denied = denyUnlessAdmin(c)
  if (denied) return denied
  const items = CASES.map(({ id, title, kind }) => ({
    id,
    title,
    kind,
    url: isOssConfigured() ? signOssObjectKey(`site/enterprise-promo/cases/${id}.mp4`) : '',
    poster: isOssConfigured() ? signOssObjectKey(`site/enterprise-promo/cases/${id}.jpg`) : '',
  }))
  return success(c, { items })
})

export default app
