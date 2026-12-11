import { timingSafeEqual } from 'crypto'

/** 专用注册链接口令。不再自动开放活动通道。 */
export const SPECIAL_OFFER_INVITE_CODE = '9f3c7a2e6b14d805'
export const SPECIAL_OFFER_SIGNUP_SOURCE = 'special_invite'
export const SPECIAL_OFFER_INVITE_PATH = `/join/${SPECIAL_OFFER_INVITE_CODE}`

export function isSpecialOfferInviteCode(raw: unknown): boolean {
  const code = String(raw || '').trim()
  const expected = SPECIAL_OFFER_INVITE_CODE
  if (!code || code.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(code), Buffer.from(expected))
}

/** 管理员始终可见。其他人只有用户权限里单独勾了活动通道才可见，注册链接不再自动放开。 */
export function specialChannelsForSignup(input: {
  role?: string | null
  signupSource?: string | null
  enabledChannels: string[] | null
}): { special: boolean, special2: boolean } {
  if (String(input.role || '') === 'admin') return { special: true, special2: false }
  if (input.enabledChannels != null && input.enabledChannels.includes('special')) {
    return { special: true, special2: false }
  }
  return { special: false, special2: false }
}
