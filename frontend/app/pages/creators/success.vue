<template>
  <CreatorShell title="入驻成功" lead="身份信息已记下。接下来把本站成片提交到案例库。">
    <section class="cr-card">
      <p>一次入驻同时合作两个产品。平台选用后，同一条作品会出现在婚礼微电影和企业微短剧里。任一产品被付费选用，收益都记在你的收益页。</p>
      <div class="cr-actions">
        <NuxtLink class="cr-btn" to="/creators/home">进入创作者主页</NuxtLink>
        <NuxtLink class="cr-btn cr-btn--ghost" to="/creators/works">去提交作品</NuxtLink>
      </div>
    </section>
  </CreatorShell>
</template>

<script setup>
import CreatorShell from '~/components/CreatorShell.vue'
</script>

<style scoped>
.cr-card { padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); color: var(--text-1); }
.cr-actions { display: flex; gap: 10px; margin-top: 16px; }
.cr-btn { display: inline-flex; padding: 10px 16px; border-radius: 999px; background: var(--text-0); color: var(--bg-base); text-decoration: none; }
.cr-btn--ghost { background: transparent; color: var(--text-0); border: 1px solid var(--border); }
</style>
