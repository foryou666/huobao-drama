<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>结算公示</h1>
        <p>按月汇总已经入账的结算。创作者看到的是自己的 70%，平台结算额写在旁边。</p>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <p v-if="!items.length" class="dim">还没有月结公示。收入记入之后，会按月份出现在这里。</p>
      <table v-else class="dist-table">
        <thead>
          <tr>
            <th>月份</th>
            <th>笔数</th>
            <th>平台结算</th>
            <th>创作者收益</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.month">
            <td>{{ item.month }}</td>
            <td>{{ item.count }}</td>
            <td>¥{{ yuan(item.gross_cents) }}</td>
            <td>¥{{ yuan(item.creator_cents) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'

const items = ref([])
const error = ref('')

function yuan(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}

onMounted(async () => {
  try {
    const res = await distributionAPI.notices()
    items.value = res.items || []
  } catch (err) {
    error.value = err?.message || '公示加载失败'
  }
})
</script>

<style scoped>
.dist-page { max-width: 860px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 16px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; }
</style>
