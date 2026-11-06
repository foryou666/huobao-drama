<template>
  <div class="page reader-page">
    <div v-if="loading" class="reader-status dim">正在打开试读…</div>
    <div v-else-if="loadError" class="reader-status">
      <p>{{ loadError }}</p>
      <NuxtLink to="/ip-library" class="btn" style="margin-top:14px">返回 IP 库</NuxtLink>
    </div>
    <template v-else-if="novel">
      <header class="reader-top">
        <NuxtLink to="/ip-library" class="btn btn-ghost btn-sm back-link">返回书城</NuxtLink>
        <div class="reader-top-copy">
          <h1 class="reader-book-title">{{ novel.title }}</h1>
          <p class="reader-book-meta">{{ novel.author }} · {{ novel.genre }} · 试读 {{ novel.preview_ratio }}%</p>
        </div>
      </header>

      <section class="reader-hero card">
        <div class="hero-cover">
          <IpNovelCover :novel="novel" compact />
        </div>
        <div class="hero-copy">
          <p class="hero-synopsis">{{ novel.synopsis }}</p>
          <div class="hero-tags">
            <span v-for="tag in novel.tags || []" :key="tag" class="tag">{{ tag }}</span>
          </div>
          <p class="hero-count dim">全书约 {{ novel.word_count }} 字 · 当前可阅读 {{ novel.preview_word_count }} 字</p>
        </div>
      </section>

      <article class="reader-paper">
        <section v-for="(chapter, idx) in chapters" :key="`${chapter.title}-${idx}`" class="chapter">
          <h2 class="chapter-title">{{ chapter.title }}</h2>
          <p v-for="(para, pidx) in chapter.paras" :key="pidx" class="chapter-p">{{ para }}</p>
        </section>

        <div v-if="novel.preview_truncated" class="preview-lock">
          <div class="lock-line" />
          <h3>试读结束</h3>
          <p>完整内容暂未开放，后续章节需解锁后阅读。</p>
        </div>
      </article>
    </template>
  </div>
</template>

<script setup>
import { ipLibraryAPI } from '~/composables/useApi'

const route = useRoute()
const loading = ref(true)
const loadError = ref('')
const novel = ref(null)

const chapters = computed(() => splitChapters(novel.value?.preview_text || ''))

function splitChapters(text) {
  const raw = String(text || '').trim()
  if (!raw) return []
  const blocks = raw.split(/(?=第[\d一二三四五六七八九十百千]+章[^\n]*)/).filter((block) => block.trim())
  return blocks.map((block) => {
    const lines = block.trim().split('\n')
    const title = lines[0].trim()
    const paras = lines.slice(1).join('\n').split(/\n+/).map((p) => p.trim()).filter(Boolean)
    return { title, paras }
  })
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    novel.value = await ipLibraryAPI.get(route.params.id)
  } catch (err) {
    loadError.value = err?.message || '打开失败'
    novel.value = null
  } finally {
    loading.value = false
  }
}

watch(() => route.params.id, () => load(), { immediate: true })
</script>

<style scoped>
.reader-page {
  height: 100%;
  overflow-y: auto;
  padding: 20px 0 64px;
  color-scheme: light;
  --text-0: #1f1a14;
  --text-1: #2a241c;
  --text-2: #4a3d2e;
  --text-3: #6b5e4e;
  --bg-0: #fffdf8;
  --bg-1: #f6f1e8;
  --bg-2: #efe4d4;
  --bg-hover: #f3eadc;
  --bg-active: #efe4d4;
  --bg-surface: rgba(255, 255, 255, 0.86);
  --border: rgba(140, 112, 72, 0.18);
  --border-strong: rgba(140, 112, 72, 0.3);
  color: #2a241c;
  background:
    radial-gradient(circle at top, rgba(212, 176, 120, 0.12), transparent 28%),
    linear-gradient(180deg, #f6f1e8 0%, #efe6d6 100%);
}
.reader-status {
  max-width: 720px;
  margin: 48px auto;
  text-align: center;
  color: #2a241c;
}
.reader-top {
  max-width: 760px;
  margin: 0 auto 18px;
  padding: 0 20px;
  display: flex;
  align-items: flex-end;
  gap: 16px;
}
.back-link {
  flex-shrink: 0;
  color: #3d3428;
  background: rgba(255, 255, 255, 0.62);
  border-color: rgba(140, 112, 72, 0.22);
}
.back-link:hover {
  background: #fff;
  color: #1f1a14;
}
.reader-book-title {
  margin: 0;
  font-size: 22px;
  color: #1f1a14;
}
.reader-book-meta {
  margin: 4px 0 0;
  font-size: 12px;
  color: #6b5e4e;
}
.reader-hero {
  max-width: 760px;
  margin: 0 auto 22px;
  padding: 16px;
  display: grid;
  grid-template-columns: 108px 1fr;
  gap: 16px;
  background: rgba(255,255,255,0.86);
  color: #2a241c;
}
.hero-synopsis {
  margin: 0;
  font-size: 14px;
  line-height: 1.75;
  color: #2a241c;
}
.hero-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.hero-tags :deep(.tag) {
  background: rgba(140, 112, 72, 0.12);
  color: #4a3d2e;
}
.hero-count,
.reader-page :deep(.dim) {
  color: #6b5e4e;
}
.hero-count { margin: 10px 0 0; font-size: 12px; }

.reader-paper {
  max-width: 760px;
  margin: 0 auto;
  padding: 28px 36px 40px;
  background: #fffdf8;
  color: #2a241c;
  border: 1px solid rgba(140, 112, 72, 0.14);
  border-radius: 14px;
  box-shadow: 0 18px 40px rgba(92, 70, 38, 0.08);
}
.chapter + .chapter { margin-top: 36px; }
.chapter-title {
  text-align: center;
  font-size: 20px;
  margin: 0 0 18px;
  letter-spacing: 0.12em;
  color: #1f1a14;
}
.chapter-p {
  font-size: 17px;
  line-height: 1.95;
  text-indent: 2em;
  color: #2a241c;
  margin: 0 0 14px;
  font-family: var(--font-display);
}
.preview-lock {
  margin-top: 36px;
  padding-top: 8px;
  text-align: center;
}
.lock-line {
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(140,112,72,0.35), transparent);
  margin-bottom: 18px;
}
.preview-lock h3 {
  margin: 0 0 8px;
  font-size: 18px;
  color: #1f1a14;
}
.preview-lock p {
  margin: 0;
  color: #6b5e4e;
  font-size: 13px;
}

@media (max-width: 720px) {
  .reader-hero { grid-template-columns: 88px 1fr; margin: 0 12px 18px; }
  .reader-paper { margin: 0 12px; padding: 22px 16px 32px; }
  .chapter-p { font-size: 16px; }
}
</style>
