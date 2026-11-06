<template>
  <div class="page pricing-page">
    <div class="page-head">
      <div>
        <h1 class="page-title">价格表</h1>
        <p v-if="audience === 'special'" class="page-desc">当前可用通道的价格</p>
        <p v-else class="page-desc">
          当前全部通道与模型积分单价
          <span v-if="stats"> · {{ stats.groups }} 组 / {{ stats.items }} 项</span>
        </p>
      </div>
      <div v-if="audience !== 'special'" class="head-actions">
        <input
          v-model="keyword"
          class="input search-input"
          type="search"
          placeholder="搜索通道 / 模型 / 定价项"
        />
        <select v-model="category" class="input filter-select">
          <option value="all">全部品类</option>
          <option value="video">视频</option>
          <option value="image">图片</option>
          <option value="music">音乐</option>
          <option value="tool">工具</option>
        </select>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="load">
          {{ loading ? '加载中…' : '刷新' }}
        </button>
      </div>
    </div>

    <p v-if="note" class="dim pricing-note">{{ note }}</p>
    <p v-if="error" class="pricing-error">{{ error }}</p>
    <div v-else-if="loading && !highlights.length && !groups.length" class="dim">加载中…</div>
    <div v-else-if="!highlights.length && !filteredGroups.length" class="dim">没有匹配的定价项</div>

    <div v-if="highlights.length" class="price-sheet">
      <article v-for="block in highlights" :key="block.id" class="price-card card">
        <div class="price-card-head">
          <div>
            <h2 class="price-card-title">{{ block.title }}</h2>
            <p v-if="block.hint" class="dim price-card-hint">{{ block.hint }}</p>
          </div>
          <NuxtLink v-if="block.path" :to="block.path" class="btn btn-primary btn-sm">去生成</NuxtLink>
        </div>
        <div v-for="line in block.lines" :key="line.name" class="price-line">
          <div>
            <div class="price-name">{{ line.name }}</div>
            <div class="dim price-detail">{{ line.detail }}</div>
          </div>
          <div class="price-amount">{{ line.price }}</div>
        </div>
      </article>
    </div>

    <div v-if="audience !== 'special' && filteredGroups.length" class="pricing-groups">
      <section v-for="group in filteredGroups" :key="group.id" class="pricing-group card">
        <div class="pricing-group-head">
          <div>
            <h2 class="pricing-group-title">{{ group.title }}</h2>
            <p v-if="group.hint" class="dim pricing-group-hint">{{ group.hint }}</p>
          </div>
          <NuxtLink v-if="group.path" :to="group.path" class="btn btn-ghost btn-sm">打开通道</NuxtLink>
        </div>
        <table class="pricing-table">
          <thead>
            <tr>
              <th>模型 / 定价项</th>
              <th>计费方式</th>
              <th v-if="groupHasRes(group, '480p')">480p</th>
              <th v-if="groupHasRes(group, '720p')">720p</th>
              <th v-if="groupHasRes(group, '1080p')">1080p</th>
              <th v-if="groupHasFlat(group)">统一价</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in group.items"
              :key="item.id || item.label"
              :class="{ disabled: !item.enabled }"
            >
              <td>
                <div class="item-label">{{ item.label }}</div>
                <span v-if="!item.enabled" class="tag tag-muted">已禁用</span>
              </td>
              <td class="billing-unit">{{ item.unit }}</td>
              <td v-if="groupHasRes(group, '480p')" class="mono cost">{{ resPrice(item, '480p') }}</td>
              <td v-if="groupHasRes(group, '720p')" class="mono cost">{{ resPrice(item, '720p') }}</td>
              <td v-if="groupHasRes(group, '1080p')" class="mono cost">{{ resPrice(item, '1080p') }}</td>
              <td v-if="groupHasFlat(group)" class="mono cost">{{ flatPrice(item) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>

<script setup>
import { creditsAPI } from '~/composables/useApi'

const loading = ref(false)
const error = ref('')
const groups = ref([])
const highlights = ref([])
const audience = ref('full')
const stats = ref(null)
const note = ref('')
const keyword = ref('')
const category = ref('all')

function formatCost(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  return String(v)
}

function itemResList(item) {
  return Array.isArray(item?.resolution_prices) ? item.resolution_prices : []
}

function resPrice(item, resolution) {
  const list = itemResList(item)
  if (!list.length) return ''
  const hit = list.find((p) => p.resolution === resolution)
  return hit ? formatCost(hit.cost) : ''
}

function flatPrice(item) {
  if (itemResList(item).length) return ''
  return formatCost(item?.cost)
}

function groupHasRes(group, resolution) {
  return (group?.items || []).some((item) =>
    itemResList(item).some((p) => p.resolution === resolution),
  )
}

function groupHasFlat(group) {
  return (group?.items || []).some((item) => !itemResList(item).length)
}

const filteredGroups = computed(() => {
  const kw = String(keyword.value || '').trim().toLowerCase()
  const cat = category.value
  return (groups.value || [])
    .filter((g) => cat === 'all' || g.category === cat)
    .map((g) => {
      if (!kw) return g
      const items = (g.items || []).filter((item) => {
        const hay = [g.title, item.label, item.unit]
          .map((s) => String(s || '').toLowerCase())
          .join('\n')
        return hay.includes(kw)
      })
      return { ...g, items }
    })
    .filter((g) => (g.items || []).length > 0)
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await creditsAPI.pricingCatalog()
    groups.value = res.groups || []
    highlights.value = res.highlights || []
    audience.value = res.audience || 'full'
    stats.value = res.stats || null
    note.value = res.note || ''
  } catch (e) {
    error.value = e?.message || '加载价格表失败'
    groups.value = []
    highlights.value = []
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.pricing-page {
  max-width: 1100px;
  margin: 0 auto;
  padding: 1.5rem 1.25rem 3rem;
}
.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.page-title {
  margin: 0 0 0.25rem;
  font-size: 1.5rem;
}
.page-desc {
  margin: 0;
  color: var(--text-dim, #9aa3b2);
  font-size: 0.9rem;
}
.head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}
.search-input {
  min-width: 220px;
}
.filter-select {
  min-width: 120px;
}
.pricing-note {
  margin: 0 0 1rem;
  font-size: 0.85rem;
  line-height: 1.5;
}
.pricing-error {
  color: #f87171;
  margin: 0 0 1rem;
}
.pricing-groups {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.price-sheet {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1rem;
  margin-bottom: 1.25rem;
}
.price-card {
  padding: 1.15rem 1.2rem 0.4rem;
}
.price-card-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.35rem;
}
.price-card-title {
  margin: 0;
  font-size: 1.15rem;
}
.price-card-hint {
  margin: 0.3rem 0 0;
  font-size: 0.85rem;
}
.price-line {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  padding: 0.85rem 0;
  border-top: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
.price-name {
  font-size: 0.95rem;
  font-weight: 600;
}
.price-detail {
  margin-top: 0.2rem;
  font-size: 0.8rem;
}
.price-amount {
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  white-space: nowrap;
}
.pricing-group {
  padding: 1rem 1.1rem 0.75rem;
  overflow: auto;
}
.pricing-group-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.pricing-group-title {
  margin: 0;
  font-size: 1.05rem;
}
.pricing-group-hint {
  margin: 0.25rem 0 0;
  font-size: 0.82rem;
}
.pricing-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}
.pricing-table th,
.pricing-table td {
  text-align: left;
  padding: 0.55rem 0.45rem;
  border-top: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  vertical-align: top;
}
.pricing-table th {
  color: var(--text-dim, #9aa3b2);
  font-weight: 500;
  border-top: none;
  white-space: nowrap;
}
.pricing-table tr.disabled {
  opacity: 0.45;
}
.item-label {
  font-weight: 500;
}
.cost {
  font-weight: 600;
  white-space: nowrap;
  color: var(--accent, #60a5fa);
}
.billing-unit {
  color: var(--text-dim, #9aa3b2);
  white-space: nowrap;
  font-size: 0.86rem;
}
.tag-muted {
  display: inline-block;
  margin-top: 0.25rem;
  font-size: 0.72rem;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.15);
  color: #94a3b8;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.dim {
  color: var(--text-dim, #9aa3b2);
}
@media (max-width: 720px) {
  .search-input {
    min-width: 100%;
  }
}
</style>
