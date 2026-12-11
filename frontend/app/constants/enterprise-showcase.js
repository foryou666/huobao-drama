/** 企业微短剧样片。封面和成片在 public/enterprise-showcase，页面直接引用。 */

const media = (id) => ({
  cover: `/enterprise-showcase/covers/${id}.webp`,
  video: `/enterprise-showcase/videos/${id}.mp4`,
})

export const SHOWCASE_CATEGORIES = [
  { id: 'all', label: '全部' },
  { id: 'marketing', label: '营销带货' },
  { id: 'company', label: '企业宣传' },
  { id: 'motion', label: '动效设计' },
  { id: 'edit', label: '剪自己的素材' },
  { id: 'social', label: '自媒体' },
  { id: 'drama', label: '短剧影视' },
]

const CAT = {
  marketing: '营销带货',
  company: '企业宣传',
  motion: '动效设计',
  edit: '剪自己的素材',
  social: '自媒体',
  drama: '短剧影视',
}

function item(spec) {
  return {
    ...spec,
    ...media(spec.id),
    catLabel: CAT[spec.cat],
    kind: 'sample',
  }
}

export const ENTERPRISE_SHOWCASE = [
  item({ id: 'ad', title: '产品广告', cat: 'marketing', aspect: '9:16', hero: true, heroVideo: true, company: '宝蓝色珠宝', product: '珠宝套装', prompt: '用这几张产品图做一条 14 秒的珠宝广告：身穿宝蓝色丝绒礼服的中国女子，黑色影棚，冷白色硬光' }),
  item({ id: 'ugc', title: '达人种草', cat: 'marketing', aspect: '9:16', hero: true, heroVideo: true, company: '工位鲜榨', product: '这杯果汁', prompt: '用这张产品图做一条达人种草视频：拍出开箱第一眼的惊喜，再在工位上现场榨一杯' }),
  item({ id: 'company', title: '企业宣传片', cat: 'company', aspect: '16:9', company: '澜屿海工', product: '海上风电运维', prompt: '照着这份公司画册做一条企业宣传片：澜屿海工，做海上风电运维', steps: ['照着画册抽出三件要讲的事', '厂区、产品和人物各占一段', '旁白按秒数写完再对画面', '片尾只留店名和怎么联系'] }),
  item({ id: 'site', title: '官网变发布片', cat: 'company', aspect: '16:9', company: '叶语 Leafwise', product: '官网发布', prompt: '把叶语 Leafwise 的官网做成一条发布片' }),
  item({ id: 'store', title: '门店探店', cat: 'marketing', aspect: '9:16', hero: true, company: '老胡拉面', product: '牛肉面', prompt: '用这些门店照片和视频做一条探店视频：老胡拉面，第二碗半价', steps: ['用门店照片定下店面和招牌', '先拍进门，再拍第二碗半价', '口播跟着手上的动作走', '结尾报店名和今天的价'] }),
  item({ id: 'remix', title: '照着爆款做', cat: 'marketing', aspect: '9:16', company: '跑鞋店', product: '这双跑鞋', prompt: '照着这条爆款视频做一条，把里面的东西换成这双跑鞋' }),
  item({ id: 'explainer', title: '讲解动画', cat: 'company', aspect: '16:9', hero: true, heroVideo: true, company: '面包坊', product: '发酵', prompt: '做一条讲解动画：面包为什么会发起来' }),
  item({ id: 'logo', title: 'Logo 演绎', cat: 'company', aspect: '16:9', company: '智轮科技', product: 'Logo', prompt: '用这个 logo 做一段 Logo 演绎：智轮科技' }),
  item({ id: 'data', title: '数据变动画', cat: 'motion', aspect: '16:9', company: '鹤鸣湾湿地', product: '年度监测', prompt: '把这份数据表做成数据动画：鹤鸣湾湿地 2026 年度监测数据' }),
  item({ id: 'slides', title: 'PPT 变视频', cat: 'motion', aspect: '16:9', company: '青禾社区回收站', product: '年度报告', prompt: '把这份 PPT 做成视频：青禾社区回收站 2025 年度报告' }),
  item({ id: 'poster', title: '海报动起来', cat: 'motion', aspect: '9:16', company: '江岸美术馆', product: '形之外', prompt: '让这张海报动起来：形之外 · 江岸美术馆' }),
  item({ id: 'lyrics', title: '歌词卡点', cat: 'motion', aspect: '9:16', company: '这首歌', product: '歌词卡点', prompt: '给这首歌做一条歌词卡点视频：城市的灯一盏一盏亮起来……有你在身旁就是我的远方' }),
  item({ id: 'brand', title: '视频包装套件', cat: 'motion', aspect: '16:9', company: '这套包装', product: 'Logo', prompt: '用这个 logo 做一套视频包装，配色用珊瑚橙、深海蓝和奶油白' }),
  item({ id: 'character', title: '角色动画', cat: 'motion', aspect: '9:16', hero: true, company: '绿色机器人', product: '角色', prompt: '让这个角色动起来：一个绿色小机器人' }),
  item({ id: 'live', title: '直播切片', cat: 'edit', aspect: '9:16', company: '果园', product: '橙子', prompt: '把这段直播回放剪成几条切片：果园里卖橙子' }),
  item({ id: 'filler', title: '清理口误', cat: 'edit', aspect: '9:16', company: '看房', product: '三件事', prompt: '把这段口播原片里的口误剪掉：看房三件事' }),
  item({ id: 'montage', title: '素材剪成片', cat: 'edit', aspect: '9:16', company: '这些素材', product: '成片', prompt: '把这些照片和视频剪成一条片子，按时间顺序，轻快一点' }),
  item({ id: 'captions', title: '加字幕和配音', cat: 'edit', aspect: '16:9', company: '归途', product: '字幕配音', prompt: '给这条片子加上字幕和配音：归途' }),
  item({ id: 'resize', title: '多平台尺寸', cat: 'edit', aspect: '16:9', company: '失重肉夹馍', product: '促销片', prompt: '把这条 16:9 的促销片改成各个平台的尺寸：失重肉夹馍' }),
  item({ id: 'edit', title: '剪我的视频', cat: 'edit', aspect: '9:16', company: '这条口播', product: '竖屏成片', prompt: '剪一下这条视频：去掉停顿和口头禅，加大字幕，改成竖屏' }),
  item({ id: 'echo', title: '换风格换主体', cat: 'edit', aspect: '9:16', company: '这段片子', product: '水墨', prompt: '把这段视频整段换成水墨动画' }),
  item({ id: 'presenter', title: '口播', cat: 'social', aspect: '9:16', hero: true, company: '口播', product: '流鼻血', prompt: '用这张照片做一条口播：流鼻血时仰头，其实是错的', steps: ['用一张照片定口播的人', '只讲一件容易讲错的事', '正脸说完，切一个动作示范', '字幕跟着句子走'] }),
  item({ id: 'interview', title: '访谈播客', cat: 'social', aspect: '16:9', company: '访谈', product: '第一次租房', prompt: '做一期访谈播客：第一次一个人租房，最后悔的是什么' }),
  item({ id: 'faceless', title: '知识讲解号', cat: 'social', aspect: '9:16', company: '知识讲解', product: '古代的冰', prompt: '做一条知识讲解视频：古人没有冰箱，夏天怎么吃上冰？' }),
  item({ id: 'drama', title: '短剧一集', cat: 'drama', aspect: '9:16', hero: true, heroVideo: true, company: '这场相亲', product: '短剧一集', prompt: '做一集短剧：相亲时发现对面坐的，是昨天面试我的老板', steps: ['把这一集的冲突说成一句话', '定好两个人的样子，全程同一张脸', '先拍对坐，再拍认出对方的反应', '卡在一句台词上收住'] }),
  item({ id: 'film', title: '小说改短剧', cat: 'drama', aspect: '9:16', company: '听雪茶坊', product: '小说改编', prompt: '把这段小说改成短剧：汴京，州桥边的听雪茶坊。正是晌午，天光从格窗斜斜照进来' }),
  item({ id: 'trailer', title: '预告片', cat: 'drama', aspect: '16:9', company: '末日公交', product: '预告片', prompt: '做一条预告片：末日后的城市只剩一辆公交车还在跑，司机每天准点发车' }),
  item({ id: 'mv', title: 'MV', cat: 'drama', aspect: '16:9', company: '这首歌', product: 'MV', prompt: '用这首歌和这几张表演者照片做一条 MV' }),
  item({ id: 'photo', title: '照片动起来', cat: 'drama', aspect: '9:16', hero: true, company: '老全家福', product: '照片', prompt: '让这张老全家福动起来' }),
  item({ id: 'cmdfilm', title: '剧情短片', cat: 'drama', aspect: '16:9', company: '高原邮路', product: '最后一封信', prompt: '做一条剧情短片：高原上骑马送了二十年信的邮递员，退休前最后一封信，收信人写的是他自己' }),
]

export const SHOWCASE_FEATURED_IDS = ['drama', 'company', 'store', 'presenter']

export const SHOWCASE_ENTRIES = [
  { id: 'gallery', title: '样片库', desc: '30 条已经拍好的片子。点开看样片，和做它的那句话。', image: '/enterprise-showcase/page/assets.jpg', to: 'gallery' },
  { id: 'studio', title: '换上你的店', desc: '店名、产品和形象填进去，五套剧本按你的生意改写。', image: '/enterprise-showcase/page/factory.jpg', to: 'studio' },
  { id: 'cast', title: '形象', desc: '一个主口播，最多两个同套配角。一条片子只用一套人。', image: '/enterprise-showcase/page/desk.webp', to: 'studio' },
  { id: 'walk', title: '照着做', desc: '先看一条从一句话走到成片，再回头做你自己的。', image: '/enterprise-showcase/page/academy.jpg', to: 'walk' },
]
