<template>
  <div class="mt-body-fill mt-page">
    <section class="mt-content">
      <div class="mt-page-head">
        <div>
          <h1>在线审片</h1>
          <p>{{ summary.total || 0 }} 个项目 · {{ summary.pending || 0 }} 个待审版本</p>
        </div>
      </div>

      <div class="mt-content-head">
        <div class="mt-tabs">
          <button type="button" class="mt-tab" :class="{ active: tab === 'all' }" @click="tab = 'all'">
            <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.6" cy="6" r="1" /><circle cx="3.6" cy="12" r="1" /><circle cx="3.6" cy="18" r="1" /></svg>
            全部项目
          </button>
          <button type="button" class="mt-tab" :class="{ active: tab === 'pending' }" @click="openPending">
            <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h5l2 3h4l2-3h5" /><path d="M5.5 5h13l2.5 7v6a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2v-6z" /></svg>
            待审看板
            <span v-if="summary.pending" class="mt-badge pending">{{ summary.pending }}</span>
          </button>
          <button type="button" class="mt-tab" :class="{ active: tab === 'starred' }" @click="tab = 'starred'">
            <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.8l2.6 5.2 5.7.8-4.1 4.1 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4.1 5.7-.8z" /></svg>
            星标项目
          </button>
          <button type="button" class="mt-tab" :class="{ active: tab === 'inbox' }" @click="openInbox">
            <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 9a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6" /><path d="M10.4 20a2 2 0 0 0 3.2 0" /></svg>
            通知
            <span v-if="unreadCount" class="mt-badge pending">{{ unreadCount }}</span>
          </button>
          <button type="button" class="mt-tab" :class="{ active: tab === 'todo' }" @click="openTodo">
            <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 12.2l2.6 2.6L16 9.4" /></svg>
            待办
            <span v-if="todoPending" class="mt-badge pending">{{ todoPending }}</span>
          </button>
          <button type="button" class="mt-tab" :class="{ active: tab === 'reports' }" @click="openReports">
            <svg class="mt-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20v-4" /></svg>
            报表
          </button>
        </div>
        <div class="mt-actions">
          <input v-if="tab !== 'pending'" v-model="keyword" class="mt-search" type="search" placeholder="搜索项目">
          <button type="button" class="mt-btn" :disabled="loading" @click="refresh">
            <svg class="mt-btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.6 6.3" /><path d="M20 5v6h-6" /></svg>
            刷新
          </button>
        </div>
      </div>

      <p v-if="error" class="mt-hint">{{ error }}</p>

      <template v-if="tab === 'inbox'">
        <div style="display:flex;justify-content:flex-end;margin-bottom:10px">
          <button type="button" class="mt-btn" :disabled="!unreadCount" @click="markAllRead">全部已读</button>
        </div>
        <div v-if="loading" class="mt-empty">加载中…</div>
        <div v-else-if="!notifications.length" class="mt-empty">暂无通知</div>
        <div v-else class="mt-share-list">
          <button
            v-for="n in notifications"
            :key="n.id"
            type="button"
            class="mt-share-row"
            style="width:100%;text-align:left;cursor:pointer"
            @click="openNotification(n)"
          >
            <div class="mt-share-main">
              <strong>{{ n.title }}</strong>
              <div class="mt-file-sub">
                <span>{{ n.body || '' }}</span>
                <span>{{ formatTime(n.created_at) }}</span>
                <span v-if="!n.read_at" class="mt-badge pending">未读</span>
              </div>
            </div>
          </button>
        </div>
      </template>

      <template v-else-if="tab === 'todo'">
        <div style="display:flex;gap:8px;margin-bottom:12px">
          <button type="button" class="mt-btn" :class="{ 'mt-btn-primary': todoStatus === 'pending' }" @click="todoStatus = 'pending'; openTodo()">待处理</button>
          <button type="button" class="mt-btn" :class="{ 'mt-btn-primary': todoStatus === 'all' }" @click="todoStatus = 'all'; openTodo()">全部</button>
        </div>
        <div v-if="loading" class="mt-empty">加载中…</div>
        <div v-else-if="!todoItems.length" class="mt-empty">暂无流程待办</div>
        <table v-else class="mt-table">
          <thead>
            <tr>
              <th>项目 / 分集</th>
              <th>节点</th>
              <th>会签方式</th>
              <th>状态</th>
              <th>时间</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in todoItems" :key="t.id">
              <td>
                <div>{{ t.drama_title || `#${t.drama_id}` }}</div>
                <div style="color:var(--mt-text-3);font-size:11px;margin-top:2px">第{{ t.episode_number || '?' }}集 · v{{ t.submission_version || '?' }}</div>
              </td>
              <td>{{ t.node_name || '—' }}</td>
              <td>{{ t.sign_mode === 'and' ? '会签' : '或签' }}</td>
              <td><span class="mt-badge" :class="t.status === 'pending' ? 'pending' : (t.status === 'approved' ? 'approved' : 'rejected')">{{ todoLabel(t.status) }}</span></td>
              <td>{{ formatTime(t.created_at) }}</td>
              <td style="white-space:nowrap">
                <button type="button" class="mt-btn" style="padding:4px 8px" @click="navigateTo(t.path)">打开</button>
                <button v-if="t.status === 'pending'" type="button" class="mt-btn mt-btn-primary" style="padding:4px 8px;margin-left:4px" :disabled="todoBusy" @click="decide(t, 'approved')">通过</button>
                <button v-if="t.status === 'pending'" type="button" class="mt-btn" style="padding:4px 8px;margin-left:4px" :disabled="todoBusy" @click="decide(t, 'rejected')">驳回</button>
              </td>
            </tr>
          </tbody>
        </table>
      </template>

      <template v-else-if="tab === 'reports'">
        <div v-if="loading" class="mt-empty">加载中…</div>
        <div v-else-if="!report" class="mt-empty">暂无数据</div>
        <div v-else>
          <div class="mt-grid" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));margin-bottom:16px">
            <div class="mt-file-card" style="cursor:default"><div class="mt-file-meta"><strong>{{ report.summary?.drama_count || 0 }}</strong><div class="mt-file-sub">项目数</div></div></div>
            <div class="mt-file-card" style="cursor:default"><div class="mt-file-meta"><strong>{{ report.summary?.submission_count || 0 }}</strong><div class="mt-file-sub">成片版本</div></div></div>
            <div class="mt-file-card" style="cursor:default"><div class="mt-file-meta"><strong>{{ report.summary?.comment_count || 0 }}</strong><div class="mt-file-sub">批注数</div></div></div>
            <div class="mt-file-card" style="cursor:default"><div class="mt-file-meta"><strong>{{ report.summary?.pending_task_count || 0 }}</strong><div class="mt-file-sub">待办任务</div></div></div>
            <div class="mt-file-card" style="cursor:default"><div class="mt-file-meta"><strong>{{ report.summary?.running_flow_count || 0 }}</strong><div class="mt-file-sub">进行中流程</div></div></div>
            <div class="mt-file-card" style="cursor:default"><div class="mt-file-meta"><strong>{{ report.summary?.opc_member_count || 0 }}</strong><div class="mt-file-sub">OPC 成员</div></div></div>
          </div>
          <h3 style="font-size:14px;margin:0 0 8px">状态分布</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
            <span v-for="s in (report.status_breakdown || [])" :key="s.status" class="mt-badge" :class="s.status">{{ s.status }} · {{ s.count }}</span>
          </div>
          <h3 style="font-size:14px;margin:0 0 8px">项目明细</h3>
          <table class="mt-table">
            <thead><tr><th>项目</th><th>成片</th><th>待审</th><th>通过</th><th>驳回</th></tr></thead>
            <tbody>
              <tr v-for="d in (report.dramas || [])" :key="d.drama_id" @click="openDrama(d.drama_id)">
                <td>{{ d.title }}</td>
                <td>{{ d.submission_count }}</td>
                <td>{{ d.pending_count }}</td>
                <td>{{ d.approved_count }}</td>
                <td>{{ d.rejected_count }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <template v-else-if="tab === 'pending'">
        <div v-if="loading" class="mt-empty">加载中…</div>
        <div v-else-if="!pendingItems.length" class="mt-empty">暂无待审版本</div>
        <table v-else class="mt-table">
          <thead>
            <tr>
              <th style="width:72px">成片</th>
              <th>项目</th>
              <th>分集 / 版本</th>
              <th>上传人</th>
              <th>更新时间</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in pendingItems" :key="item.id" @click="openPendingItem(item)">
              <td>
                <div class="mt-pending-thumb">
                  <img v-if="item.thumbnail_url" :src="mediaUrl(item.thumbnail_url)" alt="">
                  <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9.5l5 2.5-5 2.5z" />
                  </svg>
                </div>
              </td>
              <td>
                <div class="mt-proj-name">
                  <div class="mt-proj-avatar" :style="{ background: avatarColor(item.drama_title) }">
                    {{ (item.drama_title || '?').slice(0, 1) }}
                  </div>
                  <div>
                    <div>{{ item.drama_title }}</div>
                    <div style="color:var(--mt-text-3);font-size:11px;margin-top:2px">#{{ item.drama_id }}</div>
                  </div>
                </div>
              </td>
              <td>
                第{{ item.episode_number || '?' }}集 · v{{ item.version }}
                <span class="mt-badge pending" style="margin-left:6px">待审阅</span>
              </td>
              <td>{{ item.uploaded_by_name || '—' }}</td>
              <td>{{ formatTime(item.updated_at || item.created_at) }}</td>
              <td>
                <button type="button" class="mt-btn mt-btn-primary" style="padding:4px 10px" @click.stop="openPendingItem(item)">
                  <svg class="mt-btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5.5l10 6.5-10 6.5z" /></svg>
                  去审片
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </template>

      <template v-else>
        <div v-if="loading" class="mt-empty">加载中…</div>
        <div v-else-if="!tableItems.length" class="mt-empty">暂无项目</div>
        <table v-else class="mt-table mt-table-projects">
          <thead>
            <tr>
              <th>项目名称</th>
              <th>项目归属</th>
              <th>分集 / 待审</th>
              <th>活跃时间</th>
              <th>星标</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in tableItems" :key="item.id" @click="openDrama(item.id)">
              <td>
                <div class="mt-proj-name">
                  <div class="mt-proj-avatar" :style="{ background: avatarColor(item.title) }">
                    {{ (item.title || '?').slice(0, 1) }}
                  </div>
                  <div>
                    <div class="mt-proj-title">{{ item.title }}</div>
                  </div>
                </div>
              </td>
              <td>{{ item.owner_label || '内部项目' }}</td>
              <td>
                {{ item.episode_count || 0 }} 集
                <span v-if="item.pending_count" class="mt-badge pending" style="margin-left:6px">待审 {{ item.pending_count }}</span>
              </td>
              <td>{{ formatTime(item.active_at || item.updated_at) }}</td>
              <td>
                <button
                  type="button"
                  class="mt-star"
                  :class="{ on: item.starred }"
                  :title="item.starred ? '取消星标' : '设为星标'"
                  @click.stop="toggleStar(item)"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.8l2.6 5.2 5.7.8-4.1 4.1 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4.1 5.7-.8z" /></svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </template>
    </section>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { reviewAPI } from '~/composables/useApi'

definePageMeta({ layout: 'default' })

const loading = ref(false)
const error = ref('')

const items = ref([])
const pendingItems = ref([])
const notifications = ref([])
const unreadCount = ref(0)
const todoItems = ref([])
const todoPending = ref(0)
const todoStatus = ref('pending')
const todoBusy = ref(false)
const report = ref(null)
const summary = ref({ total: 0, internal: 0, external: 0, starred: 0, pending: 0 })
const keyword = ref('')
const tab = ref('all')

const starredItems = computed(() => items.value.filter(i => i.starred))
const filteredItems = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return items.value.filter(i => !q || String(i.title || '').toLowerCase().includes(q))
})
const tableItems = computed(() => {
  let list = filteredItems.value
  if (tab.value === 'starred') list = list.filter(i => i.starred)
  return list
})

