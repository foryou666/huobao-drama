<template>
  <div class="page sw-page">
    <header class="sw-hero">
      <div class="sw-hero-copy">
        <h1 class="sw-title">剧本工场</h1>
        <p class="sw-desc">初级 / 中级 / 高级 · 试读后下单 · 人工确权下发</p>
      </div>
      <div class="sw-hero-actions">
        <button type="button" class="btn btn-ghost btn-sm" @click="openOrders">我的订单</button>
        <label class="sw-search">
          <span class="sr-only">搜索剧本</span>
          <input
            v-model="keyword"
            class="input"
            placeholder="搜索剧本名称、题材类型"
            @keydown.enter="reload"
          />
        </label>
      </div>
    </header>

    <div class="sw-tier-row">
      <button
        v-for="tier in tiers"
        :key="tier.key"
        type="button"
        class="sw-tier-chip"
        :class="{ active: activeTier === tier.key }"
        @click="activeTier = tier.key"
      >
        <span class="sw-tier-name">{{ tier.label }}</span>
        <span class="sw-tier-price">¥{{ tier.price_yuan }}</span>
      </button>
      <span class="sw-tier-hint dim">
        当前 {{ currentTier?.label }} · {{ formatCredits(currentTier?.credits_cost) }} 积分
      </span>
    </div>

    <div class="sw-filters">
      <div class="sw-filter-group">
        <span class="sw-filter-label">市场</span>
        <button
          v-for="m in marketTabs"
          :key="`m-${m}`"
          type="button"
          class="chip"
          :class="{ active: activeMarket === m }"
          @click="activeMarket = m"
        >{{ m }}</button>
      </div>
      <div class="sw-filter-group">
        <span class="sw-filter-label">受众</span>
        <button
          v-for="a in audienceTabs"
          :key="`a-${a}`"
          type="button"
          class="chip"
          :class="{ active: activeAudience === a }"
          @click="activeAudience = a"
        >{{ a }}</button>
      </div>
    </div>

    <div v-if="loading && !items.length" class="sw-grid">
      <div v-for="n in 8" :key="`sk-${n}`" class="sw-card skeleton" />
    </div>
    <p v-else-if="loadError" class="empty-block">{{ loadError }}</p>
    <div v-else-if="!items.length" class="empty-block card">暂无匹配剧本</div>
    <div v-else class="sw-grid">
      <article
        v-for="item in items"
        :key="item.id"
        class="sw-card"
        :class="{ 'is-buyout': !!item.buyout }"
      >
        <button type="button" class="sw-cover-wrap" @click="openTrial(item)">
          <img
            v-if="item.cover && !brokenCovers[item.id]"
            :src="item.cover"
            :alt="item.title"
            class="sw-cover"
            loading="lazy"
            referrerpolicy="no-referrer"
            @error="brokenCovers[item.id] = true"
          />
          <div v-else class="sw-cover placeholder">{{ (item.title || '?').slice(0, 1) }}</div>
          <span class="sw-badge market">{{ item.market || '—' }}</span>
          <span class="sw-badge audience">{{ item.target_audience || '—' }}</span>
          <span v-if="item.theme_type" class="sw-badge theme">{{ item.theme_type }}</span>
          <div v-if="item.buyout" class="sw-buyout-overlay" aria-hidden="true">
            <span class="sw-buyout-badge">已买断</span>
          </div>
        </button>
        <h2 class="sw-card-title">{{ item.title }}</h2>
        <p class="sw-card-meta">
          {{ item.episode_count || '—' }} 集 · {{ formatWords(item.word_count) }}
        </p>
        <div class="sw-card-foot">
          <span class="sw-card-price">{{ formatCredits(item.credits_cost) }} 积分</span>
          <div class="sw-card-btns">
            <button type="button" class="btn btn-ghost btn-sm sw-hit" @click="openTrial(item)">试读</button>
            <button
              v-if="item.buyout"
              type="button"
              class="btn btn-sm sw-hit sw-buyout-btn"
              disabled
            >已买断</button>
            <button
              v-else
              type="button"
              class="btn btn-sm sw-hit"
              @click="openTrial(item, true)"
            >购买</button>
          </div>
        </div>
      </article>
    </div>

    <!-- 试读弹窗：半透明模糊背景 -->
    <Teleport to="body">
      <div
        v-if="trial"
        class="sw-modal-mask"
        role="presentation"
        @click.self="closeTrial"
      >
        <div class="sw-modal" role="dialog" aria-modal="true" aria-label="免费试读">
          <header class="sw-modal-head">
            <div class="sw-modal-head-text">
              <h2 class="sw-modal-title">免费试读 · {{ trial.title }}</h2>
              <p class="dim sw-modal-sub">{{ trial.trial_note || '可试读：故事梗概、人物小传、正文前三集' }}</p>
            </div>
            <button type="button" class="sw-modal-close" aria-label="关闭弹窗" @click="closeTrial">
              <span class="sw-modal-close-x" aria-hidden="true">×</span>
              <span>关闭</span>
            </button>
          </header>

          <div class="sw-tabs" role="tablist" aria-label="试读内容切换">
            <span class="sw-tabs-hint">点击切换</span>
            <div class="sw-tab-seg">
              <button type="button" class="sw-tab" role="tab" :aria-selected="trialTab === '概要'" :class="{ active: trialTab === '概要' }" @click="trialTab = '概要'">故事梗概</button>
              <button type="button" class="sw-tab" role="tab" :aria-selected="trialTab === '人物'" :class="{ active: trialTab === '人物' }" @click="trialTab = '人物'">人物小传</button>
              <button type="button" class="sw-tab" role="tab" :aria-selected="trialTab === '正文'" :class="{ active: trialTab === '正文' }" @click="trialTab = '正文'">正文前三集</button>
            </div>
          </div>

          <div v-if="trialLoading" class="dim sw-modal-body">加载中…</div>
          <div v-else class="sw-modal-body">
            <template v-if="trialTab === '概要'">
              <dl class="sw-facts">
                <div><dt>剧本类型</dt><dd>{{ trial.script_type || '—' }}</dd></div>
                <div><dt>目标受众</dt><dd>{{ trial.target_audience || '—' }}</dd></div>
                <div><dt>题材类型</dt><dd>{{ trial.theme_type || '—' }}</dd></div>
                <div><dt>核心设定</dt><dd>{{ trial.core_setting || '—' }}</dd></div>
                <div><dt>风格元素</dt><dd>{{ formatTropes(trial.tropes) }}</dd></div>
              </dl>
              <h4>世界观</h4>
              <p class="sw-prose">{{ trial.world_view || '—' }}</p>
              <h4>核心亮点</h4>
              <p class="sw-prose">{{ trial.core_highlights || '—' }}</p>
            </template>

            <template v-else-if="trialTab === '人物'">
              <div v-if="!(trial.character_profile || []).length" class="dim">暂无人物小传</div>
              <article v-for="(p, idx) in trial.character_profile || []" :key="idx" class="sw-profile">
                <h4>{{ p.name }} <small v-if="p.position">· {{ p.position }}</small></h4>
                <p class="sw-prose">{{ p.background || p.desc || '—' }}</p>
              </article>
            </template>

            <template v-else>
              <section v-for="(ep, idx) in (trial.content || []).slice(0, 3)" :key="idx" class="sw-ep">
                <h4>{{ ep.title || `第${ep.episode || idx + 1}集` }}</h4>
                <pre class="sw-script">{{ ep.content }}</pre>
              </section>
              <p v-if="!(trial.content || []).length" class="dim">暂无试读正文</p>
            </template>
          </div>

          <footer class="sw-modal-foot">
            <div>
              <div class="sw-buy-price">
                {{ formatCredits(trial.credits_cost) }} 积分
                <small>· 等值 {{ trial.price_yuan }} 元 · {{ trial.tier_label }}</small>
              </div>
              <p class="dim sw-hint">
                <template v-if="trial.buyout">该剧本已买断，仅可试读，暂不可购买</template>
                <template v-else-if="confirmBuy">确认后将立即扣减积分，下单不可自动撤销</template>
                <template v-else>购买后请等待人工确权下发剧本</template>
              </p>
            </div>
            <div v-if="trial.buyout" class="sw-buy-actions">
              <button type="button" class="btn sw-buyout-btn" disabled>已买断</button>
            </div>
            <div v-else-if="!confirmBuy" class="sw-buy-actions">
              <button type="button" class="btn btn-primary" :disabled="ordering" @click="askConfirmBuy">
                购买完整剧本
              </button>
            </div>
            <div v-else class="sw-buy-actions sw-buy-confirm">
              <button type="button" class="btn btn-ghost" :disabled="ordering" @click="confirmBuy = false">取消</button>
              <button type="button" class="btn btn-primary" :disabled="ordering" @click="placeOrder">
                {{ ordering ? '下单中…' : `确认扣除 ${formatCredits(trial.credits_cost)} 积分` }}
              </button>
            </div>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- 订单弹窗 -->
    <Teleport to="body">
      <div
        v-if="showOrders"
        class="sw-modal-mask"
        role="presentation"
        @click.self="showOrders = false"
      >
        <div class="sw-modal sw-orders-modal" role="dialog" aria-modal="true" aria-label="我的订单">
          <header class="sw-modal-head">
            <div class="sw-modal-head-text">
              <h2 class="sw-modal-title">我的订单</h2>
              <p class="dim sw-modal-sub">{{ pendingHint }}</p>
            </div>
            <button type="button" class="sw-modal-close" aria-label="关闭弹窗" @click="showOrders = false">
              <span class="sw-modal-close-x" aria-hidden="true">×</span>
              <span>关闭</span>
            </button>
          </header>
          <div v-if="ordersLoading" class="dim sw-modal-body">加载中…</div>
          <div v-else-if="!orders.length" class="dim sw-modal-body">暂无订单</div>
          <div v-else class="sw-orders-list">
            <article v-for="o in orders" :key="o.id" class="sw-order-row">
              <div>
                <strong>{{ o.script_title }}</strong>
                <p class="dim">{{ o.order_no }} · {{ o.tier_label }} · {{ formatTime(o.created_at) }}</p>
                <p class="sw-order-hint">{{ o.user_hint }}</p>
              </div>
              <div class="sw-order-side">
                <span class="tag" :class="orderStatusClass(o.status)">{{ o.status_label }}</span>
                <span class="mono">{{ formatCredits(o.credits_cost) }} 积分</span>
              </div>
            </article>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { ipLibraryAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'

const route = useRoute()
const { refreshUser } = useAuth()

const loading = ref(false)
const loadError = ref('')
const items = ref([])
const markets = ref([])
const audiences = ref([])
const keyword = ref('')
const activeTier = ref('junior')
const activeMarket = ref('全部')
const activeAudience = ref('全部')
const brokenCovers = reactive({})

const tiers = ref([
  { key: 'junior', label: '初级', price_yuan: 498, credits_cost: 49800, blurb: '', produce: '', scene: '' },
  { key: 'middle', label: '中级', price_yuan: 998, credits_cost: 99800, blurb: '', produce: '', scene: '' },
  { key: 'senior', label: '高级', price_yuan: 1998, credits_cost: 199800, blurb: '', produce: '', scene: '' },
])

const marketTabs = computed(() => ['全部', ...markets.value.filter(Boolean)])
const audienceTabs = computed(() => ['全部', ...audiences.value.filter(Boolean)])
const currentTier = computed(() => tiers.value.find((t) => t.key === activeTier.value) || tiers.value[0])

const trial = ref(null)
const trialLoading = ref(false)
const trialTab = ref('概要')
const ordering = ref(false)
const confirmBuy = ref(false)
const focusBuy = ref(false)

const showOrders = ref(false)
const ordersLoading = ref(false)
const orders = ref([])
const pendingHint = ref('请等待人工确权下发剧本')

const modalOpen = computed(() => !!trial.value || showOrders.value)

let searchTimer = null
watch(keyword, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => reload(), 220)
})
watch([activeTier, activeMarket, activeAudience], () => reload())

