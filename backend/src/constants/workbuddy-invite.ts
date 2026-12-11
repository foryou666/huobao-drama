import { timingSafeEqual } from 'crypto'

/** 连接器授权页专用注册链接口令。不开放全站注册，也不带特价通道。 */
export const WORKBUDDY_CONNECTOR_INVITE_CODE = 'wb4e8c1a9d27f603'
export const WORKBUDDY_SIGNUP_SOURCE = 'workbuddy'
export const WORKBUDDY_CONNECTOR_INVITE_PATH = `/join/${WORKBUDDY_CONNECTOR_INVITE_CODE}`

export function isWorkbuddyConnectorInvite(raw: unknown): boolean {
  const code = String(raw || '').trim()
  const expected = WORKBUDDY_CONNECTOR_INVITE_CODE
  if (!code || code.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(code), Buffer.from(expected))
}