function mediaUrl(url) {
  if (!url) return ''
  const s = String(url)
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s
  return `/${s}`
}

function avatarColor(title) {
  const s = String(title || '')
  let hash = 0
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0
  const hues = [210, 250, 280, 160, 20, 340]
  return `hsl(${hues[hash % hues.length]} 55% 42%)`
}

function formatTime(v) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 16).replace('T', ' ')
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function openDrama(id) {
  navigateTo(`/review/${id}`)
}

function openPendingItem(item) {
  navigateTo(item.path || `/review/${item.drama_id}/${item.episode_id}`)
}

async function loadDramas() {
  const res = await reviewAPI.dramas()
  items.value = res?.items || []
  summary.value = res?.summary || { total: items.value.length, internal: items.value.length, external: 0, starred: 0, pending: 0 }
}

async function loadPending() {
  const res = await reviewAPI.pending(100)
  pendingItems.value = res?.items || []
}

async function loadInbox() {
  const res = await reviewAPI.notifications(80)
  notifications.value = res?.items || []
  unreadCount.value = res?.unread || 0
}

async function openInbox() {
  tab.value = 'inbox'
  loading.value = true
  error.value = ''
  try {
    await loadInbox()
  } catch (err) {
    error.value = err?.message || '加载通知失败'
  } finally {
    loading.value = false
  }
}

