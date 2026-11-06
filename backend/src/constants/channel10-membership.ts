/**
 * 视频会员（计费挂在通道10；特价通道不参与）。
 * 对外文案勿写：即梦 / 通道10 / Seedance / 720P；模型用 S2.0 / S2.5。
 */

export type Channel10MemberTier = 'basic' | 'standard' | 'advanced' | 'super'

export interface Channel10MembershipPackage {
  id: string
  tier: Channel10MemberTier
  label: string
  /** 实付（元） */
  yuan: number
  /** 划线原价 / 下年续费价（元） */
  listYuan?: number
  /** 有效天数 */
  days: number
  /** 开通赠送积分（可 0） */
  bonusCredits: number
  /**
   * 会员常驻实付倍率（无活动窗时）。
   * 0.9 = 九折；1 = 与非会员同价（仅换活动资格）。
   */
  memberMultiplier: number
  badge?: string
  /** 短标签，如「限时5折」 */
  promoTag?: string
  /** 主推一句 */
  highlight?: string
  /** 「XXXX 积分每月」数字 */
  monthlyCredits: number
  /** 首年加赠说明（可选） */
  bonusNote?: string
  /** 价格副文案：首年x折¥… · 下年续费金额¥… · 可随时取消 */
  priceNote: string
  /** 权益列表 */
  perks: string[]
}

export const CHANNEL10_MEMBERSHIP_CHANNEL_ID = '10' as const

/** 支付 package_id 前缀，与积分充值档位区分 */
export const CHANNEL10_MEMBERSHIP_PACKAGE_PREFIX = 'ch10_m_'

/** 会员常驻默认九折（活动窗外） */
export const CHANNEL10_MEMBER_DEFAULT_MULTIPLIER = 0.9

/**
 * 限时消耗折默认倍率（开启活动窗后生效）。
 * 0.4 = 四折：2.0 约 ¥0.56/秒，仍高于特价 ¥0.19。
 */
export const CHANNEL10_PROMO_DEFAULT_MULTIPLIER = 0.4

/** 活动折下限，防止误配到低于特价体感 */
export const CHANNEL10_PROMO_MULTIPLIER_FLOOR = 0.35

export const CHANNEL10_MEMBER_TIER_LABELS: Record<Channel10MemberTier, string> = {
  basic: '基础会员',
  standard: '标准会员',
  advanced: '高级会员',
  super: '超级会员',
}

/** 页面顶栏 / 活动区文案 */
export const CHANNEL10_MEMBERSHIP_PAGE_COPY = {
  tab_label: '开通会员',
  hero_title: '开通会员',
  hero_subtitle: '连续包年 · 可随时取消；高级/超级享首年折扣，创作成本一次降下来',
  hero_promo: '限时特惠：会员可享视频消耗折扣；超级会员连续包年单秒低至¥0.19',
  rules_title: '购买说明',
  rules: [
    '加赠/限时福利为促销活动，暂不支持退款。法律法规另有规定除外。',
    '会员权益：常驻九折；限时更低消耗折仅在活动窗内生效，须看清起止时间。',
    '每个账户限时加赠类福利以当时活动规则为准，多次购买不叠加；会员失效后对应赠送即时终止。',
    '非会员刊例不变；特价通道不参与会员折扣。',
    '单秒价格示意：模型1秒消耗积分 ×（活动价 ÷ 订阅周期 ÷ 获得积分数），所得结果四舍五入保留两位小数。',
  ],
} as const

/**
 * 连续包年 · 首年活动价：
 * 基础 ¥659｜标准 ¥1899｜高级首年 ¥5199（划线 ¥10398）｜超级首年 ¥19656（划线 ¥43680，送 2 个月）
 */
export const CHANNEL10_MEMBERSHIP_PACKAGES: Channel10MembershipPackage[] = [
  {
    id: 'ch10_m_basic_y',
    tier: 'basic',
    label: '基础会员',
    yuan: 659,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    monthlyCredits: 725,
    priceNote: '¥659 每年 · 可随时取消',
    perks: [
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      '订阅会员积分：每月725积分',
      '会员常驻九折',
      '可参与限时消耗折活动',
    ],
  },
  {
    id: 'ch10_m_std_y',
    tier: 'standard',
    label: '标准会员',
    yuan: 1899,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    monthlyCredits: 2210,
    priceNote: '¥1899 每年 · 可随时取消',
    perks: [
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      '订阅会员积分：每月2210积分',
      'S2.0 VIP 通道可用',
      '会员常驻九折',
      '可参与限时消耗折活动',
      '视频生成专享加速：快速生成通道',
    ],
  },
  {
    id: 'ch10_m_adv_y',
    tier: 'advanced',
    label: '高级会员',
    yuan: 5199,
    listYuan: 10398,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年5折',
    promoTag: '限时5折',
    highlight: 'S2.5 限时低至￥0.43/秒',
    monthlyCredits: 12320,
    bonusNote: '首3月加赠后16020积分/月！S2.5 带参考视频消耗6.2折 ￥0.43/秒',
    priceNote: '首年5折¥5199 · 下年续费金额¥10398 · 可随时取消',
    perks: [
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      '订阅会员积分：每月12320积分',
      'S2.0 VIP模型：✓',
      '视频生成专享加速：快速生成通道',
      '视频对口型：✓',
      '视频高清：✓',
      '视频补帧：✓',
      '智能超清：4K/8K',
      '去除品牌水印：✓',
      '生成加速：✓',
      '会员常驻九折 · 可享限时消耗折',
    ],
  },
  {
    id: 'ch10_m_super_y',
    tier: 'super',
    label: '超级会员',
    yuan: 19656,
    listYuan: 43680,
    /** 开通送 2 个月 → 12+2 个月 */
    days: 425,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年约4.5折',
    promoTag: '专享权益',
    highlight: 'S2.5 限时低至￥0.19/秒',
    monthlyCredits: 54600,
    bonusNote: '1)多得2个月会员；2)首3月得96060积分/月；3)S2.5 带参考视频消耗5折，低至￥0.19/秒',
    priceNote: '首年4.5折¥19656 · 下年续费金额¥43680 · 可随时取消',
    perks: [
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      'API服务购买（额度需单独购买，与会员积分不通用）',
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      '订阅会员积分：每月54600积分',
      'S2.0 VIP模型：✓',
      '视频生成专享加速：快速生成通道',
      '视频对口型：✓',
      '视频高清：✓',
      '视频补帧：✓',
      '智能超清：4K/8K',
      '去除品牌水印：✓',
      '生成加速：✓',
      '会员常驻九折 · 可享限时消耗折',
    ],
  },
]

export function isChannel10MembershipPackageId(id?: string | null): boolean {
  const key = String(id || '').trim()
  return key.startsWith(CHANNEL10_MEMBERSHIP_PACKAGE_PREFIX)
}

export function findChannel10MembershipPackage(id?: string | null): Channel10MembershipPackage | null {
  const key = String(id || '').trim()
  if (!key) return null
  return CHANNEL10_MEMBERSHIP_PACKAGES.find((item) => item.id === key) || null
}

export function listChannel10MembershipPackages(): Channel10MembershipPackage[] {
  return [...CHANNEL10_MEMBERSHIP_PACKAGES]
}
