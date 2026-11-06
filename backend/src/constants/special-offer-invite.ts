import { timingSafeEqual } from 'crypto'

/** 专用注册链接口令。只有带这个口令注册的账号能看到特价通道 / 特价通道2。 */
export const SPECIAL_OFFER_INVITE_CODE = '9f3c7a2e6b14d805'
export const SPECIAL_OFFER_SIGNUP_SOURCE = 'special_invite'
export const SPECIAL_OFFER_INVITE_PATH = `/join/${SPECIAL_OFFER_INVITE_CODE}`

export function isSpecialOfferInviteCode(raw: unknown): boolean {
  const code = String(raw || '').trim()
  const expected = SPECIAL_OFFER_INVITE_CODE
  if (!code || code.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(code), Buffer.from(expected))
}

/** 管理员始终可见；单独勾选通道的账号按勾选；其余只有专用链接注册的账号可见。 */
export function specialChannelsForSignup(input: {
  role?: string | null
  signupSource?: string | null
  enabledChannels: string[] | null
}): { special: boolean, special2: boolean } {
  if (String(input.role || '') === 'admin') return { special: true, special2: true }
  if (input.enabledChannels != null) {
    return {
      special: input.enabledChannels.includes('special'),
      special2: input.enabledChannels.includes('special2'),
    }
  }
  const invited = String(input.signupSource || '') === SPECIAL_OFFER_SIGNUP_SOURCE
  return { special: invited, special2: invited }
}