async function markAllRead() {
  try {
    await reviewAPI.readNotifications(null)
    await loadInbox()
  } catch (err) {
    toast.error(err?.message || '操作失败')
  }
}

async function openNotification(n) {
  try {
    await reviewAPI.readNotifications([n.id])
  } catch {}
  if (n.path) navigateTo(n.path)
  else if (n.drama_id) navigateTo(`/review/${n.drama_id}${n.episode_id ? `/${n.episode_id}` : ''}`)
}

function todoLabel(status) {
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  if (status === 'cancelled') return '已取消'
  return '待处理'
}

async function openTodo() {
  tab.value = 'todo'
  loading.value = true
  error.value = ''
  try {
    const res = await reviewAPI.todo(todoStatus.value, 100)
    todoItems.value = res?.items || []
    todoPending.value = res?.pending || 0
  } catch (err) {
    error.value = err?.message || '加载待办失败'
  } finally {
    loading.value = false
  }
}

async function decide(t, decision) {
  todoBusy.value = true
  try {
    await reviewAPI.decideTodo(t.id, { decision })
    toast.success(decision === 'approved' ? '已通过' : '已驳回')
    await openTodo()
  } catch (err) {
    toast.error(err?.message || '处理失败')
  } finally {
    todoBusy.value = false
  }
}

