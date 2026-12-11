<template>
  <div class="page rankings-page">
    <div class="page-head">
      <div class="head-left">
        <h1 class="page-title">数据榜单</h1>
        <p class="page-desc">
          <template v-if="mode === 'catalog' && catalogMeta">
            剧目总库 {{ catalogMeta.total }} 部 · 新剧 {{ catalogMeta.new_count }} ·
            快照 {{ catalogMeta.snapshot_date || '—' }}
          </template>
          <template v-else-if="mode === 'facts'">
            数据分榜 · {{ factDate || '—' }}
            <template v-if="factBoards.length"> · {{ factBoards.length }} 个榜种</template>
          </template>
          <template v-else-if="meta">
            全部分榜 · {{ meta.ranking_date }} · {{ meta.board_count }} 个分榜 ·
            更新于 {{ formatTime(meta.updated_at) }}
          </template>
          <template v-else>全部分榜 / 剧目总库 / 红果数据分榜</template>
        </p>
      </div>
      <div class="head-actions">
        <label v-if="mode !== 'catalog'" class="date-field">
          <span class="sr-only">选择日期</span>
          <select
            v-if="mode === 'html'"
            v-model="selectedDate"
            class="input"
            :disabled="!dates.length || loading"
          >
            <option v-if="!dates.length" value="">暂无数据</option>
            <option v-for="d in dates" :key="d.ranking_date" :value="d.ranking_date">
              {{ d.ranking_date }}
            </option>
          </select>
          <select
            v-else
            v-model="factDate"
            class="input"
            :disabled="!factDates.length || loading"
          >
            <option v-if="!factDates.length" value="">暂无数据</option>
            <option v-for="d in factDates" :key="d.date" :value="d.date">
              {{ d.date }}（{{ d.board_count }} 榜）
            </option>
          </select>
        </label>
        <a
          v-if="mode === 'html' && meta?.html_url"
          class="btn btn-ghost"
          :href="meta.html_url"
          target="_blank"
          rel="noopener"
        >
          打开完整原表
        </a>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
    </div>

    <div class="mode-tabs">
      <button
        type="button"
        class="mode-tab"
        :class="{ active: mode === 'html' }"
        @click="setMode('html')"
      >
        全部分榜
        <span v-if="meta?.board_count" class="tab-cnt">{{ meta.board_count }}</span>
      </button>
      <button
        type="button"
        class="mode-tab"
        :class="{ active: mode === 'catalog' }"
        @click="setMode('catalog')"
      >
        剧目总库
        <span v-if="catalogMeta?.total" class="tab-cnt">{{ catalogMeta.total }}</span>
      </button>
      <button
        type="button"
        class="mode-tab"
        :class="{ active: mode === 'facts' }"
        @click="setMode('facts')"
      >
        红果数据分榜
      </button>
    </div>

    <p v-if="loadError" class="empty-block">{{ loadError }}</p>
    <p v-else-if="loading && !hasContent" class="empty-block dim">加载中…</p>

    <!-- ========== 剧目总库 ========== -->
    <template v-else-if="mode === 'catalog'">
      <div class="type-pills">
        <button
          v-for="t in contentTypeOptions"
          :key="t.value"
          type="button"
          class="type-pill-btn"
          :class="{ active: contentType === t.value }"
          @click="contentType = t.value; catalogPage = 1; loadCatalog()"
        >
          {{ t.label }}
          <span v-if="t.count != null" class="tab-cnt">{{ t.count }}</span>
        </button>
      </div>

      <div class="genre-row" v-if="genreOptions.length">
        <button
          type="button"
          class="genre-chip"
          :class="{ active: genre === '' }"
          @click="genre = ''; catalogPage = 1; loadCatalog()"
        >全部题材</button>
        <button
          v-for="g in genreOptions"
          :key="g.name"
          type="button"
          class="genre-chip"
          :class="{ active: genre === g.name }"
          @click="genre = g.name; catalogPage = 1; loadCatalog()"
        >
          {{ g.name }}
        </button>
      </div>

      <div class="toolbar">
        <input
          v-model="keyword"
          class="input search"
          type="search"
          placeholder="搜索剧名、标签、角色、系列 ID…"
          @keydown.enter="catalogPage = 1; loadCatalog()"
        />
        <select v-model="catalogSort" class="input sort-select" @change="loadCatalog()">
          <option value="latest_heat">按热度</option>
          <option value="latest_rank">按排名</option>
          <option value="online_date">按上线</option>
          <option value="favorites">按收藏</option>
          <option value="likes">按点赞</option>
          <option value="rating">按评分</option>
          <option value="board_count">按在榜数</option>
        </select>
        <label class="check-new">
          <input v-model="onlyNew" type="checkbox" @change="catalogPage = 1; loadCatalog()" />
          仅新剧
        </label>
        <button type="button" class="btn btn-sm" @click="catalogPage = 1; loadCatalog()">搜索</button>
        <span class="dim">共 {{ catalogPagination.total }} 部</span>
      </div>

      <div class="table-wrap card">
        <table class="rank-table">
          <thead>
            <tr>
              <th class="col-rank">#</th>
              <th>剧名</th>
              <th>题材</th>
              <th class="num">集数</th>
              <th>上线</th>
              <th class="num">热度</th>
              <th class="num">排名</th>
              <th class="num">收藏</th>
              <th class="num">点赞</th>
              <th class="num">评分</th>
              <th>在榜</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, idx) in catalogItems" :key="row.series_id">
              <td class="col-rank" :class="{ top: rankOf(idx) <= 3 }">
                <span class="medal" :data-rank="rankOf(idx)">{{ rankOf(idx) }}</span>
              </td>
              <td>
                <div class="title-cell">
                  <a
                    v-if="row.detail_url"
                    class="title-link"
                    :href="row.detail_url"
                    target="_blank"
                    rel="noopener"
                  >{{ row.title }}</a>
                  <span v-else class="title-link">{{ row.title }}</span>
                  <span v-if="row.is_new" class="tag-new">新剧</span>
                </div>
                <div class="title-meta">
                  <span v-if="row.content_type" class="type-pill">{{ row.content_type }}</span>
                  <span v-if="row.tags" class="tags-dim">{{ row.tags }}</span>
                </div>
              </td>
              <td>{{ row.genre || '—' }}</td>
              <td class="num">{{ row.episodes ?? '—' }}</td>
              <td>{{ row.online_date || '—' }}</td>
              <td class="num heat">{{ row.latest_heat_label || '—' }}</td>
              <td class="num">{{ row.latest_rank ?? '—' }}</td>
              <td class="num">{{ row.favorites_label || '—' }}</td>
              <td class="num">{{ row.likes_label || '—' }}</td>
              <td class="num">{{ row.rating || '—' }}</td>
              <td>
                <span v-if="row.board_count" class="boards-badge">{{ row.board_count }} 榜</span>
                <span v-else class="dim">—</span>
              </td>
            </tr>
            <tr v-if="!catalogItems.length">
              <td colspan="11" class="empty-cell">没有匹配结果，请先上传 dramas.jsonl</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="catalogPagination.total_pages > 1" class="pager">
        <button
          type="button"
          class="btn btn-sm"
          :disabled="catalogPage <= 1 || loading"
          @click="catalogPage -= 1; loadCatalog()"
        >上一页</button>
        <span class="dim">{{ catalogPage }} / {{ catalogPagination.total_pages }}</span>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="catalogPage >= catalogPagination.total_pages || loading"
          @click="catalogPage += 1; loadCatalog()"
        >下一页</button>
      </div>
    </template>

    <!-- ========== L2 数据分榜 ========== -->
    <template v-else-if="mode === 'facts'">
      <div class="type-pills">
        <button
          v-for="t in factTypeOptions"
          :key="t.value"
          type="button"
          class="type-pill-btn"
          :class="{ active: factContentType === t.value }"
          @click="factContentType = t.value; pickDefaultFactBoard()"
        >
          {{ t.label }}
        </button>
      </div>

      <div class="board-tabs">
        <button
          v-for="b in visibleFactBoards"
          :key="b.board_key"
          type="button"
          class="board-tab"
          :class="{ active: factBoardKey === b.board_key }"
          @click="factBoardKey = b.board_key; factPage = 1; loadFactBoard()"
        >
          {{ boardLabel(b) }}
          <span class="tab-cnt">{{ b.item_count }}</span>
        </button>
      </div>

      <div class="toolbar">
        <input
          v-model="keyword"
          class="input search"
          type="search"
          placeholder="搜索当前榜剧名…"
        />
        <span class="dim">共 {{ filteredFactItems.length }} 条</span>
      </div>

      <div class="table-wrap card">
        <table class="rank-table">
          <thead>
            <tr>
              <th class="col-rank">排名</th>
              <th>剧名</th>
              <th>题材</th>
              <th class="num">热度</th>
              <th class="num">热度涨跌</th>
              <th class="num">名次涨跌</th>
              <th class="num">评分</th>
              <th class="num">收藏</th>
              <th class="num">在榜天数</th>
              <th>上线</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredFactItems" :key="`${row.series_id}-${row.rank}`">
              <td class="col-rank" :class="{ top: row.rank <= 3 }">
                <span class="medal" :data-rank="row.rank">{{ row.rank }}</span>
              </td>
              <td>
                <div class="title-cell">
                  <a
                    v-if="row.detail_url"
                    class="title-link"
                    :href="row.detail_url"
                    target="_blank"
                    rel="noopener"
                  >{{ row.title }}</a>
                  <span v-else>{{ row.title }}</span>
                  <span v-if="row.is_new" class="tag-new">新剧</span>
                </div>
                <div class="title-meta">
                  <span v-if="row.content_type" class="type-pill">{{ row.content_type }}</span>
                </div>
              </td>
              <td>{{ row.genre || '—' }}</td>
              <td class="num heat">{{ row.heat_label || '—' }}</td>
              <td class="num" :class="deltaClass(row.heat_delta)">{{ formatDelta(row.heat_delta) }}</td>
              <td class="num" :class="rankDeltaClass(row.rank_delta)">{{ formatRankDelta(row.rank_delta) }}</td>
              <td class="num">{{ row.score || '—' }}</td>
              <td class="num">{{ formatNum(row.favorites) }}</td>
              <td class="num">{{ row.days_on_board ?? '—' }}</td>
              <td>{{ row.online_date || '—' }}</td>
            </tr>
            <tr v-if="!filteredFactItems.length">
              <td colspan="10" class="empty-cell">没有匹配结果，请先上传 rank_snapshots.jsonl</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- ========== HTML 页面日更（含海外） ========== -->
    <template v-else-if="mode === 'html'">
      <p v-if="!payload" class="empty-block card">暂无页面榜单，等待今日 HTML 上传后即可查看。</p>
      <template v-else>
        <div v-if="groupTabs.length" class="group-tabs">
          <button
            v-for="g in groupTabs"
            :key="g.key"
            type="button"
            class="group-tab"
            :class="{ active: activeGroup === g.key }"
            @click="selectGroup(g.key)"
          >
            {{ g.label }}
          </button>
        </div>

        <div class="board-tabs">
          <button
            v-if="showTop20Tab"
            type="button"
            class="board-tab"
            :class="{ active: activeBoard === 'top20' }"
            @click="activeBoard = 'top20'"
          >
            综合热度 TOP 20
          </button>
          <button
            v-for="board in visibleBoards"
            :key="board.id"
            type="button"
            class="board-tab"
            :class="{ active: activeBoard === board.id }"
            @click="activeBoard = board.id"
          >
            {{ board.name }}
            <span class="tab-cnt">{{ board.item_count }}</span>
          </button>
        </div>

        <div class="toolbar">
          <input
            v-model="keyword"
            class="input search"
            type="search"
            placeholder="搜索剧名、App、题材、开发商…"
          />
          <span class="dim">共 {{ filteredHtmlRows.length }} 条</span>
        </div>

        <div class="table-wrap card">
          <table class="rank-table">
            <thead>
              <tr>
                <th
                  v-for="col in displayHeaders"
                  :key="col.key"
                  :class="{ 'col-rank': col.key === 'rank', num: col.numeric }"
                >
                  {{ col.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in filteredHtmlRows" :key="`${activeBoard}-${row.rank}-${row.title}`">
                <td
                  v-for="col in displayHeaders"
                  :key="col.key"
                  :class="{ 'col-rank': col.key === 'rank', top: col.key === 'rank' && row.rank <= 3, num: col.numeric }"
                >
                  <template v-if="col.key === 'rank'">
                    <span class="medal" :data-rank="row.rank">{{ row.rank }}</span>
                  </template>
                  <template v-else-if="col.key === 'title'">
                    <a
                      v-if="row.url"
                      class="title-link"
                      :href="row.url"
                      target="_blank"
                      rel="noopener"
                    >{{ row.title }}</a>
                    <span v-else>{{ row.title }}</span>
                    <span v-if="row.is_new" class="tag-new">新剧</span>
                  </template>
                  <template v-else-if="col.key === 'genre'">
                    <span v-if="row.content_type" class="type-pill">{{ row.content_type }}</span>
                    {{ cellValue(row, col) || '—' }}
                  </template>
                  <template v-else>
                    {{ cellValue(row, col) || '—' }}
                  </template>
                </td>
              </tr>
              <tr v-if="!filteredHtmlRows.length">
                <td :colspan="displayHeaders.length" class="empty-cell">没有匹配结果</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup>
import { dramaRankingsAPI } from '~/composables/useApi'

useHead({ title: '数据榜单' })

const mode = ref('html') // html | catalog | facts — 默认全部分榜（含爱奇艺/番茄/知乎等）
const loading = ref(false)
const loadError = ref('')
const keyword = ref('')

// catalog
const catalogMeta = ref(null)
const catalogItems = ref([])
const catalogPagination = ref({ page: 1, page_size: 30, total: 0, total_pages: 1 })
const catalogPage = ref(1)
const contentType = ref('')
const genre = ref('')
const onlyNew = ref(false)
const catalogSort = ref('latest_heat')

// facts
const factDates = ref([])
const factDate = ref('')
const factBoards = ref([])
const factBoardKey = ref('')
const factItems = ref([])
const factContentType = ref('')
const factPage = ref(1)

// html
const dates = ref([])
const selectedDate = ref('')
const meta = ref(null)
const payload = ref(null)
const activeGroup = ref('all')
const activeBoard = ref('top20')

const hasContent = computed(() => {
  if (mode.value === 'catalog') return catalogItems.value.length > 0 || (catalogMeta.value?.total || 0) > 0
  if (mode.value === 'facts') return factItems.value.length > 0 || factBoards.value.length > 0
  return !!payload.value
})

const contentTypeOptions = computed(() => {
  const types = catalogMeta.value?.content_types || []
  const total = catalogMeta.value?.total || 0
  const mapped = types.map((t) => ({ value: t.name, label: normalizeTypeLabel(t.name), count: t.count }))
  return [{ value: '', label: '全部', count: total || null }, ...mapped]
})

const genreOptions = computed(() => (catalogMeta.value?.genres || []).slice(0, 16))

const factTypeOptions = computed(() => {
  const set = new Set()
  for (const b of factBoards.value) {
    if (b.content_type) set.add(b.content_type)
  }
  return [
    { value: '', label: '全部' },
    ...[...set].map((n) => ({ value: n, label: normalizeTypeLabel(n) })),
  ]
})

const visibleFactBoards = computed(() => {
  if (!factContentType.value) return factBoards.value
  return factBoards.value.filter((b) => b.content_type === factContentType.value)
})

const filteredFactItems = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return factItems.value
  return factItems.value.filter((row) => {
    const blob = [row.title, row.content_type, row.genre, row.series_id].filter(Boolean).join(' ').toLowerCase()
    return blob.includes(q)
  })
})

