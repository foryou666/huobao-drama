<template>
  <div class="shell">
    <div v-if="isImpersonating" class="impersonation-banner">
      <span>
        正在以
        <strong>{{ user?.display_name || user?.username }}</strong>
        （{{ user?.username }}）身份查看
        <template v-if="impersonator?.user">
          · 管理员 {{ impersonator.user.display_name || impersonator.user.username }}
        </template>
      </span>
      <button type="button" class="btn btn-sm" :disabled="exitingImpersonation" @click="onExitImpersonation">
        {{ exitingImpersonation ? '返回中…' : '返回管理员' }}
      </button>
    </div>
    <!-- Header -->
    <header class="header">
      <div class="header-left">
        <button
          v-if="!channelHost"
          type="button"
          class="nav-burger"
          :class="{ open: mobileNavOpen }"
          :aria-expanded="mobileNavOpen"
          :aria-label="mobileNavOpen ? '关闭导航菜单' : '打开导航菜单'"
          @click="toggleMobileNav"
        >
          <span /><span /><span />
        </button>
        <button class="brand" @click="navigateTo(channelHome)">
          <div class="brand-mark">
            <img v-if="showBrandImage" :src="brandLogo" alt="影光工场" class="brand-logo" @error="showBrandImage = false" />
            <span v-else class="brand-fallback">影</span>
          </div>
          <div class="brand-text">
            <span class="brand-name">影光工场</span>
            <span class="brand-sub">Yingguang Studio</span>
          </div>
        </button>
      </div>

      <p v-if="channelHost" class="channel-slogan">{{ channelSlogan }}</p>
      <nav v-else class="header-nav header-nav-desktop">
        <NuxtLink
          v-for="item in primaryVideoNavItems"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          :class="{ active: isPrimaryVideoNavActive(item.to) }"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
          </svg>
          <span>{{ item.label }}</span>
        </NuxtLink>
        <div
          v-if="secondaryVideoNavItems.length"
          ref="videoNavRef"
          class="nav-dropdown"
          :class="{ open: videoMenuOpen, active: isSecondaryVideoRoute }"
        >
          <button
            type="button"
            class="nav-link nav-dropdown-trigger"
            :class="{ active: isSecondaryVideoRoute }"
            aria-haspopup="menu"
            :aria-expanded="videoMenuOpen"
            @click="toggleVideoMenu"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
            </svg>
            <span>更多视频</span>
            <svg class="nav-dropdown-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
          <div v-if="videoMenuOpen" class="nav-dropdown-menu" role="menu">
            <NuxtLink
              v-for="item in secondaryVideoNavItems"
              :key="item.to"
              :to="item.to"
              class="nav-dropdown-item"
              :class="{ active: route.path === item.to }"
              role="menuitem"
              @click="videoMenuOpen = false"
            >
              <span class="nav-dropdown-item-label">{{ item.label }}</span>
            </NuxtLink>
          </div>
        </div>
        <NuxtLink to="/images" class="nav-link" :class="{ active: route.path.startsWith('/images') }">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>
          </svg>
          <span>图片生成</span>
        </NuxtLink>
        <NuxtLink to="/assets" class="nav-link" :class="{ active: route.path.startsWith('/assets') }">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
            <path d="M3 14h7v7H3z"/><path d="M14 14h7v7h-7z"/>
          </svg>
          <span>资产库</span>
        </NuxtLink>
        <NuxtLink
          v-if="canAccessCampCourse"
          to="/course"
          class="nav-link"
          :class="{ active: route.path === '/course' || route.path.startsWith('/course/') }"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
            <path d="M6 12v5c3 3 9 3 12 0v-5"/>
          </svg>
          <span>实战营</span>
        </NuxtLink>
        <NuxtLink to="/opc" class="nav-link" :class="{ active: route.path === '/opc' || route.path.startsWith('/opc/') }">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="6" cy="12" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="18" cy="18" r="2.2"/>
            <path d="M8.2 11.2 15.8 7.2M8.2 12.8l7.6 4"/>
          </svg>
          <span>OPC</span>
        </NuxtLink>
        <div
          ref="toolboxNavRef"
          class="nav-dropdown"
          :class="{ open: toolboxMenuOpen, active: isToolboxRoute }"
        >
          <button
            type="button"
            class="nav-link nav-dropdown-trigger"
            :class="{ active: isToolboxRoute }"
            aria-haspopup="menu"
            :aria-expanded="toolboxMenuOpen"
            @click="toggleToolboxMenu"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
            </svg>
            <span>全部工具</span>
            <svg class="nav-dropdown-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
          <div v-if="toolboxMenuOpen" class="nav-dropdown-menu" role="menu">
            <template v-for="item in toolboxNavItems" :key="item.action || item.href || item.to">
              <button
                v-if="item.action === 'infinite-canvas'"
                type="button"
                class="nav-dropdown-item"
                role="menuitem"
                @click="onOpenInfiniteCanvas"
              >
                <span class="nav-dropdown-item-label">{{ item.label }}</span>
              </button>
              <NuxtLink
                v-else-if="item.to"
                :to="item.to"
                class="nav-dropdown-item"
                :class="{ active: route.path === item.to || route.path.startsWith(item.to + '/') }"
                role="menuitem"
                @click="toolboxMenuOpen = false"
              >
                <span class="nav-dropdown-item-label">{{ item.label }}</span>
              </NuxtLink>
            </template>
          </div>
        </div>
        <NuxtLink to="/projects" class="nav-link nav-projects" :class="{ active: route.path === '/projects' || route.path.startsWith('/drama/') }">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
            <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
          </svg>
          <span>项目</span>
        </NuxtLink>
      </nav>

      <div class="header-right">
        <div v-if="user" class="user-menu">
          <div
            ref="creditsMenuRef"
            class="credits-dropdown"
            :class="{ open: creditsMenuOpen, active: isCreditsRoute }"
          >
            <button
              type="button"
              class="credits-badge credits-dropdown-trigger"
              :class="{ 'is-low': isCreditsLow }"
              aria-haspopup="menu"
              :aria-expanded="creditsMenuOpen"
              title="积分"
              @click="toggleCreditsMenu"
            >
              <span class="credits-label">积分</span>
              <span class="credits-value">{{ creditsBalance }}</span>
            </button>
            <div v-if="creditsMenuOpen" class="credits-dropdown-menu" role="menu">
              <NuxtLink
                v-if="showPricing"
                to="/pricing"
                class="credits-dropdown-item"
                :class="{ active: route.path === '/pricing' }"
                role="menuitem"
                @click="closeCreditsMenu"
              >
                <span class="credits-dropdown-item-label">价格表</span>
                <span class="credits-dropdown-item-ref">活动通道单价</span>
              </NuxtLink>
              <NuxtLink
                to="/user-agreement"
                class="credits-dropdown-item"
                :class="{ active: route.path === '/user-agreement' }"
                role="menuitem"
                @click="closeCreditsMenu"
              >
                <span class="credits-dropdown-item-label">用户协议</span>
                <span class="credits-dropdown-item-ref">影光工场用户服务协议</span>
              </NuxtLink>
              <NuxtLink
                to="/activity?tab=credits"
                class="credits-dropdown-item"
                :class="{ active: route.path === '/activity' && route.query.tab === 'credits' }"
                role="menuitem"
                @click="closeCreditsMenu"
              >
                <span class="credits-dropdown-item-label">积分明细</span>
                <span class="credits-dropdown-item-ref">查看充值与消耗记录</span>
              </NuxtLink>
              <NuxtLink
                v-if="rechargeEnabled"
                to="/recharge"
                class="credits-dropdown-item"
                :class="{ active: route.path === '/recharge' }"
                role="menuitem"
                @click="closeCreditsMenu"
              >
                <span class="credits-dropdown-item-label">充值积分</span>
                <span class="credits-dropdown-item-ref">微信扫码支付</span>
              </NuxtLink>
            </div>
          </div>
          <div
            ref="userMenuRef"
            class="user-dropdown"
            :class="{ open: userMenuOpen }"
          >
            <button
              type="button"
              class="user-dropdown-trigger"
              aria-haspopup="menu"
              :aria-expanded="userMenuOpen"
              @click="toggleUserMenu"
            >
              <span class="user-name">{{ user.display_name || user.username }}</span>
              <svg class="user-dropdown-chevron" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
            <div v-if="userMenuOpen" class="user-dropdown-menu" role="menu">
              <NuxtLink
                to="/activity"
                class="user-dropdown-item"
                :class="{ active: route.path === '/activity' }"
                role="menuitem"
                @click="closeUserMenu"
              >
                工作记录
              </NuxtLink>
              <NuxtLink
                to="/open-platform"
                class="user-dropdown-item"
                :class="{ active: route.path === '/open-platform' }"
                role="menuitem"
                @click="closeUserMenu"
              >
                Access Key
              </NuxtLink>
              <NuxtLink
                to="/docs"
                class="user-dropdown-item"
                :class="{ active: route.path === '/docs' || route.path.startsWith('/docs/') }"
                role="menuitem"
                @click="closeUserMenu"
              >
                API 文档
              </NuxtLink>
              <NuxtLink
                v-if="isAdmin"
                to="/settings"
                class="user-dropdown-item"
                :class="{ active: route.path === '/settings' }"
                role="menuitem"
                @click="closeUserMenu"
              >
                设置
              </NuxtLink>
              <NuxtLink
                v-else-if="canManageTeam"
                to="/settings"
                class="user-dropdown-item"
                :class="{ active: route.path === '/settings' }"
                role="menuitem"
                @click="closeUserMenu"
              >
                团队管理
              </NuxtLink>
              <NuxtLink
                v-if="!isAdmin && String(user?.username || '').trim().toLowerCase() === 'qiao1'"
                to="/settings?tab=users"
                class="user-dropdown-item"
                :class="{ active: route.path === '/settings' }"
                role="menuitem"
                @click="closeUserMenu"
              >
                用户轨迹
              </NuxtLink>
              <div v-if="teams.length > 1" class="user-dropdown-section">
                <div class="user-dropdown-label">团队</div>
                <select
                  class="team-select user-dropdown-select"
                  :value="activeTeamId ?? ''"
                  @change="onTeamChange"
                >
                  <option v-for="t in teams" :key="t.id" :value="t.id">
                    {{ t.name }}（{{ t.member_count }}人）
                  </option>
                </select>
              </div>
              <div v-else-if="teams.length === 1" class="user-dropdown-section">
                <div class="user-dropdown-label">团队</div>
                <div class="user-dropdown-item dim" style="cursor:default">{{ teams[0].name }}</div>
              </div>
              <div v-if="!channelHost" class="user-dropdown-section">
                <div class="user-dropdown-row">
                  <span class="user-dropdown-label">界面</span>
                  <ThemePicker />
                </div>
              </div>
              <NuxtLink
                to="/creators/home"
                class="user-dropdown-item"
                role="menuitem"
                @click="closeUserMenu"
              >
                创作者
              </NuxtLink>
              <button
                type="button"
                class="user-dropdown-item"
                role="menuitem"
                @click="logout"
              >
                退出登录
              </button>
            </div>
          </div>
        </div>
        <template v-else-if="channelHost">
          <NuxtLink to="/creators" class="channel-login">创作者合作</NuxtLink>
          <NuxtLink to="/login" class="channel-login">登录</NuxtLink>
        </template>
        <ThemePicker v-if="!user && !channelHost" />
      </div>
    </header>

    <Teleport to="body">
      <div
        v-if="mobileNavOpen && !channelHost"
        class="mobile-nav-overlay"
        @mousedown="onMobileOverlayMouseDown"
        @click="onMobileOverlayClick"
      >
        <aside
          class="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="站点导航"
          @click.stop
        >
          <div class="mobile-nav-head">
            <span class="mobile-nav-title">导航</span>
            <button type="button" class="btn btn-sm" @click="closeMobileNav">关闭</button>
          </div>
          <nav class="mobile-nav-body">
            <div class="mobile-nav-section">
              <div class="mobile-nav-label">视频生成</div>
              <NuxtLink
                v-for="item in videoNavItems"
                :key="item.to"
                :to="item.to"
                class="mobile-nav-link"
                :class="{ active: route.path === item.to }"
                @click="closeMobileNav"
              >
                {{ item.label }}
              </NuxtLink>
            </div>
            <div class="mobile-nav-section">
              <div class="mobile-nav-label">创作</div>
              <NuxtLink
                to="/images"
                class="mobile-nav-link"
                :class="{ active: route.path.startsWith('/images') }"
                @click="closeMobileNav"
              >
                图片生成
              </NuxtLink>
              <NuxtLink
                to="/assets"
                class="mobile-nav-link"
                :class="{ active: route.path.startsWith('/assets') }"
                @click="closeMobileNav"
              >
                资产库
              </NuxtLink>
              <NuxtLink
                v-if="canAccessCampCourse"
                to="/course"
                class="mobile-nav-link"
                :class="{ active: route.path === '/course' || route.path.startsWith('/course/') }"
                @click="closeMobileNav"
              >
                实战营
              </NuxtLink>
              <NuxtLink
                to="/opc"
                class="mobile-nav-link"
                :class="{ active: route.path === '/opc' || route.path.startsWith('/opc/') }"
                @click="closeMobileNav"
              >
                OPC
              </NuxtLink>
              <NuxtLink
                to="/projects"
                class="mobile-nav-link"
                :class="{ active: route.path === '/projects' || route.path.startsWith('/drama/') }"
                @click="closeMobileNav"
              >
                项目
              </NuxtLink>
              <NuxtLink
                to="/open-platform"
                class="mobile-nav-link"
                :class="{ active: route.path === '/open-platform' }"
                @click="closeMobileNav"
              >
                Access Key
              </NuxtLink>
              <NuxtLink
                to="/docs"
                class="mobile-nav-link"
                :class="{ active: route.path === '/docs' || route.path.startsWith('/docs/') }"
                @click="closeMobileNav"
              >
                API 文档
              </NuxtLink>
            </div>
            <div v-if="toolboxNavItems.length" class="mobile-nav-section">
              <div class="mobile-nav-label">全部工具</div>
              <template v-for="item in toolboxNavItems" :key="item.action || item.href || item.to">
                <button
                  v-if="item.action === 'infinite-canvas'"
                  type="button"
                  class="mobile-nav-link"
                  @click="onOpenInfiniteCanvasMobile"
                >
                  {{ item.label }}
                </button>
                <NuxtLink
                  v-else-if="item.to"
                  :to="item.to"
                  class="mobile-nav-link"
                  :class="{ active: route.path === item.to || route.path.startsWith(item.to + '/') }"
                  @click="closeMobileNav"
                >
                  {{ item.label }}
                </NuxtLink>
              </template>
            </div>
          </nav>
        </aside>
      </div>
    </Teleport>

    <main class="content">
      <slot />
    </main>
  </div>
