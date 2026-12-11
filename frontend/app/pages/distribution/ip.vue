<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>番茄IP改编</h1>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>

      <section class="dist-card">
        <div class="ip-tools">
          <button class="btn" type="button" @click="filtersOpen = !filtersOpen">{{ filtersOpen ? '收起筛选' : 'IP筛选' }}</button>
          <select v-model="field" class="input ip-field">
            <option value="book_name">IP名称</option>
            <option value="author_name">作者名</option>
            <option value="book_id">小说ID</option>
          </select>
          <input v-model="keyword" class="input" :placeholder="searchPlaceholder" @keydown.enter="search" />
          <button class="btn btn-primary" type="button" @click="search">搜索</button>
        </div>
        <div v-if="filtersOpen" class="ip-filters">
          <label>体裁
            <select v-model="filters.ip_source" class="input" @change="search">
              <option v-for="item in sourceOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>上架时间
            <select v-model="filters.shelf" class="input" @change="search">
              <option v-for="item in shelfOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>上架次数
            <select v-model="filters.shelved" class="input" @change="search">
              <option v-for="item in shelvedOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>频道
            <select v-model="filters.gender" class="input" @change="search">
              <option v-for="item in genderOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>分类
            <select v-model="filters.category" class="input" @change="search">
              <option value="">全部</option>
              <option v-for="item in catalog.categories" :key="item.category_id" :value="item.name">{{ item.name }}</option>
            </select>
          </label>
          <label>连载
            <select v-model="filters.creation_status" class="input" @change="search">
              <option value="">全部</option>
              <option value="0">已完结</option>
              <option value="1">连载中</option>
            </select>
          </label>
          <label>字数
            <select v-model="filters.words" class="input" @change="search">
              <option v-for="item in wordOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>评分
            <select v-model="filters.score" class="input" @change="search">
              <option v-for="item in scoreOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
          <label>在读人数
            <select v-model="filters.readers" class="input" @change="search">
              <option v-for="item in readerOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select>
          </label>
        </div>

        <p v-if="!catalog.items.length" class="dim">本地还没有可显示的 IP。同步完成后会列在这里。</p>
        <article v-for="item in catalog.items" :key="item.ip_id" class="ip-item" @click="toggle(item)">
          <img v-if="item.thumb_url && !broken[item.ip_id]" class="ip-cover" :src="item.thumb_url" alt="" referrerpolicy="no-referrer" @error="broken[item.ip_id] = true" />
          <div v-else class="ip-cover ip-cover-empty" />
          <div class="ip-body">
            <h2>{{ item.ip_name }}</h2>
            <p class="ip-meta">
              <span>漫剧IP</span>
              <span>IP体裁：{{ sourceName(item.ip_source) }}</span>
              <span>{{ item.author_name || '—' }} 著</span>
              <span>{{ scoreText(item.book_score) }}</span>
              <span>{{ item.creation_status === 1 ? '连载中' : '已完结' }}</span>
              <span>{{ wordText(item.word_num) }}</span>
              <span>{{ item.read_count || 0 }} 人在读</span>
            </p>
            <p class="ip-meta">
              读者占比：中年 {{ rateText(item.middle_rate) }} 老年 {{ rateText(item.old_rate) }} 青年 {{ rateText(item.young_rate) }}
              · IP已被挑选次数：{{ item.selected_count || 0 }} 次
              · 已上架漫剧数：{{ item.shelved_count || 0 }} 部
            </p>
            <p class="ip-tags">
              <span v-if="tierName(item.ip_tier_level)" class="ip-tag">{{ tierName(item.ip_tier_level) }}</span>
              <span class="ip-tag">{{ genderName(item.gender) }}</span>
              <span v-for="tag in item.categories.slice(0, 8)" :key="tag" class="ip-tag">{{ tag }}</span>
            </p>
            <div v-if="openId === item.ip_id" class="ip-detail" @click.stop>
              <p class="ip-desc">作品简介：{{ item.book_desc || '没有简介' }}</p>
              <div class="ip-notice">
                <strong>改编提示</strong>
                <p>本平台已合法取得文字作品的漫剧改编权，有权向合作方授权。漫剧的上架审核标准与文字作品不同，请自行核查目标播出平台要求。</p>
              </div>
              <p v-if="detailLoading" class="dim">正在读取正文…</p>
              <p v-else-if="!detailChapters.length" class="dim">正文还在同步，稍后再展开。</p>
              <div v-else>
                <p class="ip-chapter-label">正文</p>
                <button
                  v-for="chapter in detailChapters"
                  :key="chapter.id"
                  type="button"
                  class="ip-chapter"
                  :class="{ on: activeChapter === chapter.id }"
                  @click="activeChapter = chapter.id"
                >{{ chapter.title || '未命名章节' }}</button>
                <div v-if="activeHtml" class="ip-html" v-html="activeHtml" />
              </div>
            </div>
          </div>
        </article>
        <div v-if="pageCount > 1" class="ip-pager">
          <button class="btn" type="button" :disabled="page <= 1" @click="go(page - 1)">上一页</button>
          <span>{{ page }} / {{ pageCount }}</span>
          <button class="btn" type="button" :disabled="page >= pageCount" @click="go(page + 1)">下一页</button>
        </div>
      </section>

      <h2 class="ip-sub">改编申请</h2>
      <p class="dim">提交想改编的书。版权是否可做，由发行同学审核后回写，通过前不能当成已授权。</p>
      <form class="dist-card" @submit.prevent="create">
        <label>书名<input v-model="bookName" class="input" maxlength="40" /></label>
        <label>来源
          <select v-model="source" class="input">
            <option v-for="item in sources" :key="item" :value="item">{{ item }}</option>
          </select>
        </label>
        <label>说明<textarea v-model="note" class="input" maxlength="300" rows="3" /></label>
        <button class="btn btn-primary" type="submit" :disabled="saving">提交申请</button>
      </form>
      <table v-if="items.length" class="dist-table">
        <thead>
          <tr>
            <th>书名</th>
            <th>来源</th>
            <th>状态</th>
            <th v-if="isAdmin">申请人</th>
            <th>审核说明</th>
            <th v-if="isAdmin">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id">
            <td>{{ item.book_name }}</td>
            <td>{{ item.source }}</td>
            <td>{{ statusText(item.status) }}</td>
            <td v-if="isAdmin">{{ item.user?.display_name || '—' }}</td>
            <td>{{ item.review_note || item.note || '—' }}</td>
            <td v-if="isAdmin">
              <button class="dist-link" type="button" @click="review(item, 'approved')">通过</button>
              <button class="dist-link" type="button" @click="review(item, 'rejected')">驳回</button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else class="dim">还没有改编申请。</p>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'