const groupTabs = computed(() => {
  const groups = Array.isArray(payload.value?.groups) ? payload.value.groups : []
  if (!groups.length) return [{ key: 'all', label: '全部' }]
  return [{ key: 'all', label: '全部' }, ...groups]
})

const visibleBoards = computed(() => {
  const boards = Array.isArray(payload.value?.boards) ? payload.value.boards : []
  if (activeGroup.value === 'all') return boards
  return boards.filter((b) => b.group_key === activeGroup.value)
})

const showTop20Tab = computed(() => {
  if (!(payload.value?.top20 || []).length) return false
  return activeGroup.value === 'all' || activeGroup.value === 'domestic'
})

const activeBoardObj = computed(() => {
  if (activeBoard.value === 'top20') return null
  return (payload.value?.boards || []).find((b) => b.id === activeBoard.value) || null
})

const currentHtmlRows = computed(() => {
  if (!payload.value) return []
  if (activeBoard.value === 'top20') return payload.value.top20 || []
  return activeBoardObj.value?.items || []
})

const displayHeaders = computed(() => {
  const board = activeBoardObj.value
  const rawHeaders = Array.isArray(board?.headers) ? board.headers.filter(Boolean) : []
  if (rawHeaders.length) {
    return rawHeaders.map((label, i) => {
      const numeric = /名次|排名|#|热度|评分|收藏|点赞|播放|人数/.test(label)
      const isTitle = /^(App|剧名|名称|标题)$/i.test(label) || i === 1
      return {
        key: isTitle ? 'title' : `h:${label}`,
        label,
        header: label,
        numeric: numeric && !isTitle,
      }
    })
  }
  return [
    { key: 'rank', label: '#', numeric: true },
    { key: 'title', label: '剧名 / App', numeric: false },
    { key: 'genre', label: '类型 / 题材 / 开发商', numeric: false },
    { key: 'tags', label: '标签 / 版本', numeric: false },
    { key: 'heat', label: '热度 / 播放', numeric: true },
    { key: 'score', label: '评分', numeric: true },
    { key: 'collect', label: '收藏 / 评分人数', numeric: true },
    { key: 'like', label: '点赞', numeric: true },
  ]
})