</template>

<script setup>
import brandLogo from '~/assets/huobao-logo.png'
import { buildVideoNavItems, canSeeSpecialOfferChannel, canUseBlobdrawChannel, canUseComfyH3Channel } from '~/constants/video-channels.js'
import { buildToolboxNavItems } from '~/constants/toolbox-items.js'
import { openInfiniteCanvasHard } from '~/utils/open-infinite-canvas.js'
import { clearDramaPickerCaches } from '~/utils/drama-picker-cache.js'
import { dedicatedChannelPath, dedicatedChannelSlogan, isDedicatedChannelHost } from '~/utils/channel-host.js'

const route = useRoute()
const channelHost = computed(() => isDedicatedChannelHost())
const channelHome = computed(() => dedicatedChannelPath())
const channelSlogan = computed(() => dedicatedChannelSlogan())
const showBrandImage = ref(true)
const {
  user,
  isAdmin,
  canUseReview,
  studioOnly,
  canAccessCampCourse,
  isImpersonating,
  impersonator,
  init,
  logout,
  exitImpersonation,
} = useAuth()
const exitingImpersonation = ref(false)

async function onExitImpersonation() {
  if (exitingImpersonation.value) return
  exitingImpersonation.value = true
  try {
    await exitImpersonation()
    await navigateTo('/settings?tab=users')
  } catch (e) {
    console.error(e)
  } finally {
    exitingImpersonation.value = false
  }
}
const { teams, activeTeamId, selectTeam, canManageTeam, loadActiveTeamMembers } = useTeam()
const { rechargeEnabled } = useRechargeAccess()

