<template>
  <div class="studio-page sm-page">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">编剧大师</h1>
        <p class="studio-desc">
          剧本快照缓存在本地文件（gzip），数据库只存索引，避免撑爆 SQLite。
        </p>
      </div>
      <div class="studio-header-actions">
        <NuxtLink v-if="isAdmin" to="/settings" class="btn btn-sm btn-ghost" @click="goSettings">
          设置登录态
        </NuxtLink>
        <button type="button" class="btn btn-sm btn-ghost" :disabled="loading || caching" @click="reload(true)">
          {{ loading ? '同步中…' : '同步项目' }}
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="loading || caching || !items.length"
          @click="cacheAll"
        >
          {{ caching ? `缓存中 ${cacheProgress}` : '缓存全部剧本' }}
        </button>
      </div>
    </header>

    <section v-if="cacheStats" class="sm-stats card">
      <div class="sm-stat">
        <span class="dim">已缓存快照</span>
        <strong>{{ cacheStats.cached_snapshot_count }}/{{ cacheStats.project_count }}</strong>
      </div>
      <div class="sm-stat">
        <span class="dim">文件占用</span>
        <strong>{{ cacheStats.files_bytes_human }}</strong>
      </div>
      <div class="sm-stat">
        <span class="dim">未同步改稿</span>
        <strong>{{ cacheStats.dirty_count }}</strong>
      </div>
      <div class="sm-stat sm-stat-wide">
        <span class="dim">存储策略</span>
        <strong>{{ cacheStats.policy?.store || 'files+gzip' }}</strong>
      </div>
    </section>

    <section class="sm-list card">
      <div class="sm-list-head">
        <h2 class="sm-section-title">项目列表</h2>
        <span class="dim" v-if="sourceLabel">{{ sourceLabel }}</span>
      </div>

      <p v-if="listError" class="sm-error">{{ listError }}</p>
      <p v-if="cacheMsg" class="sm-ok">{{ cacheMsg }}</p>
      <div v-if="loading && !items.length" class="sm-empty dim">加载中…</div>
      <div v-else-if="!items.length" class="sm-empty dim">
        {{ sessionConfigured ? '暂无项目' : '请先由管理员在「设置 → 编剧大师」配置登录态' }}
      </div>
      <div v-else class="sm-grid">
        <article
          v-for="item in items"
          :key="item.id"
          class="sm-card"
          @click="openProject(item.id)"
        >
          <div class="sm-card-top">
            <h3 class="sm-card-title">{{ item.title || '未命名项目' }}</h3>
            <span class="sm-pill">{{ item.type || 'script' }}</span>
          </div>
          <p class="sm-card-desc">{{ item.description || '暂无简介' }}</p>
          <div class="sm-card-foot">
            <span class="dim">{{ formatTime(item.last_opened_at || item.updated_at || item.created_at) }}</span>
            <span class="sm-cache-flag" :class="{ on: item.local_cached, dirty: item.local_dirty }">
              {{ item.local_dirty ? '有改稿' : (item.local_cached ? '已缓存' : '未缓存') }}
            </span>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>

<script setup>
import { scriptMasterAPI } from '~/composables/useApi'

const { isAdmin } = useAuth()

const loading = ref(false)
const caching = ref(false)
const cacheProgress = ref('')
const items = ref([])
const sessionConfigured = ref(false)
const listError = ref('')
const cacheMsg = ref('')
const source = ref('')
const syncedAt = ref(null)
const cacheStats = ref(null)

const sourceLabel = computed(() => {
  if (!source.value) return ''
  const when = syncedAt.value ? ` · ${formatTime(syncedAt.value)}` : ''
  if (source.value === 'live') return `已同步${when}`
  if (source.value === 'cache') return `本地列表${when}`
  return source.value
})

function formatTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

function openProject(id) {
  navigateTo(`/script-master/${id}`)
}

function goSettings(e) {
  e.preventDefault()
  navigateTo({ path: '/settings', query: { tab: 'script-master' } })
}

function applyListPayload(data) {
  items.value = Array.isArray(data?.items) ? data.items : []
  source.value = data?.source || ''
  syncedAt.value = data?.synced_at || null
  if (data?.configured != null) sessionConfigured.value = !!data.configured
  if (data?.cache_stats) cacheStats.value = data.cache_stats
}

async function reload(forceLive = false) {
  loading.value = true
  listError.value = ''
  cacheMsg.value = ''
  try {
    try {
      const session = await scriptMasterAPI.session()
      sessionConfigured.value = !!session?.configured
    } catch {
      sessionConfigured.value = false
    }
    const data = forceLive
      ? await scriptMasterAPI.syncProjects()
      : await scriptMasterAPI.projects()
    applyListPayload(data)
    if (data?.stale && data?.error) listError.value = `使用缓存：${data.error}`
    if (!data?.cache_stats) {
      try { cacheStats.value = await scriptMasterAPI.cacheStats() } catch { /* ignore */ }
    }
  } catch (err) {
    listError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function cacheAll() {
  if (!isAdmin.value) return
  caching.value = true
  cacheMsg.value = ''
  listError.value = ''
  cacheProgress.value = ''
  try {
    cacheProgress.value = '…'
    const data = await scriptMasterAPI.cacheAllProjects()
    if (data?.items) applyListPayload({ ...data, source: source.value || 'cache', synced_at: syncedAt.value })
    if (data?.stats) cacheStats.value = data.stats
    const ok = data?.ok ?? 0
    const failed = data?.failed ?? 0
    const skipped = data?.skipped_dirty ?? 0
    cacheMsg.value = `缓存完成：成功 ${ok}，跳过改稿 ${skipped}，失败 ${failed}`
      + (data?.stats?.files_bytes_human ? ` · 占用 ${data.stats.files_bytes_human}` : '')
  } catch (err) {
    listError.value = err?.message || '缓存失败'
  } finally {
    caching.value = false
    cacheProgress.value = ''
  }
}

onMounted(() => {
  reload(false)
})
</script>

<style scoped>
.sm-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sm-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
  padding: 14px 18px;
}
.sm-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sm-stat strong {
  font-size: 15px;
}
.sm-stat-wide {
  grid-column: span 2;
}
.sm-list {
  padding: 16px 18px;
}
.sm-list-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 12px;
}
.sm-section-title {
  margin: 0 0 4px;
  font-size: 16px;
}
.sm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.sm-card {
  border: 1px solid var(--border-0);
  border-radius: 12px;
  padding: 14px;
  background: var(--bg-1);
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease;
}
.sm-card:hover {
  border-color: var(--accent);
  background: var(--bg-hover);
}
.sm-card-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: flex-start;
}
.sm-card-title {
  margin: 0;
  font-size: 15px;
  line-height: 1.35;
}
.sm-card-desc {
  margin: 10px 0;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.5;
  min-height: 3em;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sm-card-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  align-items: center;
}
.sm-cache-flag {
  color: var(--text-3, #888);
}
.sm-cache-flag.on {
  color: var(--accent-text, #6cb6ff);
}
.sm-cache-flag.dirty {
  color: #e6a23c;
}
.sm-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-bg);
  color: var(--accent-text);
  font-size: 12px;
  white-space: nowrap;
}
.sm-empty,
.sm-error,
.sm-ok {
  padding: 18px 4px;
}
.sm-error {
  color: #e57373;
}
.sm-ok {
  color: #67c23a;
  padding-top: 0;
  padding-bottom: 8px;
}
@media (max-width: 720px) {
  .sm-stat-wide {
    grid-column: span 1;
  }
}
</style>