const filteredHtmlRows = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return currentHtmlRows.value
  return currentHtmlRows.value.filter((row) => {
    const cellBlob = row.cells ? Object.values(row.cells).join(' ') : ''
    const blob = [row.title, row.content_type, row.genre, row.tags, cellBlob].filter(Boolean).join(' ').toLowerCase()
    return blob.includes(q)
  })
})

function normalizeTypeLabel(name) {
  if (!name) return '全部'
  if (/真人/.test(name)) return '真人短剧'
  if (/漫剧|漫画/.test(name)) return '漫剧'
  if (/AI/.test(name)) return 'AI短剧'
  return name
}

function boardLabel(b) {
  const base = b.board_name || b.board_key
  if (!b.content_type || /全部/.test(b.content_type)) return base
  return `${base}·${normalizeTypeLabel(b.content_type)}`
}

function rankOf(idx) {
  return (catalogPage.value - 1) * (catalogPagination.value.page_size || 30) + idx + 1
}

function formatNum(n) {
  if (n == null || n === '') return '—'
  const v = Number(n)
  if (!Number.isFinite(v)) return String(n)
  if (v >= 100000000) return `${(v / 100000000).toFixed(1).replace(/\.0$/, '')}亿`
  if (v >= 10000) return `${(v / 10000).toFixed(1).replace(/\.0$/, '')}万`
  return String(v)
}

