<template>
  <div class="mt-shell">
    <div class="mt-main">
      <header class="mt-top">
        <span class="mt-brand">在线审片</span>
        <span class="mt-user">{{ displayName }}</span>
      </header>
      <div class="mt-body">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
const { user, init, ready } = useAuth()
const displayName = computed(() => user.value?.display_name || user.value?.username || '访客')

onMounted(async () => {
  if (!ready.value) await init()
})
</script>

<style>
@import url('~/assets/review.css');
</style>
