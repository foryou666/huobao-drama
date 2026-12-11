<template>
  <DistributionDesk>
  <div class="dist-page">
    <header class="dist-head">
      <div>
        <NuxtLink to="/distribution" class="dist-back">返回全球发行</NuxtLink>
        <h1>收入详情</h1>
        <p>金额是各平台核对后的实际结算。创作者拿到其中 70%，发行服务费 30%。</p>
      </div>
      <p class="dist-sum">当前筛选 <strong>¥{{ yuan(total) }}</strong></p>
    </header>
    <p v-if="error" class="dist-error">{{ error }}</p>
    <div class="dist-filters">
      <input v-model="keyword" class="input" placeholder="剧名" @change="load" />
      <input v-model="month" class="input" type="month" @change="load" />
      <select v-model="platformId" class="input" @change="load">
        <option value="">全部平台</option>
        <option v-for="item in platforms" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
      <button type="button" class="btn" @click="reset">重置</button>
    </div>
    <p v-if="!items.length" class="dim">还没有入账。剧目上线并完成月结后，全球发行会把账单记到这里。</p>
    <table v-else class="dist-table">
      <thead>
        <tr>
          <th>月份</th>
          <th>剧目</th>
          <th>平台</th>
          <th>结算周期</th>
          <th>平台结算</th>
          <th>你的收益</th>
          <th>状态</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in items" :key="item.id">
          <td>{{ item.month }}</td>
          <td>{{ item.title_name }}</td>
          <td>{{ item.platform_name }}</td>
          <td>按月结算</td>
          <td>¥{{ yuan(item.gross_cents) }}</td>
          <td>¥{{ yuan(item.creator_cents) }}</td>
          <td>{{ item.status === 'confirmed' ? '已入账' : item.status }}</td>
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
const total = ref(0)
const platforms = ref([])
const keyword = ref('')
const month = ref('')
const platformId = ref('')
const error = ref('')

function yuan(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}

async function load() {
  error.value = ''
  try {
    const res = await distributionAPI.revenues({
      month: month.value,
      platform_id: platformId.value,
      q: keyword.value.trim(),
    })
    items.value = res.items || []
    total.value = res.total_creator_cents || 0
  } catch (err) {
    error.value = err?.message || '收益加载失败'
  }
}

function reset() {
  keyword.value = ''
  month.value = ''
  platformId.value = ''
  load()
}

onMounted(async () => {
  try {
    const meta = await distributionAPI.meta()
    platforms.value = meta.platforms || []
  } catch { /* 筛选项失败不挡列表 */ }
  await load()
})
</script>

<style scoped>
/* layout .content 限高且 overflow:hidden，页面根节点必须自己滚 */
.dist-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 28px 20px 72px;
  color: var(--text-1);
}
.dist-back { color: var(--accent-text); font-size: 13px; }
.dist-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; }
.dist-head h1 { margin: 8px 0; color: var(--text-0); }
.dist-head p { margin: 0; color: var(--text-2); }
.dist-sum strong { color: var(--text-0); font-size: 22px; }
.dist-filters { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0; }
.dist-filters .input { width: auto; min-width: 140px; }
.dist-error { color: #f87171; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; }
</style>