watch(modalOpen, (open) => {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('sw-modal-open', open)
}, { immediate: true })

function onEsc(e) {
  if (e.key !== 'Escape') return
  if (trial.value) closeTrial()
  else if (showOrders.value) showOrders.value = false
}

function formatCredits(n) {
  return Number(n || 0).toLocaleString()
}
function formatTropes(v) {
  if (Array.isArray(v)) return v.filter(Boolean).join('、') || '—'
  const s = String(v || '').trim()
  return s || '—'
}
function formatWords(n) {
  const v = Number(n) || 0
  if (v >= 10000) return `${(v / 10000).toFixed(2)} 万字`
  return `${v} 字`
}
function formatTime(v) {
  if (!v) return '—'
  try { return new Date(v).toLocaleString() } catch { return String(v) }
}
function orderStatusClass(status) {
  if (status === 'fulfilled') return 'ok'
  if (status === 'cancelled') return 'bad'
  return 'warn'
}

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await ipLibraryAPI.list({
      tier: activeTier.value,
      market: activeMarket.value === '全部' ? '' : activeMarket.value,
      audience: activeAudience.value === '全部' ? '' : activeAudience.value,
      q: keyword.value.trim(),
    })
    items.value = Array.isArray(data?.items) ? data.items : []
    if (Array.isArray(data?.markets)) markets.value = data.markets
    if (Array.isArray(data?.audiences)) audiences.value = data.audiences
  } catch (err) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function loadMeta() {
  try {
    const meta = await ipLibraryAPI.meta()
    if (Array.isArray(meta?.tiers) && meta.tiers.length) tiers.value = meta.tiers
    if (meta?.pending_hint) pendingHint.value = meta.pending_hint
  } catch { /* ignore */ }
}

