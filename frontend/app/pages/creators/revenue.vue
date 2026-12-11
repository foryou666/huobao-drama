<template>
  <CreatorShell title="收益管理" :lead="lead">
    <p v-if="error" class="cr-error">{{ error }}</p>
    <section v-else class="cr-stats">
      <article><span>待结算</span><strong>{{ summary.accrued_yuan }} 元</strong></article>
      <article><span>已打款</span><strong>{{ summary.paid_yuan }} 元</strong></article>
    </section>
    <section class="cr-card">
      <p v-if="!summary.items.length">还没有选用记录。作品进入案例库并被其他用户付费选用后，会出现在这里。</p>
      <article v-for="item in summary.items" :key="item.id" class="cr-row">
        <div>
          <strong>{{ item.order_kind }}</strong>
          <small>{{ item.created_at?.slice(0, 16).replace('T', ' ') }} · 实付 {{ item.order_yuan }} 元</small>
        </div>
        <em>{{ item.status === 'void' ? '已作废' : item.status === 'paid' ? '已打款' : '待结算' }} {{ item.share_yuan }} 元</em>
      </article>
    </section>
  </CreatorShell>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '~/composables/useApi'
import CreatorShell from '~/components/CreatorShell.vue'

const error = ref('')
const summary = reactive({ accrued_yuan: 0, paid_yuan: 0, share_percent: 30, items: [] })
const lead = computed(() => `按选用时实付金额的 ${summary.share_percent}% 计算。体验券抵成 0 元的订单不产生收益。`)

onMounted(async () => {
  try {
    Object.assign(summary, await api.get('/creators/revenue'))
  } catch (err) {
    error.value = err?.message || '读取失败'
  }
})
</script>

<style scoped>
.cr-error { color: #f87171; }
.cr-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
.cr-stats article, .cr-card { padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.cr-stats span, .cr-row small { color: var(--text-3); font-size: 13px; }
.cr-stats strong { display: block; margin-top: 6px; color: var(--text-0); font-size: 24px; }
.cr-row { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
.cr-row strong { display: block; color: var(--text-0); }
.cr-row em { color: var(--text-1); font-style: normal; }
</style>
