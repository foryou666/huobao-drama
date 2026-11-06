<template>
  <div class="page ip-store">
    <div class="page-head">
      <div class="head-left">
        <h1 class="page-title">IP 库</h1>
        <p class="page-desc">小说 IP 书城 · 点开试读 · 共 {{ items.length }} 部</p>
      </div>
      <label class="search-field">
        <span class="sr-only">搜索小说</span>
        <input v-model="keyword" class="input" placeholder="搜索书名、作者…" @keydown.enter="reload" />
      </label>
    </div>

    <div class="genre-tabs">
      <button
        v-for="tab in genreTabs"
        :key="tab"
        type="button"
        class="genre-tab"
        :class="{ active: activeGenre === tab }"
        @click="activeGenre = tab"
      >
        {{ tab }}
      </button>
    </div>

    <div v-if="loading && !items.length" class="book-grid">
      <div v-for="n in 8" :key="`sk-${n}`" class="book-card skeleton" />
    </div>
    <p v-else-if="loadError" class="empty-block">{{ loadError }}</p>
    <div v-else-if="!items.length" class="empty-block card">
      <p>暂无匹配的小说 IP</p>
    </div>
    <div v-else class="book-grid">
      <NuxtLink
        v-for="item in items"
        :key="item.id"
        :to="`/ip-library/${item.id}`"
        class="book-card"
      >
        <IpNovelCover :novel="item" />
        <h2 class="book-title">{{ item.title }}</h2>
        <p class="book-author">{{ item.author }}</p>
      </NuxtLink>
    </div>
  </div>
</template>

<script setup>
import { ipLibraryAPI } from '~/composables/useApi'

const loading = ref(false)
const loadError = ref('')
const items = ref([])
const genres = ref([])
const keyword = ref('')
const activeGenre = ref('全部')

const genreTabs = computed(() => ['全部', ...genres.value.filter((g) => g && g !== '全部')])

let searchTimer = null
watch(keyword, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => reload(), 220)
})
watch(activeGenre, () => reload())

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await ipLibraryAPI.list({
      genre: activeGenre.value === '全部' ? '' : activeGenre.value,
      q: keyword.value.trim(),
    })
    items.value = Array.isArray(data?.items) ? data.items : []
    if (Array.isArray(data?.genres) && data.genres.length) genres.value = data.genres
  } catch (err) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(() => reload())
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<style scoped>
.ip-store {
  padding: 28px 48px 48px;
  overflow-y: auto;
  height: 100%;
}
.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 20px;
}
.head-left { display: flex; flex-direction: column; gap: 4px; }
.page-title {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.page-desc { font-size: 13px; color: var(--text-3); }
.search-field { min-width: 240px; }
.search-field .input { width: 100%; }

.genre-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 22px;
}
.genre-tab {
  border: 1px solid var(--border);
  background: var(--bg-0);
  color: var(--text-2);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.genre-tab.active {
  background: var(--accent-bg);
  border-color: transparent;
  color: var(--accent-text);
  font-weight: 600;
}

.book-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 28px 18px;
}
.book-card {
  cursor: pointer;
  background: transparent;
  border: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-decoration: none;
  color: inherit;
  transition: transform 0.18s var(--ease-out);
}
.book-card:hover { transform: translateY(-4px); }
.book-card.skeleton {
  aspect-ratio: 3 / 4;
  border-radius: 10px;
  background: linear-gradient(110deg, var(--bg-2) 20%, var(--bg-3) 40%, var(--bg-2) 60%);
  background-size: 200% 100%;
  animation: shimmer 1.2s infinite linear;
}
@keyframes shimmer { to { background-position: -200% 0; } }
.book-title {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
  font-weight: 600;
  color: var(--text-0);
}
.book-author {
  margin: -4px 0 0;
  font-size: 12px;
  color: var(--text-2);
}
.empty-block {
  padding: 40px 20px;
  text-align: center;
  color: var(--text-3);
}

@media (max-width: 720px) {
  .ip-store { padding: 20px 16px 40px; }
  .page-head { flex-direction: column; align-items: stretch; }
  .search-field { min-width: 0; }
  .book-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 12px; }
}
</style>
