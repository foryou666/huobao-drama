import { timingSafeEqual } from 'crypto'
import type { VideoChannelAccessId } from '../services/user-enabled-video-channels.js'

/** API 用户专用注册链接口令（与特价邀请码区分） */
export const API_INVITE_CODE = 'a8e4c1b9d702f536'
export const API_INVITE_SIGNUP_SOURCE = 'api_invite'
export const API_INVITE_PATH = `/join/${API_INVITE_CODE}`

/** 仅活动通道 + HappyWan */
export const API_INVITE_ENABLED_CHANNELS: readonly VideoChannelAccessId[] = ['special', 'happywan']

/** 自定义充值档（元） */
export const API_INVITE_RECHARGE_YUANS = [10, 20, 50] as const

/** 注册赠送积分 */
export const API_INVITE_WELCOME_CREDITS = 1000

/** 专属价：上游成本 × 1.1 */
export const API_INVITE_UPSTREAM_MARKUP = 1.1

export function isApiInviteCode(raw: unknown): boolean {
  const code = String(raw || '').trim()
  const expected = API_INVITE_CODE
  if (!code || code.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(code), Buffer.from(expected))
}

export function isApiInviteSignupSource(source?: string | null): boolean {
  return String(source || '').trim() === API_INVITE_SIGNUP_SOURCE
}
