import { CREDITS_PER_YUAN } from './credit-actions.js'
import type { Channel10MemberTier } from './channel10-membership.js'
import { STANDARD_RECHARGE_CREDIT_VALID_DAYS } from './credit-validity.js'

export interface RechargePackage {
  id: string
  label: string
  yuan: number
  credits: number
  bonusLabel?: string
  /** 划线价（元），双11 等活动档展示用 */
  listYuan?: number
  /** 套餐展示名，如「创作加油包」 */
  title?: string
  /** 折扣角标，如「限时3.1折」 */
  offLabel?: string
  /** 立省金额（元） */
  saveYuan?: number
  /** 是否展示会员专享角标 */
  memberExclusive?: boolean
  /** 专享文案：高级会员及以上专享 / 超级会员专享 */
  memberExclusiveLabel?: string
  /** 购买所需最低会员档；缺省不限制 */
  memberMinTier?: Channel10MemberTier
  /** 该档积分有效天数（展示） */
  creditValidDays?: number
  /** 专区：standard 默认；double11 = 双11积分专区 */
  zone?: 'standard' | 'double11'
  /** 仅实战营 / 实训营成员可见（含报名学员） */
  campOnly?: boolean
  /** 仅专用注册链接用户可见 */
  inviteOnly?: boolean
}

/** 充值页是否展示/开放支付宝（关闭后仅微信） */
export const RECHARGE_ALIPAY_VISIBLE = true

/** 公开用户最低充值（元）；实战营可见更低的 200 档 */
export const RECHARGE_MIN_YUAN = 980
export const RECHARGE_CAMP_MIN_YUAN = 200

/** 实战营专属入门档 */
export const RECHARGE_CAMP_STARTER_PACKAGE_ID = 'p200'

/**
 * 积分超市（入口对齐即梦「本周超值推荐」；原双11专区同入口）。
 * 实付金额对齐即梦售价不变；到账积分按本站 1:100 做成约 7.5～8 折面值（不再 ×10 照搬即梦积分）。
 * 每档每位用户限购 1 次；会员门槛 / 有效期按套餐。
 */
export const DOUBLE11_PROMO = {
  enabled: true,
  title: '积分超市',
  subtitle: '本周超值推荐 · 积分有效期见套餐 · 每档限购 1 次 · 会员档位门槛见套餐',
  headline: '🔥 本周超值推荐 🔥',
  tagline: '精选热门补给组合，适合项目冲刺时快速补量',
  memberExclusiveLabel: '高级会员及以上专享',
  /** 专区最低门槛（个别档更高，如超级专享） */
  memberMinTier: 'advanced' as Channel10MemberTier,
  /** 专区默认有效期文案占位；实际以套餐 creditValidDays 为准 */
  creditValidDays: 90,
  /** 结束时间（UTC）；对齐即梦倒计时约至北京时间 2026-12-14 00:00 */
  endsAt: '2026-12-13T16:00:00.000Z' as string | null,
}

export function isDouble11PackageId(id?: string | null): boolean {
  const key = String(id || '').trim()
  return key.startsWith('d11_') || key.startsWith('d11w_')
}

/** 折扣角标：首购 / 限时（yuan / listYuan） */
function d11OffLabel(yuan: number, listYuan: number, style: 'first' | 'limited' = 'limited'): string {
  if (!(listYuan > yuan) || listYuan <= 0) return style === 'first' ? '首购特惠' : '限时特惠'
  const zhe = Math.round((yuan / listYuan) * 100) / 10
  const text = Number.isInteger(zhe) ? String(Math.round(zhe)) : zhe.toFixed(1)
  return `${style === 'first' ? '首购' : '限时'}${text}折`
}

function d11SaveYuan(yuan: number, listYuan: number): number {
  /** 立省取整向下（如 37.5→37） */
  return Math.max(0, Math.floor(listYuan - yuan))
}

