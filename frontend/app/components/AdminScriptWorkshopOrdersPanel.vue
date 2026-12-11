<template>
  <div class="settings-scroll admin-sw-orders">
    <div class="settings-head">
      <h2 class="settings-title">剧本工场订单</h2>
      <p class="settings-desc">
        用户购买剧本后进入「待人工确权」。确权完成后可标记为已下发；取消不会自动退积分，需另行处理。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="records-filters">
        <select v-model="filterStatus" class="input" @change="reload">
          <option value="pending_rights">待人工确权</option>
          <option value="fulfilled">已下发</option>
          <option value="cancelled">已取消</option>
          <option value="all">全部状态</option>
        </select>
        <input
          v-model="keyword"
          class="input records-keyword"
          type="search"
          placeholder="搜索订单号 / 剧名 / 用户ID…"
          @keydown.enter="reload"
        />
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '加载中…' : '查询' }}
        </button>
      </div>

      <div v-if="loading && !items.length" class="dim records-empty">加载中…</div>
      <div v-else-if="!items.length" class="dim records-empty">暂无订单</div>
      <div v-else class="records-table-wrap">
        <table class="records-table">
          <thead>
            <tr>
              <th>时间</th>
              <th>用户</th>
              <th>剧本</th>
              <th>档位</th>
              <th>积分</th>
              <th>状态</th>
              <th>订单号</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.id">
              <td class="dim">{{ formatTime(item.created_at) }}</td>
              <td>
                <div>{{ item.display_name || item.username || `用户#${item.user_id}` }}</div>
                <div class="dim mono">#{{ item.user_id }}</div>
              </td>
              <td>
                <div>{{ item.script_title }}</div>
                <div class="dim">ID {{ item.script_id }}</div>
              </td>
              <td>{{ item.tier_label }} · ¥{{ item.price_yuan }}</td>
              <td class="mono">{{ Number(item.credits_cost || 0).toLocaleString() }}</td>
              <td>
                <span class="tag" :class="statusClass(item.status)">{{ item.status_label }}</span>
              </td>
              <td class="mono records-prompt" :title="item.order_no">{{ item.order_no }}</td>
              <td class="ops">
                <button
                  v-if="item.status === 'pending_rights'"
                  type="button"
                  class="btn btn-sm"
                  :disabled="busyId === item.id"
                  @click="mark(item, 'fulfilled')"
                >确权下发</button>
                <button
                  v-if="item.status === 'pending_rights'"
                  type="button"
                  class="btn btn-ghost btn-sm"
                  :disabled="busyId === item.id"
                  @click="mark(item, 'cancelled')"
                >取消</button>
                <span v-if="item.status !== 'pending_rights'" class="dim">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="dim records-stats">共 {{ total }} 条</p>
    </section>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { ipLibraryAPI } from '~/composables/useApi'

const loading = ref(false)
const items = ref([])
const total = ref(0)
const keyword = ref('')
const filterStatus = ref('pending_rights')
const busyId = ref(0)

function formatTime(v) {
  if (!v) return '—'
  try { return new Date(v).toLocaleString() } catch { return String(v) }
}
function statusClass(status) {
  if (status === 'fulfilled') return 'ok'
  if (status === 'cancelled') return 'bad'
  return 'warn'
}

async function reload() {
  loading.value = true
  try {
    const data = await ipLibraryAPI.adminOrders({
      status: filterStatus.value,
      q: keyword.value.trim(),
      limit: 100,
      offset: 0,
    })
    items.value = Array.isArray(data?.items) ? data.items : []
    total.value = Number(data?.total) || items.value.length
  } catch (err) {
    toast.error(err?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

async function mark(item, status) {
  const ok = window.confirm(status === 'fulfilled'
    ? `确认已人工确权并下发《${item.script_title}》？`
    : `确认取消订单 ${item.order_no}？（不会自动退积分）`)
  if (!ok) return
  busyId.value = item.id
  try {
    await ipLibraryAPI.adminUpdateOrder(item.id, { status })
    toast.success(status === 'fulfilled' ? '已标记下发' : '已取消')
    await reload()
  } catch (err) {
    toast.error(err?.message || '更新失败')
  } finally {
    busyId.value = 0
  }
}

onMounted(() => reload())
</script>

<style scoped>
.records-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.records-keyword { min-width: 220px; flex: 1; }
.records-table-wrap { overflow: auto; }
.records-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.records-table th,
.records-table td {
  padding: 10px 8px;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}
.records-empty { padding: 24px 0; }
.records-stats { margin-top: 12px; font-size: 12px; }
.ops { display: flex; gap: 6px; flex-wrap: wrap; }
.tag.ok { background: rgba(34,197,94,.15); color: #86efac; }
.tag.warn { background: rgba(245,196,81,.15); color: #f5c451; }
.tag.bad { background: rgba(248,113,113,.15); color: #fca5a5; }
</style>
