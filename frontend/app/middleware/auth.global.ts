import {
  canSeeSpecialOffer2Channel,
  canSeeSpecialOfferChannel,
  enabledVideoChannelPaths,
  isVideoPathInEnabledChannels,
  normalizeEnabledVideoChannels,
} from '~/constants/video-channels.js'

export default defineNuxtRouteMiddleware(async (to) => {
  // 无限画布是 nginx 静态站（/infinite-canvas/）。
  // 禁止对本站 /infinite-canvas 做 location.replace；入口走 /go-infinite-canvas 跳板页。

  const { ready, isLoggedIn, isAdmin, canUseReview, studioOnly, canAccessCampCourse, user, init } = useAuth()
  const { canManageTeam } = useTeam()

  if (!ready.value) await init()

  const homeAfterAuth = '/'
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

  if (!isLoggedIn.value) {
    return navigateTo('/login')
  }

  if (to.path === '/settings' && !isAdmin.value && !canManageTeam.value) {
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

  if (to.path === '/enterprise-promo' || to.path.startsWith('/enterprise-promo/')) {
    if (!isAdmin.value) return navigateTo(homeAfterAuth)
  }

  if (to.path === '/distribution/admin') {
    if (!isAdmin.value) return navigateTo('/distribution')
  }

  // 接单大厅测试期仅管理员可进，正式开放时去掉这一段
  if (to.path === '/order-hall' || to.path.startsWith('/order-hall/')) {
    if (!isAdmin.value) return navigateTo(homeAfterAuth)
  }

  if (to.path.startsWith('/review') && !canUseReview.value) {
    return navigateTo(homeAfterAuth)
  }

  const isRepaintRoute = to.path.startsWith('/videos/repaint')
  const isVideoRoute = to.path === '/videos' || to.path.startsWith('/videos/')
  const customEnabled = !isAdmin.value
    ? normalizeEnabledVideoChannels(user.value?.enabled_video_channels)
    : null
  const specialPath = to.path === '/videos/special' || to.path.startsWith('/videos/special/')
  const special2Path = to.path === '/videos/special-2' || to.path.startsWith('/videos/special-2/')
  const canSpecial = canSeeSpecialOfferChannel(user.value)
  const canSpecial2 = canSeeSpecialOffer2Channel(user.value)

  // 长视频复刻（原转绘）对登录用户开放，不走视频通道白名单
  if (isRepaintRoute) {
    /* allow */
  } else if (customEnabled != null && isVideoRoute) {
    const allowed = isVideoPathInEnabledChannels(to.path, customEnabled)
    if (allowed === false) {
      const fallback = (enabledVideoChannelPaths(customEnabled) || [])[0] || '/videos/studio'
      return navigateTo(fallback)
    }
  } else if (specialPath && !canSpecial) {
    return navigateTo(studioOnly.value ? '/videos/studio' : homeAfterAuth)
  } else if (special2Path && !canSpecial2) {
    return navigateTo(studioOnly.value ? '/videos/studio' : homeAfterAuth)
  } else if (studioOnly.value && isVideoRoute && !isRepaintRoute) {
    const clean = to.path.replace(/\/+$/, '') || '/'
    const allowedPublic = ['/videos/studio', '/videos/special', '/videos/special-2']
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
