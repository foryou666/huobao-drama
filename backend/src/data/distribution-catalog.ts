/** 发行中心目录。平台都是真实在发行短剧/漫剧的渠道，分成按行业常见的 70/30。 */

export const CREATOR_SHARE_BPS = 7000
export const MIN_WITHDRAW_CENTS = 10000
export const MAX_TITLE_LEN = 18
export const MAX_EPISODES = 200
export const MAX_PROOFS = 9
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024

export const DISTRIBUTION_TERMS = {
  mode: '分成发行',
  creator_share: '70%',
  service_fee: '30%',
  creator_share_bps: CREATOR_SHARE_BPS,
  settlement: '按自然月结算。各平台回款核对后，于次月记入可提现余额。',
  invoice: '企业主体打款前需开具 6% 增值税专用发票。个人主体由平台依法代扣代缴。',
  withdraw: '可提现余额满 100 元，每周一至周六可申请。周日不开放。',
  cooperation_status: '正常合作',
}

export const TITLE_STATUSES = [
  { id: 'draft', label: '草稿' },
  { id: 'submitted', label: '已提交' },
  { id: 'reviewing', label: '审核中' },
  { id: 'distributing', label: '分发中' },
  { id: 'partial_live', label: '部分上线' },
  { id: 'live', label: '已上线' },
  { id: 'rejected', label: '需修改' },
] as const

export const EDITABLE_TITLE_STATUSES = new Set(['draft', 'rejected'])

export const PLATFORM_STATUSES = [
  { id: 'queued', label: '待分发' },
  { id: 'reviewing', label: '平台审核中' },
  { id: 'live', label: '已上线' },
  { id: 'rejected', label: '未通过' },
  { id: 'offline', label: '已下架' },
] as const

export const EPISODE_STATUSES = [
  { id: 'uploaded', label: '已上传' },
  { id: 'approved', label: '审核通过' },
  { id: 'rejected', label: '需替换' },
] as const

export const SAFETY_STATUSES = [
  { id: 'pending', label: '待审' },
  { id: 'pass', label: '通过' },
  { id: 'review', label: '复核' },
] as const

export const COPYRIGHT_STATUSES = [
  { id: 'pending', label: '待核' },
  { id: 'clear', label: '无问题' },
  { id: 'issue', label: '有问题' },
] as const

export const AUDIENCES = [
  { id: 'male', label: '男频' },
  { id: 'female', label: '女频' },
  { id: 'general', label: '通用' },
] as const

export const CATEGORIES = [
  { id: 'ancient_power', label: '古言权谋' },
  { id: 'apocalypse', label: '末世科幻' },
  { id: 'counterattack', label: '逆袭爽文' },
  { id: 'angst', label: '虐恋情感' },
  { id: 'campus', label: '青春校园' },
  { id: 'xianxia', label: '仙侠玄幻' },
  { id: 'gender_swap', label: '性别反转' },
  { id: 'thriller', label: '悬疑惊悚' },
  { id: 'rebirth', label: '重生穿越' },
  { id: 'system', label: '系统异能' },
  { id: 'modern_romance', label: '现代言情' },
  { id: 'ancient_romance', label: '古代言情' },
  { id: 'urban_twist', label: '都市脑洞' },
  { id: 'family', label: '家庭情感' },
  { id: 'period', label: '年代故事' },
] as const

export const CREATION_TYPES = [
  { id: 'live_comic', label: '仿真人漫剧' },
  { id: 'motion_comic', label: '动态漫' },
  { id: 'sand_comic', label: '沙雕漫剧' },
  { id: 'comic_3d', label: '3D漫剧' },
  { id: 'narration_comic', label: '解说漫' },
] as const

export const SERIAL_STATUSES = [
  { id: 'completed', label: '已完结' },
  { id: 'ongoing', label: '连载中' },
] as const

export const CHANNEL_SCOPES = [
  {
    id: 'platform',
    label: '影光发行账号',
    hint: '由发行中心匹配同类型账号，统一作为剧目发布账号。',
  },
  {
    id: 'self',
    label: '自有账号',
    hint: '使用你自己已绑定的平台账号作为剧目发布账号。',
  },
] as const

export const ASPECT_RATIOS = [
  { id: '9:16', label: '竖屏播放（画面比例 9:16）' },
  { id: '16:9', label: '横屏播放（画面比例 16:9）' },
] as const

export type DistributionPlatform = {
  id: string
  name: string
  region: 'domestic' | 'overseas'
  group: string
}

