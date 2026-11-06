import { CREDITS_PER_YUAN } from './credit-actions.js'

export interface RechargePackage {
  id: string
  label: string
  yuan: number
  credits: number
  bonusLabel?: string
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

/** 充值档位：1 元 = CREDITS_PER_YUAN 积分，无赠送 */
export const RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'p200', label: '200 元', yuan: 200, credits: 200 * CREDITS_PER_YUAN, campOnly: true },
  { id: 'p980', label: '980 元', yuan: 980, credits: 980 * CREDITS_PER_YUAN },
  { id: 'p1980', label: '1980 元', yuan: 1980, credits: 1980 * CREDITS_PER_YUAN },
  { id: 'p3980', label: '3980 元', yuan: 3980, credits: 3980 * CREDITS_PER_YUAN },
  { id: 'p5980', label: '5980 元', yuan: 5980, credits: 5980 * CREDITS_PER_YUAN },
  { id: 'p9980', label: '9980 元', yuan: 9980, credits: 9980 * CREDITS_PER_YUAN },
]

/** 专用注册链接用户的充值档。赠送加在到账积分上。 */
export const SPECIAL_INVITE_RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'sp10', label: '10 元', yuan: 10, credits: 10 * CREDITS_PER_YUAN, inviteOnly: true },
  { id: 'sp50', label: '50 元', yuan: 50, credits: 50 * CREDITS_PER_YUAN, inviteOnly: true },
  {
    id: 'sp100',
    label: '100 元',
    yuan: 100,
    credits: Math.round(100 * CREDITS_PER_YUAN * 1.02),
    bonusLabel: '送 2%',
    inviteOnly: true,
  },
  {
    id: 'sp200',
    label: '200 元',
    yuan: 200,
    credits: Math.round(200 * CREDITS_PER_YUAN * 1.03),
    bonusLabel: '送 3%',
    inviteOnly: true,
  },
  {
    id: 'sp500',
    label: '500 元',
    yuan: 500,
    credits: Math.round(500 * CREDITS_PER_YUAN * 1.05),
    bonusLabel: '送 5%',
    inviteOnly: true,
  },
]

export function findRechargePackage(id?: string | null): RechargePackage | null {
  const key = String(id || '').trim()
  if (!key) return null
  return RECHARGE_PACKAGES.find(item => item.id === key)
    || SPECIAL_INVITE_RECHARGE_PACKAGES.find(item => item.id === key)
    || null
}

export function listRechargePackagesForUser(canSeeCampStarter: boolean): RechargePackage[] {
  return RECHARGE_PACKAGES.filter(item => canSeeCampStarter || !item.campOnly)
}

export function yuanToFen(yuan: number): number {
  return Math.max(1, Math.round(yuan * 100))
}
