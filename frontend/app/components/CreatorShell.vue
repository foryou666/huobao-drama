<template>
  <div class="cr-page">
    <header class="cr-head">
      <div>
        <p class="cr-kicker">创作者合作</p>
        <h1>{{ title }}</h1>
        <p v-if="lead">{{ lead }}</p>
      </div>
      <nav>
        <NuxtLink to="/creators">介绍</NuxtLink>
        <NuxtLink to="/creators/join">入驻</NuxtLink>
        <NuxtLink to="/creators/home">主页</NuxtLink>
        <NuxtLink to="/creators/works">作品</NuxtLink>
        <NuxtLink to="/creators/revenue">收益</NuxtLink>
      </nav>
    </header>
    <slot />
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  lead: { type: String, default: '' },
})
</script>

<style scoped>
.cr-page { max-width: 880px; margin: 0 auto; padding: 28px 20px 72px; color: var(--text-1); }
.cr-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; margin-bottom: 20px; }
.cr-kicker { margin: 0 0 6px; color: var(--text-3); font-size: 12px; letter-spacing: 0.08em; }
.cr-head h1 { margin: 0; color: var(--text-0); font-size: 28px; }
.cr-head p { margin: 8px 0 0; color: var(--text-2); }
.cr-head nav { display: flex; flex-wrap: wrap; gap: 8px; }
.cr-head a { color: var(--text-1); text-decoration: none; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border); }
.cr-head a.router-link-active { color: var(--text-0); border-color: var(--text-0); }
@media (max-width: 720px) { .cr-head { flex-direction: column; align-items: flex-start; } }
</style>