const sources = ['番茄', '七猫', '知乎', '黑岩', '阅文', '其他']
const sourceOptions = [
  { label: '全部', value: '' },
  { label: '网文', value: '1' },
  { label: '短故事', value: '2' },
  { label: '出版', value: '3' },
  { label: '电影', value: '4' },
  { label: '电视剧', value: '5' },
  { label: '游戏', value: '6' },
  { label: '动漫', value: '7' },
  { label: '漫画', value: '8' },
  { label: '其他', value: '9' },
]
const shelfOptions = [
  { label: '全部', value: '' },
  { label: '1月内', value: '1m' },
  { label: '1-3月', value: '1-3m' },
  { label: '3-6月', value: '3-6m' },
  { label: '6月以上', value: '6m+' },
]
const shelvedOptions = [
  { label: '全部', value: '' },
  { label: '0次', value: '0' },
  { label: '1-2次', value: '1-2' },
  { label: '3-5次', value: '3-5' },
  { label: '5次以上', value: '5+' },
]
const genderOptions = [
  { label: '全部', value: '' },
  { label: '男频', value: '1' },
  { label: '女频', value: '0' },
  { label: '通用', value: '2' },
]
const wordOptions = [
  { label: '全部', value: '' },
  { label: '1-3万', value: '1e4_3e4' },
  { label: '3-5万', value: '3e4_5e4' },
  { label: '5-10万', value: '5e4_1e5' },
  { label: '10-20万', value: '1e5_2e5' },
  { label: '20-30万', value: '2e5_3e5' },
  { label: '30-50万', value: '3e5_5e5' },
  { label: '50-100万', value: '5e5_1e6' },
  { label: '100-200万', value: '1e6_2e6' },
  { label: '200万以上', value: '2e6_' },
]
const scoreOptions = [
  { label: '全部', value: '' },
  { label: '7分以下', value: '_7' },
  { label: '7-7.5分', value: '7_7.5' },
  { label: '7.5-8分', value: '7.5_8' },
  { label: '8-8.5分', value: '8_8.5' },
  { label: '8.5-9分', value: '8.5_9' },
  { label: '9-9.5分', value: '9_9.5' },
  { label: '9.5分以上', value: '9.5_' },
]
const readerOptions = [
  { label: '全部', value: '' },
  { label: '1万以下', value: '_1e4' },
  { label: '1-5万', value: '1e4_5e4' },
  { label: '5-10万', value: '5e4_1e5' },
  { label: '10-20万', value: '1e5_2e5' },
  { label: '20-30万', value: '2e5_3e5' },
  { label: '30-50万', value: '3e5_5e5' },
  { label: '50万以上', value: '5e5_' },
]
const sourceNames = { 1: '网文', 2: '短故事', 3: '出版', 4: '电影', 5: '电视剧', 6: '游戏', 7: '动漫', 8: '漫画', 9: '其他' }
const genderNames = { 0: '女频', 1: '男频', 2: '通用' }
const tierNames = { 1: '典藏IP', 2: '精品IP', 3: '潜力IP' }