const videoMenuOpen = ref(false)
const videoNavRef = ref(null)
const toolboxMenuOpen = ref(false)
const toolboxNavRef = ref(null)
const creditsMenuOpen = ref(false)
const creditsMenuRef = ref(null)
const userMenuOpen = ref(false)
const userMenuRef = ref(null)
const mobileNavOpen = ref(false)
let mobileOverlayMouseDownOnBackdrop = false

const showPricing = computed(() => canSeeSpecialOfferChannel(user.value))
const isVideoRoute = computed(() => route.path === '/videos' || route.path.startsWith('/videos/'))
const isCreditsRoute = computed(() => {
  if (route.path === '/pricing') return true
  if (route.path === '/activity' && route.query.tab === 'credits') return true
  return rechargeEnabled.value && route.path === '/recharge'
})

const videoNavItems = computed(() => buildVideoNavItems({
  includeJimeng: true,
  includeXyq: true,
  includeCoze: true,
  includeBlobdraw: canUseBlobdrawChannel(teams.value),
  includeComfyH3: canUseComfyH3Channel(teams.value),
  isAdmin: isAdmin.value,
  studioOnly: studioOnly.value,
  user: user.value,
  enabledVideoChannels: user.value?.enabled_video_channels,
}))
/** 顶栏并列：生成视频(新) + HappyWan；其余进「更多视频」 */
const PRIMARY_VIDEO_NAV_PATHS = ['/videos/studio', '/videos/happywan']
const primaryVideoNavItems = computed(() =>
  videoNavItems.value.filter((item) => PRIMARY_VIDEO_NAV_PATHS.includes(item.to)),
)
const secondaryVideoNavItems = computed(() =>
  videoNavItems.value.filter((item) => !PRIMARY_VIDEO_NAV_PATHS.includes(item.to)),
)
function isPrimaryVideoNavActive(to) {
  const path = route.path.replace(/\/+$/, '') || '/'
  return path === to || path.startsWith(`${to}/`)
}
const isSecondaryVideoRoute = computed(() => {
  if (!isVideoRoute.value) return false
  return secondaryVideoNavItems.value.some((item) => isPrimaryVideoNavActive(item.to))
})
const toolboxNavItems = computed(() => buildToolboxNavItems({
  isAdmin: isAdmin.value,
  canUseReview: canUseReview.value,
  studioOnly: studioOnly.value,
}))
const isToolboxRoute = computed(() => toolboxNavItems.value.some((item) => {
  if (item.external || !item.to) return false
  return route.path === item.to || route.path.startsWith(item.to + '/')
}))