async function openTrial(item, buy = false) {
  const id = item?.id ?? item?.slug
  if (id == null || id === '') {
    toast.error('剧本数据异常，无法打开试读')
    return
  }
  if (buy && item?.buyout) {
    toast.error('该剧本已买断，暂不可购买')
    buy = false
  }
  showOrders.value = false
  focusBuy.value = !!buy
  confirmBuy.value = false
  trialTab.value = '概要'
  trialLoading.value = true
  trial.value = { ...item }
  try {
    const detail = await ipLibraryAPI.get(id)
    trial.value = { ...item, ...detail }
    if (trial.value?.buyout) focusBuy.value = false
  } catch (err) {
    toast.error(err?.message || '打开试读失败')
  } finally {
    trialLoading.value = false
    if (focusBuy.value && !trial.value?.buyout) {
      await nextTick()
      document.querySelector('.sw-modal-foot')?.scrollIntoView?.({ block: 'nearest' })
      confirmBuy.value = true
    }
  }
}

function closeTrial() {
  trial.value = null
  focusBuy.value = false
  confirmBuy.value = false
}

function askConfirmBuy() {
  if (!trial.value?.id || ordering.value || trial.value?.buyout) return
  confirmBuy.value = true
}

async function placeOrder() {
  if (!trial.value?.id || ordering.value || trial.value?.buyout) return
  if (!confirmBuy.value) {
    confirmBuy.value = true
    return
  }
  ordering.value = true
  try {
    const res = await ipLibraryAPI.order(trial.value.id)
    toast.success(res?.message || '下单成功，请等待人工确权下发剧本')
    closeTrial()
    showOrders.value = true
    try { await refreshUser?.() } catch { /* ignore */ }
    await loadOrders()
  } catch (err) {
    toast.error(err?.message || '下单失败')
  } finally {
    ordering.value = false
  }
}

