<template>
  <CreatorShell title="创作者主页" :lead="profile ? `${profile.real_name} · 证件 ${profile.id_number}` : '还没有入驻'">
    <section v-if="error" class="cr-card">
      <p>{{ error }}</p>
      <NuxtLink class="cr-btn" to="/creators/join">去入驻</NuxtLink>
    </section>
    <section v-else-if="profile" class="cr-grid">
      <article class="cr-card">
        <h2>账号</h2>
        <p>状态：{{ profile.status === 'active' ? '合作中' : '已暂停' }}</p>
        <p>手机：{{ profile.phone }}</p>
        <p>收款：{{ profile.payout_name }} · {{ profile.payout_account }}</p>
        <p>分成：其他用户选用后，按实付金额的 {{ profile.share_percent }}% 记收益。</p>
      </article>
      <article class="cr-card">
        <h2>接下来</h2>
        <p>作品列表里可以提交本站成片，也可以看审核进度。</p>
        <div class="cr-actions">
          <NuxtLink class="cr-btn" to="/creators/works">作品列表</NuxtLink>
          <NuxtLink class="cr-btn cr-btn--ghost" to="/creators/revenue">收益管理</NuxtLink>
        </div>
      </article>
    </section>
  </CreatorShell>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { api } from '~/composables/useApi'
import CreatorShell from '~/components/CreatorShell.vue'

const profile = ref(null)
const error = ref('')

onMounted(async () => {
  try {
    const res = await api.get('/creators/me')
    profile.value = res?.profile || null
    if (!profile.value) error.value = '还没有入驻。'
  } catch (err) {
    error.value = err?.message || '读取失败'
  }
})
</script>

<style scoped>
.cr-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.cr-card { padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.cr-card h2 { margin: 0 0 8px; color: var(--text-0); font-size: 18px; }
.cr-card p { margin: 6px 0; color: var(--text-2); }
.cr-actions { display: flex; gap: 10px; margin-top: 12px; }
.cr-btn { display: inline-flex; padding: 10px 16px; border-radius: 999px; background: var(--text-0); color: var(--bg-base); text-decoration: none; }
.cr-btn--ghost { background: transparent; color: var(--text-0); border: 1px solid var(--border); }
@media (max-width: 720px) { .cr-grid { grid-template-columns: 1fr; } }
</style>
