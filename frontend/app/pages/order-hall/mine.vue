<template>
  <div class="oh-page">
    <NuxtLink to="/order-hall" class="oh-back">← 返回接单大厅</NuxtLink>
    <header class="oh-header">
      <div>
        <h1>我的接单</h1>
        <p>报名、试稿、中标和交付进度都在这里。接单结算和全球发行共用一个钱包，在提现页统一申请。</p>
      </div>
      <NuxtLink to="/distribution/withdraw" class="btn btn-primary">去提现</NuxtLink>
    </header>
    <p v-if="error" class="oh-error">{{ error }}</p>

    <section class="oh-stats">
      <article><span>评级</span><strong>{{ data.producer?.level ? `${data.producer.level} 级` : '未评级' }}</strong></article>
      <article><span>报名中</span><strong>{{ count(['applied', 'submitted']) }}</strong></article>
      <article><span>已中标</span><strong>{{ count(['awarded']) }}</strong></article>
      <article><span>接单累计收入</span><strong class="money">¥{{ yuan(data.earned_cents) }}</strong></article>
    </section>

    <section class="oh-card">
      <div class="oh-card-head">
        <h2>项目</h2>
        <div class="oh-tabs">
          <button v-for="tab in tabs" :key="tab.id" type="button" :class="{ active: tab.id === filter }" @click="filter = tab.id">{{ tab.label }}</button>
        </div>
      </div>
      <p v-if="!filtered.length" class="dim">这里还没有项目。<NuxtLink to="/order-hall">去大厅看看</NuxtLink></p>
      <table v-else class="oh-table">
        <thead><tr><th>项目</th><th>合作方式</th><th>我的状态</th><th>进度</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in filtered" :key="item.application.id">
            <td><strong>{{ item.project.title }}</strong><small>{{ item.project.code }} · {{ scaleLabel(item.project) }}</small></td>
            <td>{{ labelOf(meta?.modes, item.project.mode) }}<small>{{ priceLine(item.project) }}</small></td>
            <td>
              <span class="oh-pill" :data-status="item.application.status">{{ labelOf(meta?.application_statuses, item.application.status) }}</span>
              <small v-if="item.application.review_note">{{ item.application.review_note }}</small>
            </td>
            <td>
              <template v-if="item.progress">
                {{ item.progress.accepted }}/{{ item.progress.total }} 集已验收
                <small v-if="item.progress.rejected" class="warn">{{ item.progress.rejected }} 集需返修</small>
                <small v-if="item.project.due_at">截止 {{ formatDate(item.project.due_at) }}</small>
              </template>
              <span v-else class="dim">{{ labelOf(meta?.project_statuses, item.project.status) }}</span>
            </td>
            <td><NuxtLink :to="`/order-hall/${item.project.id}`">打开</NuxtLink></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="oh-card">
      <h2>结算记录</h2>
      <p v-if="!data.settlements?.length" class="dim">还没有结算记录。</p>
      <table v-else class="oh-table">
        <thead><tr><th>时间</th><th>项目</th><th>类型</th><th>金额</th><th>说明</th></tr></thead>
        <tbody>
          <tr v-for="item in data.settlements" :key="item.id" :class="{ void: item.status === 'void' }">
            <td>{{ formatTime(item.created_at) }}</td>
            <td>{{ item.project_title }}</td>
            <td>{{ labelOf(meta?.settlement_kinds, item.kind) }}{{ item.month ? ` · ${item.month}` : '' }}</td>
            <td :class="{ neg: item.amount_cents < 0 }">¥{{ yuan(item.amount_cents) }}</td>
            <td>{{ item.status === 'void' ? '已作废' : item.note }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { orderHallAPI } from '~/composables/useApi'
import { formatDate, formatTime, labelOf, priceLine, scaleLabel, yuan } from '~/utils/order-hall'

const meta = ref(null)
const data = ref({ items: [], settlements: [], earned_cents: 0 })
const error = ref('')
const filter = ref('active')
const tabs = [
  { id: 'active', label: '进行中' },
  { id: 'awarded', label: '已中标' },
  { id: 'all', label: '全部' },
]

const filtered = computed(() => (data.value.items || []).filter((item) => {
  const status = item.application.status
  if (filter.value === 'active') return ['applied', 'submitted', 'awarded'].includes(status) && item.project.status !== 'completed'
  if (filter.value === 'awarded') return status === 'awarded'
  return true
}))

function count(statuses) {
  return (data.value.items || []).filter((item) => statuses.includes(item.application.status)).length
}

onMounted(async () => {
  try {
    const [metaRes, mine] = await Promise.all([orderHallAPI.meta(), orderHallAPI.mine()])
    meta.value = metaRes
    data.value = mine
  } catch (err) {
    error.value = err?.message || '我的接单加载失败'
  }
})
</script>

<style scoped>
/* layout .content 限高且 overflow:hidden，页面根节点必须自己滚 */
.oh-page {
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
  padding: 20px 20px 80px;
  color: var(--text-1);
  --oh-accent: #f97316;
}
.oh-back { color: var(--accent-text); font-size: 13px; }
.oh-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.oh-header h1 { margin: 12px 0 6px; color: var(--text-0); }
.oh-header p, .dim { margin: 0; color: var(--text-2); }
.oh-error { color: #f87171; }
.oh-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 18px 0; }
.oh-stats article { padding: 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-1); }
.oh-stats span { display: block; color: var(--text-2); font-size: 12px; }
.oh-stats strong { color: var(--text-0); font-size: 20px; }
.oh-stats .money { color: var(--oh-accent); }
.oh-card { margin-top: 14px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.oh-card h2 { margin: 0 0 10px; color: var(--text-0); font-size: 16px; }
.oh-card-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
.oh-card-head h2 { margin: 0; }
.oh-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 10px; background: var(--bg-2); }
.oh-tabs button { border: 0; padding: 5px 12px; border-radius: 8px; background: transparent; color: var(--text-2); cursor: pointer; font-size: 13px; }
.oh-tabs button.active { background: var(--oh-accent); color: #fff; }
.oh-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.oh-table th, .oh-table td { padding: 9px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.oh-table small { display: block; margin-top: 2px; color: var(--text-2); }
.oh-table small.warn { color: #f87171; }
.oh-table tr.void td { opacity: 0.5; text-decoration: line-through; }
.oh-table .neg { color: #f87171; }
.oh-pill { padding: 2px 8px; border-radius: 999px; background: var(--bg-2); font-size: 12px; }
.oh-pill[data-status="awarded"] { color: #34d399; }
.oh-pill[data-status="not_selected"], .oh-pill[data-status="withdrawn"] { color: var(--text-2); }
.oh-pill[data-status="submitted"] { color: #fbbf24; }
@media (max-width: 760px) { .oh-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