function formatDelta(n) {
  if (n == null || n === '') return '—'
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  if (v === 0) return '0'
  const abs = Math.abs(v)
  const label = abs >= 10000 ? `${(abs / 10000).toFixed(1).replace(/\.0$/, '')}万` : String(abs)
  return v > 0 ? `↑${label}` : `↓${label}`
}

function formatRankDelta(n) {
  if (n == null || n === '') return '—'
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  if (v === 0) return '—'
  // rank_delta: 正数表示排名上升（名次变小）
  return v > 0 ? `↑${v}` : `↓${Math.abs(v)}`
}

function deltaClass(n) {
  if (n == null || n === '') return ''
  const v = Number(n)
  if (!Number.isFinite(v) || v === 0) return ''
  return v > 0 ? 'up' : 'down'
}

function rankDeltaClass(n) {
  return deltaClass(n)
}

function cellValue(row, col) {
  if (col.key === 'rank') return row.rank
  if (col.key === 'title') return row.title
  if (col.key === 'genre') return row.genre
  if (col.key === 'tags') return row.tags
  if (col.key === 'heat') return row.heat
  if (col.key === 'score') return row.score
  if (col.key === 'collect') return row.collect
  if (col.key === 'like') return row.like
  if (col.header && row.cells && row.cells[col.header] != null) return row.cells[col.header]
  return ''
}