function onOpenInfiniteCanvas() {
  toolboxMenuOpen.value = false
  openInfiniteCanvasHard()
}

function onOpenInfiniteCanvasMobile() {
  closeMobileNav()
  openInfiniteCanvasHard()
}

function toggleMobileNav() {
  mobileNavOpen.value = !mobileNavOpen.value
  if (mobileNavOpen.value) {
    videoMenuOpen.value = false
    toolboxMenuOpen.value = false
    creditsMenuOpen.value = false
    userMenuOpen.value = false
  }
}

function closeMobileNav() {
  mobileNavOpen.value = false
}

function onMobileOverlayMouseDown(event) {
  mobileOverlayMouseDownOnBackdrop = event.target === event.currentTarget
}

function onMobileOverlayClick(event) {
  if (mobileOverlayMouseDownOnBackdrop && event.target === event.currentTarget) {
    closeMobileNav()
  }
  mobileOverlayMouseDownOnBackdrop = false
}

function toggleVideoMenu() {
  videoMenuOpen.value = !videoMenuOpen.value
  if (videoMenuOpen.value) {
    creditsMenuOpen.value = false
    toolboxMenuOpen.value = false
    userMenuOpen.value = false
  }
}

function closeVideoMenu() {
  videoMenuOpen.value = false
}