async function openOrders() {
  trial.value = null
  confirmBuy.value = false
  showOrders.value = true
  await loadOrders()
}

async function loadOrders() {
  ordersLoading.value = true
  try {
    const data = await ipLibraryAPI.myOrders()
    orders.value = Array.isArray(data?.items) ? data.items : []
    if (data?.pending_hint) pendingHint.value = data.pending_hint
  } catch (err) {
    toast.error(err?.message || '订单加载失败')
  } finally {
    ordersLoading.value = false
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onEsc)
  await loadMeta()
  await reload()
  const openId = String(route.query.open || '').trim()
  if (openId) {
    const hit = items.value.find((it) => String(it.id) === openId || it.slug === openId)
    if (hit) openTrial(hit)
    else {
      try {
        const detail = await ipLibraryAPI.get(openId)
        trial.value = detail
      } catch { /* ignore */ }
    }
  }
})
onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  window.removeEventListener('keydown', onEsc)
  document.documentElement.classList.remove('sw-modal-open')
})
</script>

<style scoped>
.sw-page {
  padding: 24px 40px 56px;
  overflow-y: auto;
  height: 100%;
  background:
    radial-gradient(ellipse at top left, rgba(124, 92, 255, 0.10), transparent 40%),
    var(--bg-0);
}
.sw-hero {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-end;
  margin-bottom: 14px;
}
.sw-title {
  margin: 0;
  font-size: 24px;
  font-weight: 760;
  letter-spacing: -0.03em;
  font-family: var(--font-display);
}
.sw-desc { margin: 4px 0 0; color: var(--text-3); font-size: 13px; }
.sw-hero-actions { display: flex; gap: 10px; align-items: center; }
.sw-search { min-width: 240px; }
.sw-search .input { width: 100%; }

