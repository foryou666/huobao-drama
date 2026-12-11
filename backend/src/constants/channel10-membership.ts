/**
 * 视频会员（计费挂在通道10；特价通道不参与）。
 * 对外文案勿写：即梦 / 通道10 / Seedance / 720P；模型用 S2.0 / S2.5。
 */

/** 须与 credit-actions.CREDITS_PER_YUAN 一致 */
const CREDITS_PER_YUAN = 100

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

/**
 * 会员月赠相对「同钱直充」的加成倍率（本站 1 元=CREDITS_PER_YUAN）。
 * 六档递进：1.1 → 1.2 → 1.3 → 1.4 → 1.5 → 1.6，推动升档且不过分。
 */
export const MEMBERSHIP_VS_DIRECT_BUY = {
  basic: 1.1,
  standard: 1.2,
  advanced_12320: 1.3,
  advanced_18480: 1.4,
  advanced_27720: 1.5,
  super: 1.6,
} as const

/**
 * 月赠 = 年费/12 × 100 × 档位加成，再取整到 10。
 * 例：高级 ¥5199 → 月均 ¥433.25 直充约 43325；×1.5 ≈ 64990。
 */
export function siteMembershipMonthlyCredits(yuanPerYear: number, vsDirectBuy: number): number {
  const monthlyYuan = Math.max(0, Number(yuanPerYear) || 0) / 12
  const direct = monthlyYuan * CREDITS_PER_YUAN
  const raw = direct * Math.max(0, Number(vsDirectBuy) || 0)
  return Math.max(0, Math.round(raw / 10) * 10)
}

/** @deprecated 旧即梦原数透传；请用 siteMembershipMonthlyCredits */
export function toSiteMembershipMonthlyCredits(jimengMonthlyPoints: number): number {
  return Math.max(0, Math.round(Number(jimengMonthlyPoints) || 0))
}

const M_BASIC = siteMembershipMonthlyCredits(393, MEMBERSHIP_VS_DIRECT_BUY.basic)
const M_STD = siteMembershipMonthlyCredits(1099, MEMBERSHIP_VS_DIRECT_BUY.standard)
const M_ADV = siteMembershipMonthlyCredits(5199, MEMBERSHIP_VS_DIRECT_BUY.advanced_12320)
const M_ADV18 = siteMembershipMonthlyCredits(7019, MEMBERSHIP_VS_DIRECT_BUY.advanced_18480)
const M_ADV27 = siteMembershipMonthlyCredits(10529, MEMBERSHIP_VS_DIRECT_BUY.advanced_27720)
const M_SUPER = siteMembershipMonthlyCredits(19656, MEMBERSHIP_VS_DIRECT_BUY.super)

/** 页面顶栏 / 活动区文案 */
export const CHANNEL10_MEMBERSHIP_PAGE_COPY = {
  tab_label: '开通会员',
  hero_title: '开通会员',
  hero_subtitle: `连续包年 · 可随时取消；基础/标准/高级/超级四档，高级另有 ${M_ADV} / ${M_ADV18} / ${M_ADV27} 积分档`,
  hero_promo: '限时特惠：会员可享视频消耗折扣；超级会员连续包年 S2.5 低至¥0.16/秒',
  rules_title: '购买说明',
  rules: [
    '加赠/限时福利为促销活动，暂不支持退款。法律法规另有规定除外。',
    '会员权益：常驻九折；限时更低消耗折仅在活动窗内生效，须看清起止时间。',
    '订阅会员积分：开通后即发放首月额度，之后约每 30 天自动发放；每笔月赠积分自到账起有效期 30 天，逾期失效不退款；会员失效后停止发放。月赠按本站 1 元=100 积分折算，并随档位提高相对直充的加成（1.1～1.6 倍）。',
    '每个账户限时加赠类福利以当时活动规则为准，多次购买不叠加；会员失效后对应赠送即时终止。',
    '非会员刊例不变；活动通道不参与会员折扣。',
    '单秒价格示意：模型1秒消耗积分 ×（活动价 ÷ 订阅周期 ÷ 获得积分数），所得结果四舍五入保留两位小数。',
  ],
} as const

/**
 * 连续包年 · 价格对齐即梦；月赠按本站 1:100 + 档位加成梯队。
 * 基础 1.1×｜标准 1.2×｜高级 1.3 / 1.4 / 1.5×｜超级 1.6×
 */
