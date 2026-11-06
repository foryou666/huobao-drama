<template>
  <div class="settings-scroll admin-recharge-records">
    <div class="settings-head">
      <h2 class="settings-title">充值记录</h2>
      <p class="settings-desc">
        查看微信 / 支付宝线上充值订单。默认展示已支付成功记录，可切换全部状态。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="quota-summary">
        <div class="quota-stat">
          <span class="dim">已支付笔数</span>
          <strong>{{ summary.paid_count ?? 0 }}</strong>
        </div>
        <div class="quota-stat">
          <span class="dim">已支付金额</span>
          <strong>¥{{ formatYuan(summary.paid_amount_yuan) }}</strong>
        </div>
        <div class="quota-stat">
          <span class="dim">已到账积分</span>
          <strong>{{ summary.paid_credits ?? 0 }}</strong>
        </div>
      </div>
    </section>

    <section class="setup-panel card">
      <div class="records-filters">
        <select v-model="filterProvider" class="input" @change="reload">
          <option value="all">全部渠道</option>
          <option value="wechat">微信</option>
          <option value="alipay">支付宝</option>
        </select>
        <select v-model="filterStatus" class="input" @change="reload">
          <option value="paid">已支付</option>
          <option value="pending">待支付</option>
          <option value="failed">失败</option>
          <option value="all">全部状态</option>
        </select>
        <input
          v-model="keyword"
          class="input records-keyword"
          type="search"
          placeholder="搜索用户名 / 订单号 / 流水号…"
          @keydown.enter="reload"
        />
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '加载中…' : '查询' }}
        </button>
      </div>

      <div v-if="loading && !items.length" class="dim records-empty">加载中…</div>
      <div v-else-if="!items.length" class="dim records-empty">暂无充值记录</div>
      <div v-else class="records-table-wrap">
        <table class="records-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>用户</th>
              <th>渠道</th>
              <th>金额</th>
              <th>积分</th>
              <th>状态</th>
              <th>订单号</th>
              <th>流水号</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="dim">{{ formatTime(item.paid_at || item.created_at) }}</td>
              <td>
                <div>{{ item.display_name || item.username || '—' }}</div>
                <div v-if="item.username && item.display_name" class="dim mono">{{ item.username }}</div>
              </td>
              <td>
                <span class="tag" :class="providerClass(item.provider)">{{ providerLabel(item.provider) }}</span>
              </td>
              <td class="mono">¥{{ formatYuan(item.amount_yuan) }}</td>
              <td class="mono">{{ item.credits }}</td>
              <td>
                <span class="tag" :class="statusClass(item.status)">{{ statusLabel(item.status) }}</span>
              </td>
              <td class="mono records-prompt" :title="item.order_no">{{ item.order_no }}</td>
              <td class="mono dim records-prompt" :title="item.wx_transaction_id || ''">
                {{ item.wx_transaction_id || '—' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="pagination.has_more" class="records-more">
        <button type="button" class="btn btn-sm" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? '加载中…' : '加载更多' }}
        </button>
      </div>
      <p class="dim records-stats">共 {{ pagination.total || 0 }} 条</p>
    </section>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { paymentsAPI } from '~/composables/useApi'

const loading = ref(false)
const loadingMore = ref(false)
const items = ref([])
const keyword = ref('')
const filterProvider = ref('all')
const filterStatus = ref('paid')
const summary = reactive({
  paid_count: 0,
  paid_amount_yuan: 0,
  paid_credits: 0,
})
const pagination = reactive({
  total: 0,
  limit: 50,
  offset: 0,
  has_more: false,
})

function formatTime(s) {
  if (!s) return '—'
  return new Date(s).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatYuan(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return '0'
  return n % 1 === 0 ? String(n) : n.toFixed(2)
}

function providerLabel(p) {
  if (p === 'wechat') return '微信'
  if (p === 'alipay') return '支付宝'
  return p || '—'
}

function providerClass(p) {
  if (p === 'wechat') return 'tag-success'
  if (p === 'alipay') return 'tag-accent'
  return ''
}

function statusLabel(s) {
  if (s === 'paid') return '已支付'
  if (s === 'pending') return '待支付'
  if (s === 'failed') return '失败'
  return s || '—'
}

function statusClass(s) {
  if (s === 'paid') return 'tag-success'
  if (s === 'failed') return 'tag-danger'
  return ''
}

async function fetchPage(offset, append) {
  const res = await paymentsAPI.adminOrders({
    provider: filterProvider.value,
    status: filterStatus.value,
    q: keyword.value.trim() || undefined,
    limit: pagination.limit,
    offset,
  })
  const nextItems = res.items || []
  items.value = append ? [...items.value, ...nextItems] : nextItems
  Object.assign(pagination, {
    total: res.pagination?.total ?? nextItems.length,
    limit: res.pagination?.limit ?? pagination.limit,
    offset: res.pagination?.offset ?? offset,
    has_more: !!res.pagination?.has_more,
  })
  Object.assign(summary, {
    paid_count: res.summary?.paid_count ?? 0,
    paid_amount_yuan: res.summary?.paid_amount_yuan ?? 0,
    paid_credits: res.summary?.paid_credits ?? 0,
  })
}

async function reload() {
  loading.value = true
  try {
    await fetchPage(0, false)
  } catch (e) {
    toast.error(e.message || '加载失败')
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (loadingMore.value || !pagination.has_more) return
  loadingMore.value = true
  try {
    await fetchPage(items.value.length, true)
  } catch (e) {
    toast.error(e.message || '加载失败')
  } finally {
    loadingMore.value = false
  }
}

onMounted(reload)
</script>

<style scoped>
.quota-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 28px;
}
.quota-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 100px;
}
.quota-stat strong {
  font-size: 1.25rem;
}
.records-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.records-keyword {
  min-width: 220px;
  flex: 1;
}
.records-empty {
  padding: 24px 0;
  text-align: center;
}
.records-table-wrap {
  overflow-x: auto;
}
.records-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.records-table th,
.records-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border, #2a2a2a);
  text-align: left;
  vertical-align: top;
}
.records-table th {
  color: var(--muted, #888);
  font-weight: 500;
  white-space: nowrap;
}
.records-prompt {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.records-more {
  margin-top: 12px;
}
.records-stats {
  margin-top: 8px;
}
</style>