function d11MemberExclusiveLabel(tier: Channel10MemberTier): string {
  if (tier === 'super') return '超级会员专享'
  if (tier === 'advanced') return '高级会员及以上专享'
  if (tier === 'standard') return '标准会员及以上专享'
  return '基础会员及以上专享'
}

/**
 * 按目标折扣生成套餐：售价 yuan 不变；面值 listYuan = yuan/zhe；积分 = listYuan×100。
 * zhe：0.8 = 8 折，0.75 = 7.5 折。
 */
function d11Pack(params: {
  id: string
  title: string
  yuan: number
  /** 目标折扣，如 0.8=8折、0.75=7.5折 */
  zhe: number
  memberMinTier?: Channel10MemberTier
  creditValidDays?: number
  offStyle?: 'first' | 'limited'
}): RechargePackage {
  const {
    id,
    title,
    yuan,
    zhe,
    memberMinTier = 'advanced',
    creditValidDays = 90,
    offStyle = 'limited',
  } = params
  const listYuan = Math.max(yuan + 1, Math.round(yuan / Math.max(0.01, zhe)))
  const credits = listYuan * CREDITS_PER_YUAN
  const offLabel = d11OffLabel(yuan, listYuan, offStyle)
  return {
    id,
    title,
    label: `¥${yuan}`,
    yuan,
    listYuan,
    credits,
    offLabel,
    saveYuan: d11SaveYuan(yuan, listYuan),
    bonusLabel: offLabel,
    memberExclusive: true,
    memberExclusiveLabel: d11MemberExclusiveLabel(memberMinTier),
    memberMinTier,
    creditValidDays,
    zone: 'double11',
  }
}

/**
 * 积分超市 8 档：售价对齐即梦；积分按本站约 7.5～8 折面值发放。
 */
export const DOUBLE11_RECHARGE_PACKAGES: RechargePackage[] = [
  d11Pack({
    id: 'd11w_3000',
    title: '进阶加油包',
    yuan: 3000,
    zhe: 0.8,
    memberMinTier: 'advanced',
    creditValidDays: 90,
  }),
  d11Pack({
    id: 'd11w_8000',
    title: '高能加油包',
    yuan: 8000,
    zhe: 0.8,
    memberMinTier: 'advanced',
    creditValidDays: 90,
  }),
  d11Pack({
    id: 'd11w_328k',
    title: '创意囤货包',
    yuan: 8000,
    zhe: 0.8,
    memberMinTier: 'advanced',
    creditValidDays: 180,
  }),
  d11Pack({
    id: 'd11w_15000',
    title: '海量加油包',
    yuan: 15000,
    zhe: 0.75,
    memberMinTier: 'advanced',
    creditValidDays: 90,
  }),
  d11Pack({
    id: 'd11w_630k',
    title: '海量囤货包',
    yuan: 15000,
    zhe: 0.8,
    memberMinTier: 'advanced',
    creditValidDays: 180,
  }),
  d11Pack({
    id: 'd11w_50000',
    title: '超能加油包',
    yuan: 50000,
    zhe: 0.75,
    memberMinTier: 'super',
    creditValidDays: 90,
  }),
  d11Pack({
    id: 'd11w_100000',
    title: '旗舰加油包',
    yuan: 100000,
    zhe: 0.75,
    memberMinTier: 'super',
    creditValidDays: 90,
  }),
  d11Pack({
    id: 'd11w_500000',
    title: '至尊加油包',
    yuan: 500000,
    zhe: 0.75,
    memberMinTier: 'super',
    creditValidDays: 90,
  }),
]