export const PLATFORMS: DistributionPlatform[] = [
  { id: 'douyin', name: '抖音', region: 'domestic', group: '短视频' },
  { id: 'hongguo', name: '红果短剧', region: 'domestic', group: '短视频' },
  { id: 'kuaishou', name: '快手', region: 'domestic', group: '短视频' },
  { id: 'channels', name: '微信视频号', region: 'domestic', group: '短视频' },
  { id: 'bilibili', name: '哔哩哔哩', region: 'domestic', group: '短视频' },
  { id: 'xigua', name: '西瓜视频', region: 'domestic', group: '短视频' },
  { id: 'baijiahao', name: '百家号', region: 'domestic', group: '短视频' },
  { id: 'xiaohongshu', name: '小红书', region: 'domestic', group: '短视频' },
  { id: 'weibo', name: '微博', region: 'domestic', group: '短视频' },
  { id: 'weishi', name: '腾讯微视', region: 'domestic', group: '短视频' },
  { id: 'iqiyi', name: '爱奇艺', region: 'domestic', group: '长视频' },
  { id: 'youku', name: '优酷', region: 'domestic', group: '长视频' },
  { id: 'tencent', name: '腾讯视频', region: 'domestic', group: '长视频' },
  { id: 'mgtv', name: '芒果TV', region: 'domestic', group: '长视频' },
  { id: 'migu', name: '咪咕视频', region: 'domestic', group: '长视频' },
  { id: 'sohu', name: '搜狐视频', region: 'domestic', group: '长视频' },
  { id: 'funshion', name: '风行', region: 'domestic', group: '长视频' },
  { id: 'wasu', name: '华数TV', region: 'domestic', group: '长视频' },
  { id: 'dianzhong', name: '点众', region: 'domestic', group: '短剧剧场' },
  { id: 'jiuzhou', name: '九州短剧', region: 'domestic', group: '短剧剧场' },
  { id: 'rongliang', name: '容量短剧', region: 'domestic', group: '短剧剧场' },
  { id: 'zhangyue', name: '掌阅', region: 'domestic', group: '短剧剧场' },
  { id: 'hema', name: '河马剧场', region: 'domestic', group: '短剧剧场' },
  { id: 'xingya', name: '星芽短剧', region: 'domestic', group: '短剧剧场' },
  { id: 'xingmang', name: '快手星芒', region: 'domestic', group: '短剧剧场' },
  { id: 'xiaomi', name: '小米视频', region: 'domestic', group: '手机与浏览器' },
  { id: 'huawei', name: '华为视频', region: 'domestic', group: '手机与浏览器' },
  { id: 'oppo', name: 'OPPO视频', region: 'domestic', group: '手机与浏览器' },
  { id: 'vivo', name: 'vivo视频', region: 'domestic', group: '手机与浏览器' },
  { id: 'honor', name: '荣耀视频', region: 'domestic', group: '手机与浏览器' },
  { id: 'uc', name: 'UC', region: 'domestic', group: '手机与浏览器' },
  { id: 'qqbrowser', name: 'QQ浏览器', region: 'domestic', group: '手机与浏览器' },
  { id: 'quark', name: '夸克', region: 'domestic', group: '手机与浏览器' },
  { id: 'taobao', name: '淘宝', region: 'domestic', group: '电商与本地' },
  { id: 'jd', name: '京东', region: 'domestic', group: '电商与本地' },
  { id: 'pdd', name: '拼多多', region: 'domestic', group: '电商与本地' },
  { id: 'meituan', name: '美团', region: 'domestic', group: '电商与本地' },
  { id: 'youtube', name: 'YouTube', region: 'overseas', group: '全球短视频' },
  { id: 'tiktok', name: 'TikTok', region: 'overseas', group: '全球短视频' },
  { id: 'instagram', name: 'Instagram Reels', region: 'overseas', group: '全球短视频' },
  { id: 'facebook', name: 'Facebook Reels', region: 'overseas', group: '全球短视频' },
  { id: 'reelshort', name: 'ReelShort', region: 'overseas', group: '海外短剧' },
  { id: 'dramabox', name: 'DramaBox', region: 'overseas', group: '海外短剧' },
  { id: 'shortmax', name: 'ShortMax', region: 'overseas', group: '海外短剧' },
  { id: 'goodshort', name: 'GoodShort', region: 'overseas', group: '海外短剧' },
  { id: 'flextv', name: 'FlexTV', region: 'overseas', group: '海外短剧' },
  { id: 'moboreels', name: 'MoboReels', region: 'overseas', group: '海外短剧' },
  { id: 'dramawave', name: 'DramaWave', region: 'overseas', group: '海外短剧' },
  { id: 'kalos', name: 'Kalos TV', region: 'overseas', group: '海外短剧' },
  { id: 'shorttv', name: 'ShortTV', region: 'overseas', group: '海外短剧' },
  { id: 'snackshort', name: 'SnackShort', region: 'overseas', group: '海外短剧' },
  { id: 'netshort', name: 'NetShort', region: 'overseas', group: '海外短剧' },
  { id: 'iqiyi_intl', name: '爱奇艺国际版', region: 'overseas', group: '长视频与区域' },
  { id: 'wetv', name: 'WeTV', region: 'overseas', group: '长视频与区域' },
  { id: 'viu', name: 'Viu', region: 'overseas', group: '长视频与区域' },
  { id: 'viki', name: 'Viki', region: 'overseas', group: '长视频与区域' },
  { id: 'naver', name: 'Naver TV', region: 'overseas', group: '长视频与区域' },
  { id: 'linetv', name: 'LINE TV', region: 'overseas', group: '长视频与区域' },
  { id: 'amazon_minitv', name: 'Amazon miniTV', region: 'overseas', group: '长视频与区域' },
  { id: 'rumble', name: 'Rumble', region: 'overseas', group: '长视频与区域' },
  { id: 'dailymotion', name: 'Dailymotion', region: 'overseas', group: '长视频与区域' },
]