function selectGroup(key) {
  activeGroup.value = key
  if (key === 'domestic' || key === 'all') {
    if (showTop20Tab.value) activeBoard.value = 'top20'
    else if (visibleBoards.value[0]) activeBoard.value = visibleBoards.value[0].id
  } else if (visibleBoards.value[0]) {
    activeBoard.value = visibleBoards.value[0].id
  }
}

function formatTime(raw) {
  if (!raw) return '—'
  try {
    return new Date(raw).toLocaleString()
  } catch {
    return raw
  }
}

function setMode(next) {
  mode.value = next
  keyword.value = ''
  loadError.value = ''
  if (next === 'catalog') loadCatalog(true)
  else if (next === 'facts') loadFacts(true)
  else loadHtml(true)
}

function pickDefaultFactBoard() {
  const list = visibleFactBoards.value
  if (!list.length) {
    factBoardKey.value = ''
    factItems.value = []
    return
  }
  if (!list.find((b) => b.board_key === factBoardKey.value)) {
    factBoardKey.value = list[0].board_key
  }
  factPage.value = 1
  loadFactBoard()
}

async function loadCatalogMeta() {
  try {
    catalogMeta.value = await dramaRankingsAPI.catalogMeta()
  } catch {
    catalogMeta.value = null
  }
}