export const CHANNEL10_MEMBERSHIP_PACKAGES: Channel10MembershipPackage[] = [
  {
    id: 'ch10_m_basic_y',
    tier: 'basic',
    label: '基础会员',
    yuan: 393,
    listYuan: 659,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年约6折',
    promoTag: '限时6折',
    monthlyCredits: M_BASIC,
    priceNote: '首年6折¥393 · 下年续费金额¥659 · 可随时取消',
    perks: [
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      `订阅会员积分：每月${M_BASIC}积分`,
      'S2.0 VIP专属通道',
      '标准生成通道',
      '生成作品去除品牌水印',
      '会员常驻九折',
      '可参与限时消耗折活动',
    ],
  },
  {
    id: 'ch10_m_std_y',
    tier: 'standard',
    label: '标准会员',
    yuan: 1099,
    listYuan: 1899,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年约5.8折',
    promoTag: '限时5.8折',
    monthlyCredits: M_STD,
    priceNote: '首年约5.8折¥1099 · 下年续费金额¥1899 · 可随时取消',
    perks: [
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      `订阅会员积分：每月${M_STD}积分`,
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      '会员常驻九折',
      '可参与限时消耗折活动',
    ],
  },
  {
    id: 'ch10_m_adv_y',
    tier: 'advanced',
    label: `高级会员 · ${M_ADV}积分`,
    yuan: 5199,
    listYuan: 10398,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年5折',
    promoTag: '限时5折',
    highlight: 'S2.5 限时低至￥0.42/秒',
    monthlyCredits: M_ADV,
    bonusNote: '限时14天消耗折扣（11/30–12/14）：S2.5 带参考 6.2 折约￥0.42/秒；另有加赠积分与延期卡',
    priceNote: '首年5折¥5199 · 下年续费金额¥10398 · 可随时取消',
    perks: [
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      `订阅会员积分：每月${M_ADV}积分`,
      '视频对口型 / 高清 / 补帧',
      '智能超清：4K/8K',
      '会员常驻九折 · 可享限时消耗折',
    ],
  },
  {
    id: 'ch10_m_adv_18k',
    tier: 'advanced',
    label: `高级会员 · ${M_ADV18}积分`,
    yuan: 7019,
    listYuan: 15598,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年4.5折',
    promoTag: '限时4.5折',
    highlight: 'S2.5 限时低至￥0.34/秒',
    monthlyCredits: M_ADV18,
    bonusNote: '限时14天消耗折扣（11/30–12/14）：S2.5 带参考 6.2 折约￥0.34/秒',
    priceNote: '首年4.5折¥7019 · 下年续费金额¥15598 · 可随时取消',
    perks: [
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      `订阅会员积分：每月${M_ADV18}积分`,
      '视频对口型 / 高清 / 补帧',
      '智能超清：4K/8K',
      '会员常驻九折 · 可享限时消耗折',
    ],
  },
  {
    id: 'ch10_m_adv_27k',
    tier: 'advanced',
    label: `高级会员 · ${M_ADV27}积分`,
    yuan: 10529,
    listYuan: 23398,
    days: 365,
    bonusCredits: 0,
    memberMultiplier: CHANNEL10_MEMBER_DEFAULT_MULTIPLIER,
    badge: '首年4.5折',
    promoTag: '限时4.5折',
    highlight: 'S2.5 限时低至￥0.30/秒',
    monthlyCredits: M_ADV27,
    bonusNote: '限时14天消耗折扣（11/30–12/14）：S2.5 带参考 6.2 折约￥0.30/秒',
    priceNote: '首年4.5折¥10529 · 下年续费金额¥23398 · 可随时取消',
    perks: [
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      `订阅会员积分：每月${M_ADV27}积分`,
      '视频对口型 / 高清 / 补帧',
      '智能超清：4K/8K',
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
    promoTag: '限时4.5折',
    highlight: 'S2.5 限时低至￥0.16/秒',
    monthlyCredits: M_SUPER,
    bonusNote: '1)多得2个月会员；2)限时14天消耗折扣（11/30–12/14）：S2.5 带参考 5 折约￥0.16/秒',
    priceNote: '首年4.5折¥19656 · 下年续费金额¥43680 · 可随时取消',
    perks: [
      'S2.0 VIP专属通道',
      '快速生成通道',
      '生成作品去除品牌水印',
      'API服务购买（额度需单独购买，与会员积分不通用）',
      '平台免费积分：每日登录赠送积分',
      '充值购买积分：✓',
      `订阅会员积分：每月${M_SUPER}积分`,
      '视频对口型 / 高清 / 补帧',
      '智能超清：4K/8K',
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
