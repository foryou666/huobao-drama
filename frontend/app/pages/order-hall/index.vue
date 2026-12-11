<template>
  <div class="oh-page">
    <ol class="oh-flow">
      <li><b>01</b><div><strong>入驻评级</strong><span>交入驻试稿，评级决定能接哪些单</span></div></li>
      <li><b>02</b><div><strong>报名并试稿</strong><span>每个项目单独试稿，按要求交片</span></div></li>
      <li><b>03</b><div><strong>中标交付结算</strong><span>分集验收，结算进钱包可提现</span></div></li>
    </ol>

    <header class="oh-hero">
      <div>
        <p class="oh-kicker">平台自营项目池</p>
        <h1>找到适合你的下一单</h1>
        <p class="oh-lead">短剧承制、短剧剪辑持续放单。完整剧名、脚本和结算细则需入驻评级后解锁。</p>
      </div>
      <div class="oh-me">
        <div class="oh-level" :data-level="producer.level || 'none'">
          <span>我的评级</span>
          <strong>{{ producer.level ? `${producer.level} 级` : '未评级' }}</strong>
          <small>{{ producerHint }}</small>
        </div>
        <div class="oh-me-actions">
          <NuxtLink to="/order-hall/producer" class="btn">{{ producer.level ? '团队资料' : '去入驻' }}</NuxtLink>
          <NuxtLink to="/order-hall/mine" class="btn">我的接单</NuxtLink>
          <NuxtLink v-if="isAdmin" to="/order-hall/admin" class="btn btn-primary">运营台</NuxtLink>
        </div>
      </div>
    </header>

    <section class="oh-toolbar">
      <input v-model="keyword" class="input oh-search" placeholder="搜索题材、项目或创作要求" @keyup.enter="load" />
      <div class="oh-tabs">
        <button
          v-for="tab in categoryTabs"
          :key="tab.id"
          type="button"
          :class="{ active: category === tab.id }"
          @click="category = tab.id"
        >{{ tab.label }}</button>
      </div>
      <select v-model="mode" class="input oh-select">
        <option value="">全部合作方式</option>
        <option v-for="item in meta?.modes || []" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
      <select v-model="sort" class="input oh-select">
        <option value="recommended">推荐排序</option>
        <option value="latest">最新发布</option>
        <option value="price">项目额从高到低</option>
        <option value="deadline">截止时间最近</option>
      </select>
      <label class="oh-check"><input v-model="eligibleOnly" type="checkbox" /> 只看我能接的</label>
    </section>

    <p v-if="error" class="oh-error">{{ error }}</p>
    <p v-if="lockToast" class="oh-toast">{{ lockToast }}</p>
    <div class="oh-count">
      <span><b>{{ displayItems.length }}</b> 个匹配任务</span>
      <span class="oh-live">大厅持续更新中</span>
    </div>

    <p v-if="!loading && !displayItems.length" class="oh-empty">暂时没有符合条件的项目。换个筛选条件，或者先去完成入驻评级。</p>

    <section class="oh-grid">
      <component
        :is="item.locked ? 'button' : NuxtLink"
        v-for="item in displayItems"
        :key="item.id"
        :to="item.locked ? undefined : `/order-hall/${item.id}`"
        type="button"
        class="oh-card"
        :class="{ locked: item.locked }"
        :data-category="item.category"
        @click="item.locked ? onLockedClick($event) : undefined"
      >
        <div class="oh-card-top">
          <span class="oh-cat">{{ labelOf(categoryList, item.category) }}</span>
          <span class="oh-badge">{{ badgeOf(item) }}</span>
        </div>
        <h2>{{ item.title }}</h2>
        <p class="oh-sub">{{ item.subtitle }}</p>
        <div class="oh-tags" :class="{ blur: item.locked }">
          <span v-for="tag in item.tags" :key="tag">{{ tag }}</span>
          <span v-if="item.locked" class="oh-tag-veil" aria-hidden="true">点击查看完整标签</span>
        </div>
        <div class="oh-money" :class="{ soft: item.locked }">
          <small>{{ headline(item).label }}</small>
          <strong>{{ headline(item).value }}</strong>
          <em>{{ headline(item).unit }}</em>
        </div>
        <dl class="oh-specs" :class="{ blurish: item.locked }">
          <div><dt>交付规模</dt><dd>{{ scaleLabel(item) }}</dd></div>
          <div><dt>项目周期</dt><dd>{{ item.cycle_days }} 天</dd></div>
          <div><dt>画面比例</dt><dd>{{ item.aspect_ratio }}</dd></div>
          <div><dt>合作方式</dt><dd>{{ modeLabel(item) }}</dd></div>
        </dl>
        <div class="oh-bar"><i :style="{ width: `${Math.min(100, (item.applicant_count / Math.max(item.max_applicants, 1)) * 100)}%` }" /></div>
        <p class="oh-quota">{{ item.applicant_count }} 人报名 · {{ item.max_applicants }} 个名额 · {{ item.min_level }} 级及以上</p>
        <div class="oh-card-foot">
          <span>{{ footNote(item) }}</span>
          <span class="oh-go">{{ item.locked ? '点击查看' : item.my_status ? labelOf(meta?.application_statuses, item.my_status) : '查看任务' }} →</span>
        </div>
        <div v-if="item.locked" class="oh-lock" aria-hidden="true">
          <span class="oh-lock-btn">点击查看</span>
          <small>入驻评级后解锁完整详情</small>
        </div>
      </component>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { NuxtLink } from '#components'
import { orderHallAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import { deadlineLabel, headline, labelOf, scaleLabel } from '~/utils/order-hall'
import { filterOrderHallDemos, ORDER_HALL_DEMO_CATEGORIES } from '~/utils/order-hall-demo'

const { isAdmin } = useAuth()
const meta = ref(null)
const liveItems = ref([])
const producer = ref({ status: 'draft', level: '', can_take_orders: false })
const keyword = ref('')
const category = ref('')
const mode = ref('')
const sort = ref('recommended')
const eligibleOnly = ref(false)
const loading = ref(true)
const error = ref('')
const lockToast = ref('')
let toastTimer = 0

const categoryList = computed(() => meta.value?.categories?.length ? meta.value.categories : ORDER_HALL_DEMO_CATEGORIES)
const categoryTabs = computed(() => [{ id: '', label: '全部任务' }, ...categoryList.value])

const demoItems = computed(() => filterOrderHallDemos({
  category: category.value,
  mode: mode.value,
  q: keyword.value.trim(),
  sort: sort.value,
  eligibleOnly: eligibleOnly.value,
}))

const displayItems = computed(() => [...liveItems.value, ...demoItems.value])

const producerHint = computed(() => {
  const status = producer.value.status
  if (status === 'pending') return '评级申请处理中'
  if (status === 'suspended') return '已暂停接单'
  if (producer.value.level) return '可报名同级及以下门槛的项目'
  if (status === 'rejected') return '入驻试稿未通过，可修改后重新申请'
  return '先交入驻试稿，评级后才能报名'
})

function badgeOf(item) {
  if (item.locked) return item.urgent ? '急招 · 待解锁' : item.featured ? '精选 · 待解锁' : '示意订单'
  if (item.status === 'reviewing') return '试稿评审中'
  if (item.status === 'in_production') return '已开拍'
  if (item.urgent) return '急招'
  if (item.featured) return '精选项目'
  return '开放试稿'
}

function modeLabel(item) {
  if (item.locked) {
    if (item.showcase_price?.unit?.includes('分钟')) return '按分钟'
    if (item.showcase_price?.unit?.includes('部')) return '按部'
  }
  return labelOf(meta.value?.modes, item.mode)
}

function footNote(item) {
  if (item.locked) return '完整剧名与脚本需解锁'
  if (item.status !== 'open') return labelOf(meta.value?.project_statuses, item.status)
  if (!item.eligible) return item.ineligible_reason?.startsWith('先完成') ? '入驻后可报名' : `需 ${item.min_level} 级`
  return deadlineLabel(item)
}

function onLockedClick(event) {
  event.preventDefault()
  lockToast.value = '暂无权限查看完整详情。先去入驻评级，通过后可解锁剧名、脚本与报名。'
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { lockToast.value = '' }, 3200)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await orderHallAPI.projects({
      category: category.value,
      mode: mode.value,
      q: keyword.value.trim(),
      sort: sort.value,
      eligible: eligibleOnly.value,
    })
    liveItems.value = (res.items || []).map((item) => ({ ...item, locked: false }))
    producer.value = res.producer || producer.value
  } catch (err) {
    error.value = err?.message || '接单大厅加载失败'
    liveItems.value = []
  } finally {
    loading.value = false
  }
}

