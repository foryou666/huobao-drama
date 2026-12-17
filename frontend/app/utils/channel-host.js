/** b.yingguangai.com 只进企业微短剧，不露出全站导航。 */

export const ENTERPRISE_CHANNEL_HOST = 'b.yingguangai.com'
export const ENTERPRISE_CHANNEL_PATH = '/enterprise-promo'
export const ENTERPRISE_CHANNEL_SLOGAN = '换上你的店，做出能直接发的成片'

export function isEnterpriseChannelHost() {
  try {
    return useRequestURL().hostname.toLowerCase() === ENTERPRISE_CHANNEL_HOST
  } catch {
    return false
  }
}

export function isEnterpriseChannelPath(path) {
  const clean = String(path || '')
  return clean === ENTERPRISE_CHANNEL_PATH || clean.startsWith(`${ENTERPRISE_CHANNEL_PATH}/`)
}

/** 1314.yingguangai.com 只进婚礼微电影，不露出全站导航。 */
export const WEDDING_CHANNEL_HOST = '1314.yingguangai.com'
export const WEDDING_CHANNEL_PATH = '/wedding-film'
export const WEDDING_CHANNEL_SLOGAN = '把你们的故事，拍成一部电影'

export function isWeddingChannelHost() {
  try {
    return useRequestURL().hostname.toLowerCase() === WEDDING_CHANNEL_HOST
  } catch {
    return false
  }
}

export function isWeddingChannelPath(path) {
  const clean = String(path || '').split('?')[0]
  return clean === WEDDING_CHANNEL_PATH || clean.startsWith(`${WEDDING_CHANNEL_PATH}/`)
}

export function isDedicatedChannelHost() {
  return isEnterpriseChannelHost() || isWeddingChannelHost()
}

export function dedicatedChannelPath() {
  if (isEnterpriseChannelHost()) return ENTERPRISE_CHANNEL_PATH
  if (isWeddingChannelHost()) return WEDDING_CHANNEL_PATH
  return '/'
}

export function dedicatedChannelSlogan() {
  if (isEnterpriseChannelHost()) return ENTERPRISE_CHANNEL_SLOGAN
  if (isWeddingChannelHost()) return WEDDING_CHANNEL_SLOGAN
  return ''
}

export function isDedicatedChannelPath(path) {
  if (isEnterpriseChannelHost()) return isEnterpriseChannelPath(path)
  if (isWeddingChannelHost()) return isWeddingChannelPath(path)
  return false
}

/** 频道域名仍可打开的账号页：积分调整/清零、明细、充值、工作记录。 */
const CHANNEL_ACCOUNT_PATHS = ['/settings', '/activity', '/recharge', '/open-platform', '/docs', '/pricing', '/recharge-agreement', '/creators', '/agents']

export function isEnterpriseChannelAccountPath(path) {
  const clean = String(path || '').split('?')[0]
  return CHANNEL_ACCOUNT_PATHS.some((item) => clean === item || clean.startsWith(`${item}/`))
}