function toggleToolboxMenu() {
  toolboxMenuOpen.value = !toolboxMenuOpen.value
  if (toolboxMenuOpen.value) {
    videoMenuOpen.value = false
    creditsMenuOpen.value = false
    userMenuOpen.value = false
  }
}

function closeToolboxMenu() {
  toolboxMenuOpen.value = false
}

function toggleCreditsMenu() {
  creditsMenuOpen.value = !creditsMenuOpen.value
  if (creditsMenuOpen.value) {
    videoMenuOpen.value = false
    toolboxMenuOpen.value = false
    userMenuOpen.value = false
  }
}

function closeCreditsMenu() {
  creditsMenuOpen.value = false
}

function toggleUserMenu() {
  userMenuOpen.value = !userMenuOpen.value
  if (userMenuOpen.value) {
    videoMenuOpen.value = false
    toolboxMenuOpen.value = false
    creditsMenuOpen.value = false
  }
}

function closeUserMenu() {
  userMenuOpen.value = false
}

function onDocumentClick(event) {
  const target = event.target
  if (videoMenuOpen.value) {
    const el = videoNavRef.value
    if (el && !el.contains(target)) closeVideoMenu()
  }
  if (toolboxMenuOpen.value) {
    const el = toolboxNavRef.value
    if (el && !el.contains(target)) closeToolboxMenu()
  }
  if (creditsMenuOpen.value) {
    const el = creditsMenuRef.value
    if (el && !el.contains(target)) closeCreditsMenu()
  }
  if (userMenuOpen.value) {
    const el = userMenuRef.value
    if (el && !el.contains(target)) closeUserMenu()
  }
}

function onDocumentKeydown(event) {
  if (event.key === 'Escape') {
    closeVideoMenu()
    closeToolboxMenu()
    closeCreditsMenu()
    closeUserMenu()
    closeMobileNav()
  }
}

watch(() => route.path, () => {
  closeVideoMenu()
  closeToolboxMenu()
  closeCreditsMenu()
  closeUserMenu()
  closeMobileNav()
})
watch(() => route.query.tab, () => closeCreditsMenu())

watch(mobileNavOpen, (open) => {
  if (typeof document === 'undefined') return
  document.body.style.overflow = open ? 'hidden' : ''
})

function onTeamChange(e) {
  const id = Number(e.target.value)
  if (!id) return
  selectTeam(id)
  clearDramaPickerCaches()
  // 切团队后强制刷新，避免项目下拉/台账缓存串台
  window.location.assign('/')
}

const creditsBalance = computed(() => {
  const value = user.value?.credits_balance
  return Number.isFinite(value) ? value : '—'
})

const creditsBalanceNum = computed(() => {
  const value = Number(user.value?.credits_balance)
  return Number.isFinite(value) ? value : null
})

const CREDITS_LOW_THRESHOLD = 500
const isCreditsLow = computed(() => {
  const n = creditsBalanceNum.value
  return n != null && n < CREDITS_LOW_THRESHOLD
})

onMounted(async () => {
  await init()
  await loadActiveTeamMembers()
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)
})

