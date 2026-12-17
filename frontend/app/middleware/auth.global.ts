import {
  canSeeSpecialOfferChannel,
  enabledVideoChannelPaths,
  isVideoPathInEnabledChannels,
  normalizeEnabledVideoChannels,
} from '~/constants/video-channels.js'
import { dedicatedChannelPath, isDedicatedChannelHost, isDedicatedChannelPath, isEnterpriseChannelAccountPath, isEnterpriseChannelPath } from '~/utils/channel-host.js'

export default defineNuxtRouteMiddleware(async (to) => {
  // 无限画布是 nginx 静态站（/infinite-canvas/）。
  // 禁止对本站 /infinite-canvas 做 location.replace；入口走 /go-infinite-canvas 跳板页。

  const { ready, isLoggedIn, isAdmin, studioOnly, canAccessCampCourse, user, init } = useAuth()
  const { canManageTeam } = useTeam()

  if (!ready.value) await init()

  const channelHost = isDedicatedChannelHost()
  const channelPath = dedicatedChannelPath()
  const homeAfterAuth = channelHost ? channelPath : '/'
  const isPublicShare = to.path.startsWith('/s/')

  if (to.path === '/login' || to.path === '/join' || to.path.startsWith('/join/')) {
    if (isLoggedIn.value) return navigateTo(homeAfterAuth)
    return
  }

  if (isPublicShare) return

  // 未登录可阅读用户协议（注册页外链）
  if (to.path === '/user-agreement' || to.path.startsWith('/user-agreement/')) {
    return
  }

  // 公开 API 文档（对齐上游 /docs）
  if (to.path === '/docs' || to.path.startsWith('/docs/')) {
    return
  }

  if (to.path === '/creators' || to.path === '/agents') return

  if (channelHost && to.path === '/') {
    return navigateTo(channelPath)
  }

  if (!isLoggedIn.value) {
    if (channelHost && isDedicatedChannelPath(to.path)) return
    return navigateTo('/login')
  }

  if (channelHost && !isDedicatedChannelPath(to.path)
    && !isEnterpriseChannelAccountPath(to.path)
    && to.path !== '/login'
    && !to.path.startsWith('/join')
    && to.path !== '/user-agreement'
    && !to.path.startsWith('/user-agreement/')) {
    return navigateTo(channelPath)
  }

  const canViewUserTrails = String(user.value?.username || '').trim().toLowerCase() === 'qiao1'
  if (to.path === '/settings' && !isAdmin.value && !canManageTeam.value && !canViewUserTrails) {
    return navigateTo(homeAfterAuth)
  }

  if ((to.path === '/course' || to.path.startsWith('/course/')) && !canAccessCampCourse.value) {
    return navigateTo(homeAfterAuth)
  }

  const offlineTools = ['/auto-produce', '/narration', '/script-master']
  if (offlineTools.some((p) => to.path === p || to.path.startsWith(`${p}/`))) {
    return navigateTo(homeAfterAuth)
  }

  if (to.path.startsWith('/subtitle-remover') && !isAdmin.value) {
    return navigateTo(homeAfterAuth)
  }

  if (isEnterpriseChannelPath(to.path) && !channelHost && !isAdmin.value) {
    return navigateTo(homeAfterAuth)
  }

  if (to.path === '/tools/douyin-download' || to.path.startsWith('/tools/douyin-download/')) {
    if (!isAdmin.value && user.value?.username !== 'qiao1') return navigateTo(homeAfterAuth)
  }

  if (to.path === '/distribution/admin') {
    if (!isAdmin.value) return navigateTo('/distribution')
  }

  // 接单大厅运营台仅管理员；大厅/入驻/我的接单对登录用户开放
  if (to.path === '/order-hall/admin' || to.path.startsWith('/order-hall/admin/')) {
    if (!isAdmin.value) return navigateTo('/order-hall')
  }

  // 在线审片：登录用户均可进入（项目级可见性由后端把守），无需额外门禁

  const isRepaintRoute = to.path.startsWith('/videos/repaint')
  const isVideoRoute = to.path === '/videos' || to.path.startsWith('/videos/')
  const customEnabled = !isAdmin.value
    ? normalizeEnabledVideoChannels(user.value?.enabled_video_channels)
    : null
  const specialPath = to.path === '/videos/special' || to.path.startsWith('/videos/special/')
  const special2Path = to.path === '/videos/special-2' || to.path.startsWith('/videos/special-2/')
  const canSpecial = canSeeSpecialOfferChannel(user.value)

  // 长视频复刻（原转绘）对登录用户开放，不走视频通道白名单
  if (isRepaintRoute) {
    /* allow */
  } else if (customEnabled != null && isVideoRoute) {
    const cleanCustom = to.path.replace(/\/+$/, '') || '/'
    const happyWanForced = cleanCustom === '/videos/happywan' || cleanCustom.startsWith('/videos/happywan/')
    if (!happyWanForced) {
      const allowed = isVideoPathInEnabledChannels(to.path, customEnabled)
      if (allowed === false) {
        const fallback = (enabledVideoChannelPaths(customEnabled) || [])[0] || '/videos/studio'
        return navigateTo(fallback)
      }
    }
  } else if (specialPath && (studioOnly.value || !canSpecial)) {
    return navigateTo(studioOnly.value ? '/videos/studio' : homeAfterAuth)
  } else if (special2Path) {
    return navigateTo(studioOnly.value ? '/videos/studio' : homeAfterAuth)
  } else if (studioOnly.value && isVideoRoute && !isRepaintRoute) {
    const clean = to.path.replace(/\/+$/, '') || '/'
    const allowedPublic = ['/videos/studio', '/videos/happywan']
    const ok = allowedPublic.some((p) => clean === p || clean.startsWith(`${p}/`))
    if (!ok) return navigateTo('/videos/studio')
  }

  // 价格表默认隐藏，只有能看到特价通道的账号可以打开
  if (to.path === '/pricing' || to.path.startsWith('/pricing/')) {
    if (!canSpecial) return navigateTo(studioOnly.value ? '/videos/studio' : homeAfterAuth)
  }

  // 公开注册用户 / 仅 studio 自定义：隐藏站内工作流类工具
  if (studioOnly.value) {
    const blocked = [
      '/auto-produce',
      '/narration',
      '/director',
      '/script-master',
    ]
    if (blocked.some((p) => to.path === p || to.path.startsWith(`${p}/`))) {
      return navigateTo(homeAfterAuth)
    }
  }
})