async function loadCatalog(withMeta = false) {
  loading.value = true
  loadError.value = ''
  try {
    if (withMeta || !catalogMeta.value) await loadCatalogMeta()
    const data = await dramaRankingsAPI.catalog({
      q: keyword.value.trim() || undefined,
      content_type: contentType.value || undefined,
      genre: genre.value || undefined,
      is_new: onlyNew.value ? '1' : undefined,
      sort: catalogSort.value,
      order: 'desc',
      page: catalogPage.value,
      page_size: 30,
    })
    catalogItems.value = data?.items || []
    catalogPagination.value = data?.pagination || { page: 1, page_size: 30, total: 0, total_pages: 1 }
  } catch (err) {
    loadError.value = err?.message || '加载总库失败'
    catalogItems.value = []
  } finally {
    loading.value = false
  }
}

async function loadFactBoard() {
  if (!factBoardKey.value) {
    factItems.value = []
    return
  }
  loading.value = true
  loadError.value = ''
  try {
    const data = await dramaRankingsAPI.factBoard({
      board_key: factBoardKey.value,
      date: factDate.value || undefined,
      page: factPage.value,
      page_size: 100,
    })
    factItems.value = data?.items || []
    if (data?.date) factDate.value = data.date
  } catch (err) {
    loadError.value = err?.message || '加载分榜失败'
    factItems.value = []
  } finally {
    loading.value = false
  }
}

