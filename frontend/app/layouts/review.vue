<template>
  <div class="mt-shell">
    <aside class="mt-rail">
      <template v-if="!isGuestShare">
        <NuxtLink to="/review" class="mt-rail-item" :class="{ active: isProjects }" title="项目">
          <span class="mt-rail-ico">项</span>
          <span>项目</span>
        </NuxtLink>
        <NuxtLink to="/videos/jimeng-new" class="mt-rail-item" title="返回创作">
          <span class="mt-rail-ico">创</span>
          <span>创作</span>
        </NuxtLink>
      </template>
      <div v-else class="mt-rail-item active" title="分享审片">
        <span class="mt-rail-ico">审</span>
        <span>分享</span>
      </div>
    </aside>
    <div class="mt-main">
      <header class="mt-top">
        <div class="mt-brand">在线审片</div>
        <div class="mt-top-right">
          <span class="mt-user">{{ displayName }}</span>
        </div>
      </header>
      <div class="mt-body">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
const route = useRoute()
const { user, init, ready } = useAuth()
const isGuestShare = computed(() => route.path.startsWith('/s/'))
const isProjects = computed(() => route.path.startsWith('/review'))
const displayName = computed(() => user.value?.display_name || user.value?.username || (isGuestShare.value ? '访客' : '审片人'))

onMounted(async () => {
  if (!ready.value) await init()
})
</script>

<style>
@import url('~/assets/review.css');
</style>
