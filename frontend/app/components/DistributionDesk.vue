<template>
  <div class="dist-desk">
    <aside class="dist-side">
      <p class="dist-side-kicker">全球发行</p>
      <nav class="dist-nav">
        <NuxtLink to="/distribution" class="dist-nav-link" :class="{ on: path === '/distribution' }">欢迎</NuxtLink>

        <p class="dist-nav-group">内容管理与经营</p>
        <NuxtLink to="/distribution/desk?channel=douyin" class="dist-nav-link" :class="{ on: channelOn('douyin') }">抖音漫剧</NuxtLink>
        <NuxtLink to="/distribution/wind" class="dist-nav-link" :class="{ on: path === '/distribution/wind' }">风向标活动</NuxtLink>
        <NuxtLink to="/distribution/ip" class="dist-nav-link" :class="{ on: path === '/distribution/ip' }">番茄IP改编</NuxtLink>
        <NuxtLink to="/distribution/desk?channel=wechat" class="dist-nav-link" :class="{ on: channelOn('wechat') }">微信漫剧</NuxtLink>
        <NuxtLink to="/distribution/tiktok" class="dist-nav-link" :class="{ on: path === '/distribution/tiktok' }">TikTok漫剧收集</NuxtLink>

        <p class="dist-nav-group">数据中心</p>
        <NuxtLink to="/distribution/data?platform=douyin" class="dist-nav-link" :class="{ on: dataOn('douyin') }">抖音漫剧数据</NuxtLink>
        <NuxtLink to="/distribution/data?platform=hongguo" class="dist-nav-link" :class="{ on: dataOn('hongguo') }">红果漫剧数据</NuxtLink>
        <NuxtLink to="/distribution/data?platform=tiktok" class="dist-nav-link" :class="{ on: dataOn('tiktok') }">TikTok漫剧数据</NuxtLink>
        <NuxtLink to="/distribution/data?platform=channels" class="dist-nav-link" :class="{ on: dataOn('channels') }">视频号剧集数据</NuxtLink>

        <p class="dist-nav-group">结算中心</p>
        <NuxtLink to="/distribution/revenue" class="dist-nav-link" :class="{ on: path === '/distribution/revenue' }">收入详情</NuxtLink>
        <NuxtLink to="/distribution/notice" class="dist-nav-link" :class="{ on: path === '/distribution/notice' }">结算公示</NuxtLink>
        <NuxtLink to="/distribution/withdraw" class="dist-nav-link" :class="{ on: path === '/distribution/withdraw' }">提现管理</NuxtLink>

        <p class="dist-nav-group">个人中心</p>
        <NuxtLink to="/distribution/account" class="dist-nav-link" :class="{ on: path === '/distribution/account' }">账户信息</NuxtLink>
        <NuxtLink to="/distribution/team" class="dist-nav-link" :class="{ on: path === '/distribution/team' }">团员邀请</NuxtLink>
        <NuxtLink to="/distribution/channels" class="dist-nav-link" :class="{ on: path === '/distribution/channels' }">抖音账号管理</NuxtLink>
        <NuxtLink v-if="isAdmin" to="/distribution/admin" class="dist-nav-link" :class="{ on: path === '/distribution/admin' }">审核台</NuxtLink>
      </nav>
    </aside>
    <div class="dist-main">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '~/composables/useAuth'

const route = useRoute()
const { isAdmin } = useAuth()
const path = computed(() => route.path)

function channelOn(channel) {
  return route.path === '/distribution/desk' && String(route.query.channel || 'douyin') === channel
}

function dataOn(platform) {
  return route.path === '/distribution/data' && String(route.query.platform || '') === platform
}
</script>

<style scoped>
.dist-desk {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  max-height: 100% !important;
  width: 100%;
  display: flex !important;
  flex-direction: row !important;
  overflow: hidden !important;
  background: var(--bg-base);
  color: var(--text-1);
}
.dist-side {
  width: 220px;
  flex-shrink: 0;
  overflow: auto;
  border-right: 1px solid var(--border);
  background: var(--bg-1);
  padding: 16px 12px 28px;
}
.dist-side-kicker {
  margin: 0 8px 12px;
  color: var(--accent-text);
  font-size: 12px;
  letter-spacing: 0.08em;
}
.dist-nav { display: grid; gap: 2px; }
.dist-nav-group {
  margin: 14px 8px 4px;
  color: var(--text-2);
  font-size: 12px;
}
.dist-nav-link {
  display: block;
  padding: 7px 10px;
  border-radius: 8px;
  color: var(--text-1);
  text-decoration: none;
  font-size: 14px;
}
.dist-nav-link.on,
.dist-nav-link:hover {
  background: var(--bg-2);
  color: var(--text-0);
}
.dist-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}
@media (max-width: 860px) {
  .dist-desk { flex-direction: column !important; }
  .dist-side { width: 100%; max-height: 220px; border-right: 0; border-bottom: 1px solid var(--border); }
}
</style>