async function loadFacts(force = false) {
  loading.value = true
  loadError.value = ''
  try {
    const datesData = await dramaRankingsAPI.factDates(90)
    factDates.value = datesData?.items || []
    if (!factDate.value && factDates.value.length) factDate.value = factDates.value[0].date
    if (!factDate.value) {
      factBoards.value = []
      factItems.value = []
      return
    }
    const boardsData = await dramaRankingsAPI.factBoards(factDate.value)
    factBoards.value = boardsData?.boards || []
    if (boardsData?.date) factDate.value = boardsData.date
    if (force || !factBoardKey.value) pickDefaultFactBoard()
    else await loadFactBoard()
  } catch (err) {
    loadError.value = err?.message || '加载分榜失败'
  } finally {
    loading.value = false
  }
}

async function loadHtmlDates() {
  const data = await dramaRankingsAPI.list({ limit: 90 })
  dates.value = Array.isArray(data?.items) ? data.items : []
  if (!selectedDate.value && dates.value.length) {
    selectedDate.value = dates.value[0].ranking_date
  }
}

async function loadHtmlDetail(date) {
  if (!date) {
    meta.value = null
    payload.value = null
    return
  }
  loading.value = true
  loadError.value = ''
  try {
    const data = await dramaRankingsAPI.getByDate(date)
    meta.value = data?.meta || null
    payload.value = data?.payload || null
    activeGroup.value = 'all'
    if ((payload.value?.top20 || []).length) activeBoard.value = 'top20'
    else if ((payload.value?.boards || [])[0]) activeBoard.value = payload.value.boards[0].id
  } catch (err) {
    loadError.value = err?.message || '加载失败'
    meta.value = null
    payload.value = null
  } finally {
    loading.value = false
  }
}