async function openReports() {
  tab.value = 'reports'
  loading.value = true
  error.value = ''
  try {
    report.value = await reviewAPI.reports()
  } catch (err) {
    error.value = err?.message || '加载报表失败'
  } finally {
    loading.value = false
  }
}

async function openPending() {
  tab.value = 'pending'
  loading.value = true
  error.value = ''
  try {
    await Promise.all([loadDramas(), loadPending()])
  } catch (err) {
    error.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function refresh() {
  loading.value = true
  error.value = ''
  try {
    if (tab.value === 'pending') await Promise.all([loadDramas(), loadPending()])
    else if (tab.value === 'inbox') await Promise.all([loadDramas(), loadInbox()])
    else if (tab.value === 'todo') await openTodo()
    else if (tab.value === 'reports') await openReports()
    else await Promise.all([loadDramas(), loadInbox().catch(() => null), reviewAPI.todo('pending', 1).then(r => { todoPending.value = r?.pending || 0 }).catch(() => null)])
  } catch (err) {
    error.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function load() {
  await refresh()
}

async function toggleStar(item) {
  try {
    const next = !item.starred
    await reviewAPI.starDrama(item.id, next)
    item.starred = next
    summary.value = {
      ...summary.value,
      starred: items.value.filter(i => i.starred).length,
    }
  } catch (err) {
    toast.error(err?.message || '星标失败')
  }
}

onMounted(load)
</script>

<style scoped>
.mt-body-fill {
  flex: 1;
  min-width: 0;
  display: flex;
  min-height: 0;
}
</style>