watch([category, mode, sort, eligibleOnly], load)

onMounted(async () => {
  try {
    meta.value = await orderHallAPI.meta()
  } catch { /* 目录失败时用前端示意分类 */ }
  await load()
})
</script>

<style scoped>
/* layout .content 限高且 overflow:hidden，页面根节点必须自己滚 */
.oh-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px 20px 72px;
  color: var(--text-1);
  --oh-accent: #f97316;
}
.oh-flow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 0 0 24px; padding: 14px 18px; list-style: none; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-1); }
.oh-flow li { display: flex; gap: 12px; align-items: center; }
.oh-flow b { color: var(--oh-accent); font-size: 22px; font-weight: 700; }
.oh-flow strong { display: block; color: var(--text-0); font-size: 14px; }
.oh-flow span { color: var(--text-2); font-size: 12px; }
.oh-hero { display: flex; justify-content: space-between; gap: 24px; align-items: flex-end; flex-wrap: wrap; }
.oh-kicker { margin: 0 0 8px; color: var(--oh-accent); font-size: 13px; letter-spacing: 0.08em; }
.oh-hero h1 { margin: 0; color: var(--text-0); font-size: 36px; font-weight: 750; }
.oh-lead { margin: 10px 0 0; color: var(--text-2); }
.oh-me { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.oh-level { padding: 10px 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-1); min-width: 170px; }
.oh-level span, .oh-level small { display: block; color: var(--text-2); font-size: 12px; }
.oh-level strong { color: var(--text-0); font-size: 20px; }
.oh-level[data-level="S"] strong { color: #fbbf24; }
.oh-level[data-level="A"] strong { color: var(--oh-accent); }
.oh-me-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.oh-toolbar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 24px 0 12px; padding: 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-1); }
.oh-search { flex: 1 1 260px; }
.oh-select { width: auto; }
.oh-tabs { display: flex; gap: 4px; padding: 4px; border-radius: 10px; background: var(--bg-2); }
.oh-tabs button { border: 0; padding: 6px 12px; border-radius: 8px; background: transparent; color: var(--text-2); cursor: pointer; font-size: 13px; }
.oh-tabs button.active { background: var(--oh-accent); color: #fff; }
.oh-check { display: flex; gap: 6px; align-items: center; color: var(--text-2); font-size: 13px; }
.oh-error { color: #f87171; }
.oh-toast { margin: 0 0 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--oh-accent) 40%, var(--border)); background: color-mix(in srgb, var(--oh-accent) 14%, var(--bg-1)); color: var(--text-0); font-size: 13px; }
.oh-count { display: flex; justify-content: space-between; color: var(--text-2); font-size: 13px; margin-bottom: 12px; }
.oh-count b { color: var(--oh-accent); }
.oh-live::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: #34d399; }
.oh-empty { padding: 40px 0; text-align: center; color: var(--text-2); }
.oh-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.oh-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--oh-accent) 7%, var(--bg-1)), var(--bg-1) 40%);
  color: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.15s, transform 0.15s;
  overflow: hidden;
  font: inherit;
}
.oh-card[data-category="short_edit"] { --oh-accent: #38bdf8; }
.oh-card[data-category="comic_drama"] { --oh-accent: #fbbf24; }
.oh-card:hover { border-color: var(--oh-accent); transform: translateY(-2px); }
.oh-card.locked:hover .oh-lock { opacity: 1; }
.oh-card-top { display: flex; justify-content: space-between; align-items: center; }
.oh-cat { color: var(--oh-accent); font-size: 12px; font-weight: 600; }
.oh-badge { padding: 3px 8px; border: 1px solid var(--border); border-radius: 6px; font-size: 12px; color: var(--text-1); background: var(--bg-2); }
.oh-card h2 { margin: 4px 0 0; color: var(--text-0); font-size: 22px; }
.oh-sub { margin: 0; color: var(--text-2); font-size: 13px; }
.oh-tags { position: relative; display: flex; flex-wrap: wrap; gap: 6px; min-height: 24px; }
.oh-tags span { padding: 2px 8px; border: 1px solid var(--border); border-radius: 6px; font-size: 12px; color: var(--text-2); }
.oh-tags.blur > span:not(.oh-tag-veil) {
  filter: blur(3.5px);
  opacity: 0.72;
  user-select: none;
}
.oh-tag-veil {
  position: absolute;
  right: 0;
  bottom: -2px;
  padding: 4px 10px !important;
  border-radius: 999px !important;
  border-color: color-mix(in srgb, var(--oh-accent) 35%, var(--border)) !important;
  background: color-mix(in srgb, var(--bg-1) 82%, transparent) !important;
  color: var(--oh-accent) !important;
  font-size: 11px !important;
  filter: none !important;
  opacity: 1 !important;
  backdrop-filter: blur(2px);
}
.oh-money { padding: 12px 14px; border-radius: 12px; background: var(--bg-2); }
.oh-money.soft strong { letter-spacing: 0.02em; }
.oh-money small { display: block; color: var(--text-2); font-size: 12px; }
.oh-money strong { color: var(--text-0); font-size: 26px; font-weight: 750; }
.oh-money em { margin-left: 4px; color: var(--text-2); font-size: 12px; font-style: normal; }
.oh-specs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin: 0; }
.oh-specs.blurish > div:nth-child(odd) dd { filter: blur(2.5px); opacity: 0.8; }
.oh-specs dt { color: var(--text-2); font-size: 12px; }
.oh-specs dd { margin: 2px 0 0; color: var(--text-0); font-size: 13px; }
.oh-bar { height: 3px; border-radius: 3px; background: var(--bg-2); overflow: hidden; }
.oh-bar i { display: block; height: 100%; background: var(--oh-accent); }
.oh-quota { margin: 0; color: var(--text-2); font-size: 12px; }
.oh-card-foot { display: flex; justify-content: space-between; align-items: center; padding-top: 10px; border-top: 1px solid var(--border); font-size: 12px; color: var(--text-2); }
.oh-go { padding: 5px 10px; border-radius: 8px; background: color-mix(in srgb, var(--oh-accent) 18%, transparent); color: var(--oh-accent); font-weight: 600; }
.oh-lock {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  padding: 56px 16px 18px;
  background: linear-gradient(180deg, transparent, color-mix(in srgb, var(--bg-1) 55%, transparent) 35%, color-mix(in srgb, var(--bg-1) 92%, transparent));
  opacity: 0.92;
  transition: opacity 0.15s;
  pointer-events: none;
}
.oh-lock-btn {
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--oh-accent);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  box-shadow: 0 8px 24px color-mix(in srgb, var(--oh-accent) 35%, transparent);
}
.oh-lock small { color: var(--text-2); font-size: 11px; }
@media (max-width: 980px) { .oh-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 680px) {
  .oh-grid, .oh-flow { grid-template-columns: 1fr; }
  .oh-hero h1 { font-size: 28px; }
}
</style>