async function loadHtml() {
  loading.value = true
  loadError.value = ''
  try {
    await loadHtmlDates()
    await loadHtmlDetail(selectedDate.value)
  } catch (err) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function reload() {
  if (mode.value === 'catalog') await loadCatalog(true)
  else if (mode.value === 'facts') await loadFacts(true)
  else await loadHtml()
}

watch(selectedDate, (date) => {
  if (mode.value === 'html' && date) loadHtmlDetail(date)
})

watch(factDate, (date, prev) => {
  if (mode.value === 'facts' && date && date !== prev) {
    factBoardKey.value = ''
    loadFacts(true)
  }
})

onMounted(async () => {
  // 新分类（爱奇艺/番茄/知乎等）在 HTML 全部分榜；默认先进这里
  try {
    await loadHtmlDates()
    if (dates.value.length) {
      mode.value = 'html'
      await loadHtmlDetail(selectedDate.value)
      loadCatalogMeta().catch(() => {})
      return
    }
  } catch {
    /* fall through */
  }
  mode.value = 'catalog'
  await loadCatalog(true)
})
</script>

<style scoped>
.rankings-page {
  padding: 28px 48px 64px;
  overflow-x: hidden;
  overflow-y: auto;
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  height: auto;
  color: var(--text-1);
}
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 14px;
  flex-wrap: wrap;
  flex-shrink: 0;
}
.page-title {
  margin: 0 0 6px;
  font-size: 22px;
  font-weight: 650;
  letter-spacing: -0.02em;
  color: var(--text-0);
}
.page-desc {
  margin: 0;
  color: var(--text-dim);
  font-size: 13px;
}
.head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.date-field .input {
  min-width: 168px;
}
.mode-tabs,
.type-pills,
.genre-row,
.group-tabs,
.board-tabs,
.toolbar,
.pager {
  flex-shrink: 0;
}
.mode-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.mode-tab {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 8px;
  padding: 8px 14px;
  font-size: 13px;
  cursor: pointer;
}
.mode-tab.active {
  color: #041018;
  background: var(--accent);
  border-color: var(--accent);
  font-weight: 600;
}
.type-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.type-pill-btn {
  border: 1px solid var(--border);
  background: var(--bg-0);
  color: var(--text-2);
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
}
.type-pill-btn.active {
  color: var(--accent-text);
  border-color: var(--accent);
  background: var(--accent-bg);
  font-weight: 600;
}
.genre-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}
.genre-chip {
  border: 1px solid transparent;
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
.genre-chip.active {
  background: var(--bg-3);
  border-color: var(--border-strong);
  color: var(--text-0);
  font-weight: 600;
}
.group-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.group-tab {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 8px;
  padding: 7px 12px;
  font-size: 13px;
  cursor: pointer;
}
.group-tab.active {
  color: #041018;
  background: var(--accent);
  border-color: var(--accent);
  font-weight: 600;
}
.board-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.board-tab {
  border: 1px solid var(--border);
  background: var(--bg-0);
  color: var(--text-2);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.board-tab.active {
  color: var(--accent-text);
  border-color: var(--accent);
  background: var(--accent-bg);
  font-weight: 600;
}
.tab-cnt {
  margin-left: 4px;
  opacity: 0.72;
  color: inherit;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.toolbar .search {
  max-width: 320px;
  flex: 1;
  min-width: 180px;
}
.sort-select {
  min-width: 110px;
}
.check-new {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-2);
  cursor: pointer;
}
/* 只横向滚动；纵向跟随整页滚动，避免矮框内滚 */
.table-wrap {
  overflow-x: auto;
  overflow-y: visible;
  padding: 0;
  flex: 0 0 auto;
  width: 100%;
  background: var(--bg-0);
}
.rank-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  color: var(--text-1);
}
.rank-table th,
.rank-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}
.rank-table th {
  color: var(--text-3);
  font-weight: 500;
  position: sticky;
  top: 0;
  background: var(--bg-0);
  z-index: 1;
}
.col-rank {
  width: 56px;
  font-variant-numeric: tabular-nums;
  color: var(--text-3);
}
.col-rank.top {
  color: var(--accent);
  font-weight: 700;
}
.medal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-2);
}
.medal[data-rank="1"] {
  background: linear-gradient(135deg, #ffd76a, #f5a623);
  color: #3a2200;
}
.medal[data-rank="2"] {
  background: linear-gradient(135deg, #e8eef5, #a8b4c4);
  color: #243040;
}
.medal[data-rank="3"] {
  background: linear-gradient(135deg, #f0c9a0, #c47a3a);
  color: #3a2200;
}
.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--text-1);
}
.heat {
  font-weight: 600;
  color: #d9653f;
}
html:not([data-theme="light"]) .heat {
  color: #ff8f6b;
}
.up { color: #1a9e55; }
.down { color: #d64555; }
html:not([data-theme="light"]) .up { color: #3dce7a; }
html:not([data-theme="light"]) .down { color: #ff6b7a; }
.title-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.title-meta {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.tags-dim {
  font-size: 12px;
  color: var(--text-3);
}
.title-link {
  color: var(--text-0);
  text-decoration: none;
  font-weight: 550;
}
.title-link:hover {
  color: var(--accent);
}
.tag-new {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  background: var(--warning-bg);
  color: var(--warning);
}
.type-pill {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  background: var(--accent-bg);
  color: var(--accent-text);
}
.boards-badge {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 4px;
  font-size: 11px;
  background: var(--bg-2);
  color: var(--text-2);
}
.pager {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
}
.empty-block {
  padding: 28px 8px;
  color: var(--text-dim);
}
.empty-cell {
  text-align: center;
  color: var(--text-3);
  padding: 28px 12px !important;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}
.dim { color: var(--text-dim); }
@media (max-width: 900px) {
  .rankings-page { padding: 20px 16px 40px; }
}
</style>