onUnmounted(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
  if (typeof document !== 'undefined') document.body.style.overflow = ''
})
</script>

<style scoped>
.shell {
  display: flex; flex-direction: column;
  height: 100vh; overflow: hidden;
  background: var(--bg-base);
}

.impersonation-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  padding: 8px 24px;
  background: #7a2e0e;
  color: #fff7ed;
  font-size: 13px;
  line-height: 1.4;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  z-index: 60;
}
.impersonation-banner strong {
  font-weight: 700;
}
.impersonation-banner .btn {
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.14);
  color: #fff7ed;
  border-color: rgba(255, 255, 255, 0.28);
}
.impersonation-banner .btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.22);
}

/* === Header === */
.header {
  display: flex; align-items: center;
  height: 56px; flex-shrink: 0;
  padding: 0 24px;
  background: var(--bg-1);
  border-bottom: 1px solid var(--border);
  gap: 32px;
  position: relative;
  z-index: 50;
  overflow: visible;
}
.channel-slogan {
  flex: 1;
  margin: 0;
  min-width: 0;
  text-align: center;
  font-family: "KaiTi", "STKaiti", "Songti SC", "Noto Serif SC", serif;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.18em;
  line-height: 1.15;
  color: var(--text-0, #1c140c);
  text-shadow: 0 1px 0 rgba(255, 236, 200, 0.45);
}
.channel-slogan::after {
  content: "";
  display: block;
  width: 4.5em;
  height: 2px;
  margin: 5px auto 0;
  border-radius: 999px;
  background: linear-gradient(90deg, transparent, #b8860b, transparent);
}

.header-left { display: flex; align-items: center; gap: 8px; min-width: 0; }

.nav-burger {
  display: none;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  width: 40px;
  height: 40px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-2);
  cursor: pointer;
  flex-shrink: 0;
}
.nav-burger span {
  display: block;
  width: 100%;
  height: 2px;
  border-radius: 1px;
  background: var(--text-0);
  transition: transform 0.18s var(--ease-out), opacity 0.18s;
}
.nav-burger.open span:nth-child(1) {
  transform: translateY(7px) rotate(45deg);
}
.nav-burger.open span:nth-child(2) {
  opacity: 0;
}
.nav-burger.open span:nth-child(3) {
  transform: translateY(-7px) rotate(-45deg);
}

.brand {
  display: flex; align-items: center; gap: 10px;
  background: none; border: none; cursor: pointer; padding: 0;
  text-decoration: none; border-radius: var(--radius);
  transition: opacity 0.15s;
}
.brand:hover { opacity: 0.75; }
.brand-mark {
  width: 32px; height: 32px;
  display: flex; align-items: center; justify-content: center;
  background: var(--bg-2); border-radius: var(--radius);
  border: 1px solid var(--border);
  overflow: hidden;
}
.brand-logo {
  width: 22px;
  height: 22px;
  object-fit: contain;
  display: block;
}
.brand-fallback {
  font-family: var(--font-display);
  font-size: 16px;
  font-weight: 700;
  color: var(--accent-text);
  line-height: 1;
}
.brand-text { display: flex; flex-direction: column; align-items: flex-start; line-height: 1; }
.brand-name {
  font-family: var(--font-display);
  font-size: 15px; font-weight: 700;
  color: var(--text-0);
  letter-spacing: -0.01em;
}
.brand-sub {
  font-size: 10px; font-weight: 500;
  color: var(--text-2); margin-top: 1px;
  letter-spacing: 0.04em;
}

/* Nav */
.header-nav {
  display: flex;
  gap: 2px;
  flex: 1 1 420px;
  min-width: 240px;
  overflow: visible;
  flex-wrap: nowrap;
}
.nav-link {
  display: flex; align-items: center; gap: 6px;
  padding: 8px 12px; border-radius: 8px;
  font-size: 14px; font-weight: 600;
  color: var(--text-1); text-decoration: none;
  background: none;
  border: none;
  box-shadow: none;
  transition: background 0.18s var(--ease-out), color 0.18s var(--ease-out), box-shadow 0.18s var(--ease-out);
  white-space: nowrap;
  flex-shrink: 0;
}
button.nav-link {
  appearance: none;
  -webkit-appearance: none;
  font: inherit;
  cursor: pointer;
  color: var(--text-1);
  background: none;
  border: none;
}
button.nav-link:focus,
button.nav-link:focus-visible {
  outline: none;
}
.nav-link:hover,
button.nav-link:hover {
  background: var(--bg-hover);
  color: var(--text-0);
}
.nav-link.active,
.nav-link.router-link-active,
button.nav-link.active,
button.nav-link.active:hover,
.nav-dropdown.active > .nav-link,
.nav-dropdown.active .nav-dropdown-trigger,
.nav-dropdown.active .nav-dropdown-trigger:hover {
  background: var(--bg-3);
  color: var(--text-0);
  font-weight: 700;
  box-shadow: inset 0 0 0 1px var(--border-strong);
}
.nav-dropdown.open:not(.active) .nav-dropdown-trigger,
.nav-dropdown.open:not(.active) .nav-dropdown-trigger:hover {
  background: var(--bg-hover);
  color: var(--text-0);
}
.header-nav .nav-link.nav-projects,
.header-nav .nav-link.nav-projects.router-link-active,
.header-nav .nav-link.nav-projects.router-link-exact-active,
.header-nav .nav-link.nav-projects.active {
  background: none;
  color: var(--text-1);
  font-weight: 600;
  box-shadow: none;
}
.header-nav .nav-link.nav-projects:hover {
  background: var(--bg-hover);
  color: var(--text-0);
}
.nav-dropdown {
  position: relative;
}
.nav-dropdown-trigger {
  cursor: pointer;
  font: inherit;
}
.nav-dropdown-chevron {
  opacity: 0.55;
  transition: transform 0.18s var(--ease-out);
}
.nav-dropdown.open .nav-dropdown-chevron {
  transform: rotate(180deg);
}
.nav-dropdown-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 80;
  min-width: 220px;
  max-height: min(70vh, 520px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px;
  border-radius: calc(var(--radius) + 2px);
  border: 1px solid var(--border);
  background: var(--bg-1);
  box-shadow: var(--shadow-card, 0 8px 24px rgba(0, 0, 0, 0.12));
}
.nav-dropdown-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  padding: 10px 12px;
  border: none;
  border-radius: var(--radius);
  background: transparent;
  text-align: left;
  text-decoration: none;
  font: inherit;
  color: var(--text-0);
  cursor: pointer;
  transition: background 0.15s;
}
.nav-dropdown-item:hover {
  background: var(--bg-hover);
}
.nav-dropdown-item.active {
  background: var(--bg-3);
  color: var(--text-0);
}
.nav-dropdown-item-label {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
}