const PLATFORM_BY_ID = new Map(PLATFORMS.map((item) => [item.id, item]))

export function platformById(id: string) {
  return PLATFORM_BY_ID.get(id) || null
}

export function labelOf(list: readonly { id: string; label: string }[], id: string | null | undefined) {
  return list.find((item) => item.id === id)?.label || ''
}

export function distributionMeta() {
  const domestic = PLATFORMS.filter((item) => item.region === 'domestic').length
  const overseas = PLATFORMS.filter((item) => item.region === 'overseas').length
  return {
    terms: DISTRIBUTION_TERMS,
    title_statuses: TITLE_STATUSES,
    platform_statuses: PLATFORM_STATUSES,
    episode_statuses: EPISODE_STATUSES,
    safety_statuses: SAFETY_STATUSES,
    copyright_statuses: COPYRIGHT_STATUSES,
    audiences: AUDIENCES,
    categories: CATEGORIES,
    creation_types: CREATION_TYPES,
    serial_statuses: SERIAL_STATUSES,
    channel_scopes: CHANNEL_SCOPES,
    aspect_ratios: ASPECT_RATIOS,
    platforms: PLATFORMS,
    counts: { domestic, overseas, total: PLATFORMS.length },
    limits: {
      title: MAX_TITLE_LEN,
      episodes: MAX_EPISODES,
      proofs: MAX_PROOFS,
      image_bytes: IMAGE_MAX_BYTES,
      video_bytes: VIDEO_MAX_BYTES,
      min_withdraw_cents: MIN_WITHDRAW_CENTS,
    },
    cover_rules: [
      {
        key: 'portrait_23',
        label: '封面海报（竖版 2:3）',
        spec: '宽 480–1080，高 720–1920，长高比 2:3。JPG / JPEG / PNG，单张不超过 5MB。画面带剧名，剧名下方留白，无白边、不模糊、不拉伸。',
      },
      {
        key: 'portrait_710',
        label: '封面海报（竖版 7:10）',
        spec: '宽 350–1400，高 500–2000，长高比 7:10。JPG / JPEG / PNG，单张不超过 5MB。要求同上。',
      },
      {
        key: 'landscape_169',
        label: '封面海报（横版 16:9）',
        spec: '宽不低于 1000，高不低于 600，长高比 16:9。JPG / JPEG / PNG，单张不超过 5MB。要求同上。',
      },
    ],
    proof_rules: [
      {
        key: 'edit',
        label: '剪辑工程文件截图',
        min: 4,
        spec: '至少 4 张，覆盖不同阶段。画面里要有成片和剪辑轨道，并露出完整剧名。',
      },
      {
        key: 'ai',
        label: 'AI 创作过程截图',
        min: 4,
        spec: '至少 4 张高清图，放在剪辑截图之前。每张要同时看得到提示词和生成画面，不要只传人物关系图或模糊图。',
      },
      {
        key: 'script',
        label: '剧本截图',
        min: 1,
        spec: '至少 1 张，露出剧名和时间。',
      },
      {
        key: 'license',
        label: 'AI 软件权属协议截图',
        min: 1,
        spec: '至少 1 张，露出软件名称和协议信息，确认生成内容的权利归你。',
      },
    ],
  }
}
