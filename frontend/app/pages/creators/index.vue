<template>
  <CreatorShell title="一次入驻，两个产品一起合作" lead="创作者合作同时覆盖婚礼微电影和企业微短剧。用本站做出的片子选进案例库后，两个产品里被选用都有收益。">
    <section class="cr-card">
      <h2>怎么合作</h2>
      <ol>
        <li>填写身份信息和收款账号，阅读并同意授权协议。</li>
        <li>在作品页提交本站已经生成完成的成片。</li>
        <li>平台选用后，同一条作品同时出现在婚礼微电影和企业微短剧的案例里。</li>
        <li>其他用户在任意一个产品里按套餐选用时，都按实付金额的 {{ sharePercent }}% 记到你的收益。</li>
      </ol>
      <p>体验券把 30 秒套餐抵成 0 元时，这次选用不产生收益。</p>
      <div class="cr-actions">
        <NuxtLink class="cr-btn" to="/creators/join">申请入驻</NuxtLink>
        <NuxtLink class="cr-btn cr-btn--ghost" to="/creators/home">我已入驻</NuxtLink>
      </div>
    </section>
  </CreatorShell>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { api } from '~/composables/useApi'
import CreatorShell from '~/components/CreatorShell.vue'

const sharePercent = ref(30)

onMounted(async () => {
  try {
    const meta = await api.get('/creators/meta')
    if (meta?.share_percent != null) sharePercent.value = meta.share_percent
  } catch { /* 用默认比例 */ }
})
</script>

<style scoped>
.cr-card { padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.cr-card h2 { margin: 0 0 12px; color: var(--text-0); }
.cr-card ol { margin: 0; padding-left: 18px; line-height: 1.7; }
.cr-card p { color: var(--text-2); }
.cr-actions { display: flex; gap: 10px; margin-top: 16px; }
.cr-btn { display: inline-flex; padding: 10px 16px; border-radius: 999px; background: var(--text-0); color: var(--bg-base); text-decoration: none; }
.cr-btn--ghost { background: transparent; color: var(--text-0); border: 1px solid var(--border); }
</style>