const { isAdmin } = useAuth()
const items = ref([])
const error = ref('')
const saving = ref(false)
const bookName = ref('')
const source = ref('番茄')
const note = ref('')
const catalog = reactive({ items: [], total: 0, categories: [] })
const filtersOpen = ref(false)
const field = ref('book_name')
const keyword = ref('')
const page = ref(1)
const openId = ref('')
const broken = reactive({})
const detailLoading = ref(false)
const detailChapters = ref([])
const activeChapter = ref('')
const filters = reactive({
  ip_source: '',
  shelf: '',
  shelved: '',
  gender: '',
  category: '',
  creation_status: '',
  words: '',
  score: '',
  readers: '',
})

const pageCount = computed(() => Math.max(1, Math.ceil(Number(catalog.total || 0) / 12)))
const searchPlaceholder = computed(() => ({
  book_name: '请输入要搜索的IP名称',
  author_name: '请输入要搜索的作者名',
  book_id: '请输入要搜索的小说ID',
}[field.value]))
const activeHtml = computed(() => detailChapters.value.find((chapter) => chapter.id === activeChapter.value)?.content || '')

function sourceName(id) { return sourceNames[id] || '—' }
function genderName(id) { return genderNames[id] ?? '通用' }
function tierName(id) { return tierNames[id] || '' }
function scoreText(score) { return !score || score === '0' ? '暂无评分' : `${score}分` }
function wordText(n) {
  const num = Number(n || 0)
  if (!num) return '0 字'
  if (num >= 10000) return `${(num / 10000).toFixed(1).replace(/\.0$/, '')} 万字`
  return `${num} 字`
}
function rateText(rate) {
  const n = Number(rate || 0)
  if (!n) return '0%'
  return `${(n * 100).toFixed(n >= 0.1 ? 0 : 1)}%`
}
function statusText(id) {
  return { submitted: '已提交', reviewing: '审核中', approved: '可改编', rejected: '未通过' }[id] || id
}

async function loadApplies() {
  const res = isAdmin.value ? await distributionAPI.adminIpApplies() : await distributionAPI.ipApplies()
  items.value = res.items || []
}

async function loadCatalog() {
  const res = await distributionAPI.adminIpCatalog({
    page: page.value,
    page_size: 12,
    q: keyword.value.trim(),
    field: field.value,
    ...filters,
  })
  catalog.items = res.items || []
  catalog.total = res.total || 0
  catalog.categories = res.categories || []
}

async function load() {
  error.value = ''
  try {
    await Promise.all([loadCatalog(), loadApplies()])
  } catch (err) {
    error.value = err?.message || 'IP库加载失败'
  }
}