.nav-dropdown-item-ref {
  font-size: 11px;
  color: var(--text-2);
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
}

.nav-dropdown-item.active .nav-dropdown-item-ref {
  color: var(--text-1);
  opacity: 0.8;
}

.header-right { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.channel-login {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--text-0, #1c140c);
  color: var(--bg-1, #fff);
  font-size: 13px;
  font-weight: 650;
  text-decoration: none;
  white-space: nowrap;
}
.channel-login:hover { opacity: 0.88; }
.team-select {
  min-width: 120px;
  max-width: 180px;
  padding: 5px 10px;
  border-radius: var(--radius);
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  font-size: 12px;
}
.user-menu {
  display: flex;
  align-items: center;
  gap: 8px;
}
.credits-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  text-decoration: none;
  color: inherit;
}
.credits-badge.is-low {
  border-color: color-mix(in srgb, #e07a3a 50%, var(--border));
  background: color-mix(in srgb, #e07a3a 12%, var(--bg-2));
}
.credits-dropdown { position: relative; }
.credits-dropdown-trigger {
  cursor: pointer;
  font: inherit;
}
.credits-dropdown.open .credits-badge,
.credits-badge:hover { border-color: var(--accent); }
.credits-dropdown.active .credits-badge {
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
  background: var(--accent-bg);
}
.credits-dropdown-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 100;
  min-width: 200px;
  padding: 6px;
  border-radius: calc(var(--radius) + 2px);
  border: 1px solid var(--border);
  background: var(--bg-1);
  box-shadow: var(--shadow-card, 0 8px 24px rgba(0, 0, 0, 0.12));
}
.credits-dropdown-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: var(--radius);
  text-decoration: none;
  color: var(--text-0);
  transition: background 0.15s;
}
.credits-dropdown-item:hover { background: var(--bg-hover); }
.credits-dropdown-item.active {
  background: var(--accent-bg);
  color: var(--accent-text);
}
.credits-dropdown-item-label {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}
.credits-dropdown-item-ref {
  font-size: 11px;
  color: var(--text-2);
  line-height: 1.35;
}
.credits-dropdown-item.active .credits-dropdown-item-ref {
  color: var(--accent-text);
  opacity: 0.8;
}
.credits-label { font-size: 11px; color: var(--text-1); font-weight: 600; }
.credits-value { font-size: 12px; font-weight: 700; color: var(--accent-text); }
.user-dropdown { position: relative; }
.user-dropdown-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 148px;
  padding: 4px 2px;
  border: none;
  background: none;
  cursor: pointer;
  font: inherit;
  color: var(--text-0);
}
.user-dropdown-trigger:hover .user-name {
  color: var(--accent-text);
}
.user-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-0);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.user-dropdown-chevron {
  flex-shrink: 0;
  opacity: 0.55;
  transition: transform 0.18s var(--ease-out);
}
.user-dropdown.open .user-dropdown-chevron {
  transform: rotate(180deg);
}
.user-dropdown-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 100;
  min-width: 220px;
  padding: 8px;
  border-radius: calc(var(--radius) + 2px);
  border: 1px solid var(--border);
  background: var(--bg-1);
  box-shadow: var(--shadow-card, 0 8px 24px rgba(0, 0, 0, 0.12));
}
.user-dropdown-section {
  padding: 6px 8px 10px;
}
.user-dropdown-section + .user-dropdown-section,
.user-dropdown-section + .user-dropdown-item,
.user-dropdown-item + .user-dropdown-section {
  border-top: 1px solid var(--border);
}
.user-dropdown-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-2);
}
.user-dropdown-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.user-dropdown-select {
  width: 100%;
  min-width: 0;
  max-width: none;
  margin-top: 6px;
}
.user-dropdown-item {
  display: block;
  width: 100%;
  margin: 0;
  padding: 10px 12px;
  border: none;
  border-radius: var(--radius);
  background: none;
  color: var(--text-0);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.user-dropdown-item:hover {
  background: var(--bg-hover);
}
.user-dropdown-item.active {
  background: var(--accent-bg);
  color: var(--accent-text);
}

/* Content */
.content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Nuxt 页面根节点需参与 flex 高度链；滚动交给 .page / .studio-feed 自身 */
.content > * {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  display: flex;
  flex-direction: column;
}

/* 设置页为左右分栏，须覆盖上方通用 column 规则（否则侧栏与内容会纵向堆叠） */
.content > :deep(.settings-layout) {
  flex: 1 1 auto;
  flex-direction: row;
  align-items: stretch;
  min-height: 0;
  width: 100%;
  max-height: none;
}

/* 剧本助手：同样覆盖通用 column，否则「历史会话」会整页堆在聊天区上面 */
.content > :deep(.sa-shell) {
  display: grid;
  grid-template-columns: minmax(220px, 260px) minmax(0, 1fr);
  flex-direction: unset;
  align-items: stretch;
  min-height: 0;
  width: 100%;
  max-height: none;
}

/* Mobile nav drawer (teleported to body; keep data-v attrs via scoped) */
.mobile-nav-overlay {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(12, 16, 24, 0.45);
  display: flex;
  justify-content: flex-start;
}
.mobile-nav-drawer {
  width: min(86vw, 320px);
  height: 100%;
  background: var(--bg-1);
  border-right: 1px solid var(--border);
  box-shadow: 8px 0 28px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
  animation: mobileNavIn 0.2s var(--ease-out);
}
@keyframes mobileNavIn {
  from { transform: translateX(-12px); opacity: 0.6; }
  to { transform: translateX(0); opacity: 1; }
}
.mobile-nav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.mobile-nav-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-0);
}
.mobile-nav-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 10px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.mobile-nav-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.mobile-nav-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-2);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 0 10px 4px;
}
.mobile-nav-link {
  display: flex;
  align-items: center;
  width: 100%;
  padding: 11px 12px;
  border: none;
  border-radius: 8px;
  background: none;
  color: var(--text-1);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.mobile-nav-link:hover {
  background: var(--bg-hover);
  color: var(--text-0);
}
.mobile-nav-link.active,
.mobile-nav-link.router-link-active {
  background: var(--bg-3);
  color: var(--text-0);
  font-weight: 700;
  box-shadow: inset 0 0 0 1px var(--border-strong);
}

@media (max-width: 900px) {
  .header {
    padding: 0 12px;
    gap: 10px;
  }
  .nav-burger {
    display: inline-flex;
  }
  .header-nav-desktop {
    display: none;
  }
  .brand-sub {
    display: none;
  }
  .brand-name {
    font-size: 14px;
  }
  .channel-slogan {
    font-size: 15px;
    letter-spacing: 0.06em;
  }
  .channel-slogan::after {
    display: none;
  }
  .credits-label {
    display: none;
  }
  .credits-badge {
    padding: 4px 8px;
  }
  .user-name {
    max-width: 72px;
  }
  .content > :deep(.settings-layout) {
    flex-direction: column;
  }
  .content > :deep(.sa-shell) {
    display: flex;
    flex-direction: column;
    grid-template-columns: none;
  }
}

@media (max-width: 480px) {
  .header {
    padding: 0 8px;
    gap: 6px;
  }
  .brand-text {
    display: none;
  }
  .user-name {
    max-width: 56px;
  }
}
</style>

<style>
/* 在线审片等 mt-* 页面与通用导航同处一个布局，样式随布局加载 */
@import url('~/assets/review.css');
</style>