/** 充值档位：1 元 = CREDITS_PER_YUAN 积分，无赠送 */
export const RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'p200', label: '200 元', yuan: 200, credits: 200 * CREDITS_PER_YUAN, campOnly: true, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  { id: 'p980', label: '980 元', yuan: 980, credits: 980 * CREDITS_PER_YUAN, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  { id: 'p1980', label: '1980 元', yuan: 1980, credits: 1980 * CREDITS_PER_YUAN, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  { id: 'p3980', label: '3980 元', yuan: 3980, credits: 3980 * CREDITS_PER_YUAN, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  { id: 'p5980', label: '5980 元', yuan: 5980, credits: 5980 * CREDITS_PER_YUAN, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  { id: 'p9980', label: '9980 元', yuan: 9980, credits: 9980 * CREDITS_PER_YUAN, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
]

/** 专用注册链接用户的充值档。赠送加在到账积分上。 */
export const SPECIAL_INVITE_RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'sp10', label: '10 元', yuan: 10, credits: 10 * CREDITS_PER_YUAN, inviteOnly: true, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  { id: 'sp50', label: '50 元', yuan: 50, credits: 50 * CREDITS_PER_YUAN, inviteOnly: true, zone: 'standard', creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS },
  {
    id: 'sp100',
    label: '100 元',
    yuan: 100,
    credits: Math.round(100 * CREDITS_PER_YUAN * 1.02),
    bonusLabel: '送 2%',
    inviteOnly: true,
    zone: 'standard',
    creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS,
  },
  {
    id: 'sp200',
    label: '200 元',
    yuan: 200,
    credits: Math.round(200 * CREDITS_PER_YUAN * 1.03),
    bonusLabel: '送 3%',
    inviteOnly: true,
    zone: 'standard',
    creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS,
  },
  {
    id: 'sp500',
    label: '500 元',
    yuan: 500,
    credits: Math.round(500 * CREDITS_PER_YUAN * 1.05),
    bonusLabel: '送 5%',
    inviteOnly: true,
    zone: 'standard',
    creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS,
  },
]

export function isDouble11PromoActive(nowMs = Date.now()): boolean {
  if (!DOUBLE11_PROMO.enabled) return false
  const ends = DOUBLE11_PROMO.endsAt
  if (!ends) return true
  const t = Date.parse(ends)
  if (!Number.isFinite(t)) return true
  return nowMs <= t
}

/** 管理员按用户配置的自定义金额档 id：uc_10 / uc_20 … */
const CUSTOM_RECHARGE_ID_RE = /^uc_(\d+)$/i

export function buildCustomRechargePackage(yuan: number): RechargePackage {
  const y = Math.floor(Number(yuan))
  if (!Number.isFinite(y) || y < 1) throw new Error('无效金额')
  return {
    id: `uc_${y}`,
    label: `${y} 元`,
    yuan: y,
    credits: y * CREDITS_PER_YUAN,
    zone: 'standard',
    creditValidDays: STANDARD_RECHARGE_CREDIT_VALID_DAYS,
  }
}

export function parseCustomRechargeYuanFromPackageId(id?: string | null): number | null {
  const m = CUSTOM_RECHARGE_ID_RE.exec(String(id || '').trim())
  if (!m) return null
  const yuan = Math.floor(Number(m[1]))
  return Number.isFinite(yuan) && yuan >= 1 ? yuan : null
}

export function findRechargePackage(id?: string | null): RechargePackage | null {
  const key = String(id || '').trim()
  if (!key) return null
  const fromList = RECHARGE_PACKAGES.find(item => item.id === key)
    || SPECIAL_INVITE_RECHARGE_PACKAGES.find(item => item.id === key)
    || DOUBLE11_RECHARGE_PACKAGES.find(item => item.id === key)
  if (fromList) return fromList
  const customYuan = parseCustomRechargeYuanFromPackageId(key)
  if (customYuan != null) return buildCustomRechargePackage(customYuan)
  return null
}

export function listRechargePackagesForUser(canSeeCampStarter: boolean): RechargePackage[] {
  return RECHARGE_PACKAGES.filter(item => canSeeCampStarter || !item.campOnly)
}

export function listActiveDouble11Packages(): RechargePackage[] {
  if (!isDouble11PromoActive()) return []
  return [...DOUBLE11_RECHARGE_PACKAGES]
}

export function yuanToFen(yuan: number): number {
  return Math.max(1, Math.round(yuan * 100))
}