function search() {
  page.value = 1
  openId.value = ''
  detailChapters.value = []
  loadCatalog().catch((err) => { error.value = err?.message || 'IP库加载失败' })
}

async function toggle(item) {
  if (openId.value === item.ip_id) {
    openId.value = ''
    detailChapters.value = []
    return
  }
  openId.value = item.ip_id
  activeChapter.value = ''
  detailChapters.value = []
  detailLoading.value = true
  try {
    const res = await distributionAPI.adminIpCatalogDetail(item.ip_id)
    if (openId.value !== item.ip_id) return
    detailChapters.value = res.chapters || []
    activeChapter.value = detailChapters.value[0]?.id || ''
  } catch (err) {
    error.value = err?.message || '正文加载失败'
  } finally {
    detailLoading.value = false
  }
}

function go(next) {
  page.value = next
  openId.value = ''
  loadCatalog().catch((err) => { error.value = err?.message || 'IP库加载失败' })
}

async function create() {
  saving.value = true
  error.value = ''
  try {
    await distributionAPI.createIpApply({ book_name: bookName.value, source: source.value, note: note.value })
    bookName.value = ''
    note.value = ''
    await loadApplies()
  } catch (err) {
    error.value = err?.message || '提交失败'
  } finally {
    saving.value = false
  }
}

async function review(item, status) {
  const reviewNote = window.prompt(status === 'approved' ? '通过说明，可留空' : '驳回原因') || ''
  if (status === 'rejected' && !reviewNote.trim()) return
  try {
    await distributionAPI.adminUpdateIpApply(item.id, { status, review_note: reviewNote })
    await loadApplies()
  } catch (err) {
    error.value = err?.message || '审核失败'
  }
}

onMounted(load)
</script>

<style scoped>
.dist-page { max-width: 1080px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1, .ip-sub { margin: 0 0 8px; color: var(--text-0); }
.ip-sub { margin-top: 28px; font-size: 18px; }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; gap: 8px; margin: 16px 0; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.dist-link { border: 0; background: transparent; color: var(--accent-text); cursor: pointer; margin-right: 8px; }
.ip-tools, .ip-filters, .ip-pager { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
.ip-tools .input { flex: 1; min-width: 180px; }
.ip-field { flex: 0 0 120px; }
.ip-filters label { min-width: 140px; }
.ip-item { display: grid; grid-template-columns: 72px 1fr; gap: 14px; padding: 14px 0; border-top: 1px solid var(--border); cursor: pointer; }
.ip-cover { width: 72px; height: 96px; object-fit: cover; border-radius: 6px; background: var(--bg-2); }
.ip-cover-empty { border: 1px solid var(--border); }
.ip-body h2 { margin: 0 0 6px; font-size: 16px; color: var(--text-0); }
.ip-meta, .ip-desc { margin: 0 0 6px; color: var(--text-2); font-size: 13px; line-height: 1.6; }
.ip-meta span + span::before { content: ' | '; color: var(--text-3, var(--text-2)); }
.ip-tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.ip-tag { padding: 1px 8px; border-radius: 999px; background: var(--bg-2); color: var(--text-1); font-size: 12px; }
.ip-desc { white-space: pre-wrap; }
.ip-detail { margin-top: 8px; }
.ip-notice { margin: 8px 0; padding: 10px 12px; border-radius: 10px; background: var(--bg-2); color: var(--text-2); font-size: 13px; }
.ip-notice p { margin: 4px 0 0; }
.ip-chapter-label { margin: 8px 0 6px; color: var(--text-0); font-size: 13px; }
.ip-chapter { display: block; width: 100%; margin: 0 0 6px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-1); text-align: left; cursor: pointer; }
.ip-chapter.on { border-color: var(--accent-text); color: var(--text-0); }
.ip-html { max-height: 420px; overflow: auto; padding: 12px; border-radius: 10px; background: var(--bg-2); color: var(--text-1); font-size: 14px; line-height: 1.7; }
.ip-html :deep(p) { margin: 0 0 10px; }
</style>