.sw-tier-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}
.sw-tier-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--border);
  background: var(--bg-0);
  color: var(--text-1);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.sw-tier-chip.active {
  background: rgba(124, 92, 255, 0.2);
  border-color: transparent;
  color: #fff;
  font-weight: 650;
}
.sw-tier-name { font-weight: 650; }
.sw-tier-price { color: #f5c451; font-weight: 700; }
.sw-tier-chip.active .sw-tier-price { color: #ffe08a; }
.sw-tier-hint { font-size: 12px; margin-left: 4px; }

.sw-filters { display: flex; flex-direction: column; gap: 10px; margin-bottom: 16px; }
.sw-filter-group { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sw-filter-label { font-size: 12px; color: var(--text-3); width: 36px; }
.chip {
  border: 1px solid var(--border);
  background: var(--bg-0);
  color: var(--text-2);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
}
.chip.active {
  background: var(--accent-bg, rgba(124,92,255,.2));
  color: var(--accent-text, #fff);
  border-color: transparent;
  font-weight: 600;
}

.sw-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
}
.sw-card {
  background: rgba(255,255,255,0.03);
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.sw-card.is-buyout {
  border-color: rgba(245, 196, 81, 0.35);
}
.sw-card.is-buyout .sw-cover {
  filter: saturate(0.85) brightness(0.82);
}
.sw-buyout-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.55) 100%);
  pointer-events: none;
}
.sw-buyout-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 750;
  letter-spacing: 0.04em;
  color: #1a1408;
  background: linear-gradient(180deg, #ffe08a 0%, #f5c451 100%);
  box-shadow:
    0 1px 0 rgba(255,255,255,0.55) inset,
    0 8px 20px rgba(0,0,0,0.35);
}
.sw-buyout-badge::before {
  content: '';
  width: 10px;
  height: 10px;
  border-radius: 2px;
  border: 1.5px solid #1a1408;
  border-top-width: 3px;
  box-sizing: border-box;
}
.sw-buyout-btn {
  opacity: 0.85;
  cursor: not-allowed;
  background: rgba(245, 196, 81, 0.18) !important;
  color: #f5c451 !important;
  border-color: rgba(245, 196, 81, 0.35) !important;
}
.sw-card.skeleton {
  aspect-ratio: 3/4.4;
  cursor: default;
  background: linear-gradient(110deg, var(--bg-2) 20%, var(--bg-3) 40%, var(--bg-2) 60%);
  background-size: 200% 100%;
  animation: shimmer 1.2s infinite linear;
}
@keyframes shimmer { to { background-position: -200% 0; } }

.sw-cover-wrap {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 3/4;
  background: #1a1a22;
  overflow: hidden;
  border: 0;
  padding: 0;
  cursor: pointer;
  text-align: left;
}
.sw-cover-wrap:hover { filter: brightness(1.04); }
.sw-cover { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.sw-cover.placeholder {
  display: grid; place-items: center; width: 100%; height: 100%;
  font-size: 42px; color: #666; font-weight: 700;
}
.sw-badge {
  position: absolute;
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(0,0,0,.55);
  color: #fff;
  pointer-events: none;
}
.sw-badge.market { top: 10px; right: 10px; }
.sw-badge.audience { left: 10px; bottom: 36px; }
.sw-badge.theme { left: 10px; bottom: 10px; max-width: calc(100% - 20px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sw-card-title {
  margin: 10px 12px 0;
  font-size: 14px;
  line-height: 1.4;
  font-weight: 650;
  min-height: 2.8em;
}
.sw-card-meta { margin: 4px 12px 0; font-size: 12px; color: var(--text-3); }
.sw-card-foot {
  margin-top: auto;
  padding: 10px 12px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.sw-card-price { font-size: 13px; font-weight: 700; color: #f5c451; }
.sw-card-btns { display: flex; gap: 6px; flex-shrink: 0; }
.sw-hit {
  pointer-events: auto !important;
  position: relative;
  z-index: 5;
  cursor: pointer;
}

.empty-block { padding: 40px 20px; text-align: center; color: var(--text-3); }

@media (max-width: 900px) {
  .sw-hero { flex-direction: column; align-items: stretch; }
  .sw-search { min-width: 0; }
  .sw-page { padding: 20px 16px 40px; }
}
</style>

<style>
/* Teleport 到 body：弹层遮罩 + 模糊背景 */
html.sw-modal-open,
html.sw-modal-open body {
  overflow: hidden;
}

.sw-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 12000;
  display: grid;
  place-items: center;
  padding: 28px 20px;
  /* 背景更通透，少一点闷糊 */
  background: rgba(6, 8, 14, 0.28);
  backdrop-filter: blur(4px) saturate(1.15);
  -webkit-backdrop-filter: blur(4px) saturate(1.15);
  animation: sw-mask-in 0.18s ease-out;
}

@keyframes sw-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.sw-modal {
  width: min(1120px, 96vw);
  max-height: min(90vh, 960px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  /* 弹层固定深色文字体系，避免浅色主题 --text-* 落到深色玻璃上发黑 */
  color: #f2f4f8;
  --sw-modal-text: #f2f4f8;
  --sw-modal-muted: rgba(242, 244, 248, 0.62);
  --sw-modal-line: rgba(255, 255, 255, 0.14);
  border-radius: 22px;
  /* 近似最新 iOS 毛玻璃 / liquid glass 边缘 */
  background:
    linear-gradient(165deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 38%, rgba(255,255,255,0.02) 100%),
    rgba(22, 24, 32, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.28);
  box-shadow:
    0 1px 0 rgba(255, 255, 255, 0.35) inset,
    0 -1px 0 rgba(255, 255, 255, 0.06) inset,
    0 0 0 0.5px rgba(255, 255, 255, 0.12),
    0 28px 80px rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(28px) saturate(1.55);
  -webkit-backdrop-filter: blur(28px) saturate(1.55);
  isolation: isolate;
  animation: sw-modal-in 0.2s ease-out;
}

/* 浅色主题：面板再实一点，正文强制浅色 */
html[data-theme="light"] .sw-modal-mask {
  background: rgba(15, 18, 28, 0.42);
}
html[data-theme="light"] .sw-modal {
  color: #f4f6fb;
  background:
    linear-gradient(165deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 40%, transparent 100%),
    rgba(18, 20, 28, 0.92);
  border-color: rgba(255, 255, 255, 0.22);
  box-shadow:
    0 1px 0 rgba(255, 255, 255, 0.28) inset,
    0 28px 80px rgba(0, 0, 0, 0.28);
}
html[data-theme="light"] .sw-modal .dim,
html[data-theme="light"] .sw-modal .sw-modal-sub,
html[data-theme="light"] .sw-modal .sw-hint,
html[data-theme="light"] .sw-modal .sw-facts dt,
html[data-theme="light"] .sw-modal .sw-profile small,
html[data-theme="light"] .sw-modal .sw-buy-price small,
html[data-theme="light"] .sw-modal .sw-tabs-hint {
  color: rgba(244, 246, 251, 0.68) !important;
}
html[data-theme="light"] .sw-modal .sw-modal-title,
html[data-theme="light"] .sw-modal .sw-facts dd,
html[data-theme="light"] .sw-modal .sw-prose,
html[data-theme="light"] .sw-modal .sw-script,
html[data-theme="light"] .sw-modal h4,
html[data-theme="light"] .sw-modal strong {
  color: #f4f6fb !important;
}
html[data-theme="light"] .sw-modal-close {
  color: #f4f6fb;
  border-color: rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
}

@keyframes sw-modal-in {
  from { opacity: 0; transform: translateY(12px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.sw-orders-modal { width: min(920px, 96vw); }

.sw-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 18px 22px 14px;
  border-bottom: 1px solid rgba(255,255,255,.10);
  background: linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.02));
  flex-shrink: 0;
}
.sw-modal-head-text { min-width: 0; flex: 1; }
.sw-modal-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.35;
  word-break: break-word;
  color: inherit;
}
.sw-modal-sub { margin: 4px 0 0; font-size: 12px; color: var(--sw-modal-muted, rgba(242,244,248,0.62)); }

.sw-modal-close {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  border: 1px solid rgba(255,255,255,.16);
  background: rgba(255,255,255,0.06);
  color: inherit;
  border-radius: 999px;
  padding: 6px 12px 6px 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.sw-modal-close:hover {
  background: rgba(255,255,255,0.12);
  border-color: rgba(255,255,255,0.28);
}
.sw-modal-close-x {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgba(255,255,255,0.1);
  font-size: 18px;
  line-height: 1;
  font-weight: 500;
}

.sw-tabs {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 22px 0;
  flex-shrink: 0;
  flex-wrap: wrap;
}
.sw-tabs-hint {
  font-size: 12px;
  font-weight: 600;
  color: var(--sw-modal-muted, rgba(255,255,255,0.55));
  letter-spacing: 0.02em;
}
.sw-tab-seg {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.08);
}
.sw-tab {
  appearance: none;
  border: 0;
  margin: 0;
  cursor: pointer;
  border-radius: 11px;
  padding: 9px 16px;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.2;
  color: rgba(255, 255, 255, 0.78);
  background: rgba(255, 255, 255, 0.08);
  transition: background 0.15s, color 0.15s, box-shadow 0.15s, transform 0.12s;
}
.sw-tab:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.16);
  transform: translateY(-1px);
}
.sw-tab.active {
  color: #061018;
  background: linear-gradient(180deg, #7ef0ff 0%, #2fd4e8 100%);
  box-shadow:
    0 1px 0 rgba(255,255,255,0.55) inset,
    0 6px 16px rgba(47, 212, 232, 0.28);
}
.sw-tab.active:hover {
  color: #061018;
  background: linear-gradient(180deg, #9af5ff 0%, #3dddd0 100%);
}

.sw-modal-body {
  padding: 16px 22px 20px;
  overflow: auto;
  flex: 1;
  min-height: 0;
}
.sw-facts {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 8px 12px;
  margin: 0 0 16px;
  font-size: 13px;
}
.sw-facts dt { color: var(--sw-modal-muted, rgba(242,244,248,0.62)); }
.sw-facts dd { margin: 0; color: inherit; }
.sw-facts > div { display: contents; }
.sw-modal-body h4 { margin: 14px 0 8px; font-size: 14px; color: inherit; }
.sw-prose { margin: 0; font-size: 13px; line-height: 1.75; white-space: pre-wrap; color: inherit; }
.sw-profile + .sw-profile { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--sw-modal-line, rgba(255,255,255,.08)); }
.sw-profile h4 { margin: 0 0 6px; color: inherit; }
.sw-profile small { color: var(--sw-modal-muted, rgba(242,244,248,0.62)); font-weight: 500; }
.sw-ep + .sw-ep { margin-top: 18px; }
.sw-script {
  margin: 0;
  white-space: pre-wrap;
  font-family: ui-serif, serif;
  font-size: 13px;
  line-height: 1.75;
  color: inherit;
}
.sw-modal .dim { color: var(--sw-modal-muted, rgba(242,244,248,0.62)); }

.sw-modal-foot {
  border-top: 1px solid rgba(255,255,255,.10);
  padding: 14px 22px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  flex-shrink: 0;
  /* 底部更通透，少糊一层 */
  background: rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(12px) saturate(1.2);
  -webkit-backdrop-filter: blur(12px) saturate(1.2);
}
.sw-buy-actions { display: flex; gap: 8px; align-items: center; flex-shrink: 0; }
.sw-buy-confirm { flex-wrap: wrap; justify-content: flex-end; }
.sw-buy-price { font-size: 18px; font-weight: 750; color: #f5c451; }
.sw-buy-price small { font-size: 12px; color: var(--sw-modal-muted, rgba(242,244,248,0.62)); font-weight: 500; margin-left: 6px; }
.sw-hint { margin: 4px 0 0; font-size: 12px; color: var(--sw-modal-muted, rgba(242,244,248,0.62)); }
.sw-orders-list { padding: 8px 12px 16px; overflow: auto; flex: 1; min-height: 0; }
.sw-order-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border-bottom: 1px solid var(--sw-modal-line, rgba(255,255,255,.08));
  color: inherit;
}
.sw-order-hint { margin: 6px 0 0; color: #f5c451; font-size: 12px; }
.sw-order-side { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.sw-modal .tag.ok { background: rgba(34,197,94,.15); color: #86efac; }
.sw-modal .tag.warn { background: rgba(245,196,81,.15); color: #f5c451; }
.sw-modal .tag.bad { background: rgba(248,113,113,.15); color: #fca5a5; }

@media (max-width: 640px) {
  .sw-modal-mask { padding: 12px; align-items: end; }
  .sw-modal { width: 100%; max-height: 92vh; border-radius: 20px 20px 14px 14px; }
  .sw-modal-foot { flex-direction: column; align-items: stretch; }
}
</style>
