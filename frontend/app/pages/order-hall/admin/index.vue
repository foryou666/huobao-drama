<template>
  <div class="oh-page">
    <NuxtLink to="/order-hall" class="oh-back">← 返回接单大厅</NuxtLink>
    <header class="oh-header">
      <div>
        <h1>接单运营台</h1>
        <p>发项目、给承制方评级、评审试稿定标、逐集验收、录入分成。承制方看到的就是这里的结果。</p>
      </div>
      <NuxtLink to="/order-hall/admin/new" class="btn btn-primary">发布新项目</NuxtLink>
    </header>
    <p v-if="error" class="oh-error">{{ error }}</p>

    <section class="oh-stats">
      <button type="button" @click="tab = 'producers'; producerFilter = 'pending'"><span>待评级</span><strong :class="{ hot: overview.pending_producers }">{{ overview.pending_producers || 0 }}</strong></button>
      <button type="button" @click="tab = 'projects'"><span>待评试稿</span><strong :class="{ hot: overview.submitted_trials }">{{ overview.submitted_trials || 0 }}</strong></button>
      <button type="button" @click="tab = 'projects'"><span>待验收分集</span><strong :class="{ hot: overview.pending_deliveries }">{{ overview.pending_deliveries || 0 }}</strong></button>
      <button type="button" @click="tab = 'projects'"><span>报名中项目</span><strong>{{ overview.open_projects || 0 }}</strong></button>
      <button type="button" @click="tab = 'projects'"><span>制作中项目</span><strong>{{ overview.in_production || 0 }}</strong></button>
      <button type="button" @click="tab = 'producers'; producerFilter = ''"><span>已评级团队</span><strong>{{ overview.rated_producers || 0 }}</strong></button>
    </section>

    <div class="oh-tabs">
      <button type="button" :class="{ active: tab === 'projects' }" @click="tab = 'projects'">项目</button>
      <button type="button" :class="{ active: tab === 'producers' }" @click="tab = 'producers'">承制方评级</button>
    </div>

    <section v-if="tab === 'projects'" class="oh-card">
      <div class="oh-card-head">
        <h2>项目池</h2>
        <select v-model="projectFilter" class="input oh-select">
          <option value="">全部状态</option>
          <option v-for="item in meta?.project_statuses || []" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
      </div>
      <p v-if="!filteredProjects.length" class="dim">还没有项目。点右上角“发布新项目”。</p>
      <table v-else class="oh-table">
        <thead><tr><th>项目</th><th>合作方式</th><th>状态</th><th>报名</th><th>待处理</th><th>中标团队</th><th></th></tr></thead>
        <tbody>
          <tr v-for="item in filteredProjects" :key="item.id">
            <td><strong>{{ item.title }}</strong><small>{{ item.code }} · {{ labelOf(meta?.categories, item.category) }} · {{ scaleLabel(item) }}</small></td>
            <td>{{ labelOf(meta?.modes, item.mode) }}<small>{{ priceLine(item) }}</small></td>
            <td><span class="oh-pill" :data-status="item.status">{{ labelOf(meta?.project_statuses, item.status) }}</span></td>
            <td>{{ item.applicant_count }}/{{ item.max_applicants }}<small>{{ item.min_level }} 级起</small></td>
            <td>
              <small v-if="item.submitted_trials" class="hot">{{ item.submitted_trials }} 份试稿待评</small>
              <small v-if="item.pending_deliveries" class="hot">{{ item.pending_deliveries }} 集待验收</small>
              <small v-if="item.status === 'in_production'">已验收 {{ item.accepted_deliveries }}/{{ item.total_episodes }}</small>
            </td>
            <td>{{ item.awarded_name || '—' }}</td>
            <td><NuxtLink :to="`/order-hall/admin/${item.id}`">处理</NuxtLink></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section v-else class="oh-card">
      <div class="oh-card-head">
        <h2>承制方</h2>
        <select v-model="producerFilter" class="input oh-select">
          <option value="">全部</option>
          <option v-for="item in meta?.producer_statuses || []" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
      </div>
      <p v-if="!filteredProducers.length" class="dim">没有符合条件的承制方。</p>
      <article v-for="item in filteredProducers" :key="item.user_id" class="oh-producer">
        <div class="oh-producer-head" @click="toggle(item)">
          <div>
            <strong>{{ item.team_name || item.display_name || item.username }}</strong>
            <small>{{ item.username }} · {{ item.team_size }} 人 · {{ item.specialties.join('、') || '未填题材' }}</small>
          </div>
          <div class="oh-producer-meta">
            <span class="oh-pill" :data-status="item.status">{{ labelOf(meta?.producer_statuses, item.status) }}</span>
            <span class="oh-lv">{{ item.level ? `${item.level} 级` : '未评级' }}</span>
            <small>中标 {{ item.awarded_count }} · 完结 {{ item.completed_count }}</small>
          </div>
        </div>
        <div v-if="openId === item.user_id" class="oh-producer-body">
          <dl class="oh-dl">
            <div><dt>联系人</dt><dd>{{ item.contact_name || '—' }}</dd></div>
            <div><dt>手机</dt><dd>{{ item.phone || '—' }}</dd></div>
            <div><dt>微信</dt><dd>{{ item.wechat || '—' }}</dd></div>
            <div><dt>申请时间</dt><dd>{{ formatTime(item.applied_at) }}</dd></div>
          </dl>
          <p class="oh-text">{{ item.intro || '未填团队介绍' }}</p>
          <div class="oh-two">
            <div><h3>入驻试稿</h3><OrderHallFiles :model-value="item.trial_files" kind="trial" readonly /></div>
            <div><h3>作品集</h3><OrderHallFiles :model-value="item.portfolio" kind="portfolio" readonly /></div>
          </div>
          <div class="oh-rate">
            <select v-model="rate.level" class="input">
              <option value="">选择评级</option>
              <option v-for="lv in meta?.levels || []" :key="lv.id" :value="lv.id">{{ lv.label }}</option>
            </select>
            <input v-model="rate.review_note" class="input" maxlength="1000" placeholder="反馈（不通过或暂停时必填，团队会看到）" />
            <button type="button" class="btn btn-primary" :disabled="busy" @click="rateProducer(item, 'rated')">评级通过</button>
            <button type="button" class="btn" :disabled="busy" @click="rateProducer(item, 'rejected')">不通过</button>
            <button type="button" class="btn btn-ghost" :disabled="busy" @click="rateProducer(item, 'suspended')">暂停接单</button>
          </div>
        </div>
      </article>
    </section>
    <p v-if="msg" class="oh-msg">{{ msg }}</p>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { orderHallAPI } from '~/composables/useApi'
import { formatTime, labelOf, priceLine, scaleLabel } from '~/utils/order-hall'

const meta = ref(null)
const overview = ref({})
const projects = ref([])
const producers = ref([])
const tab = ref('projects')
const projectFilter = ref('')
const producerFilter = ref('')
const openId = ref(0)
const rate = reactive({ level: '', review_note: '' })
const busy = ref(false)
const error = ref('')
const msg = ref('')

const filteredProjects = computed(() => projects.value.filter((item) => !projectFilter.value || item.status === projectFilter.value))
const filteredProducers = computed(() => producers.value.filter((item) => !producerFilter.value || item.status === producerFilter.value))

function toggle(item) {
  openId.value = openId.value === item.user_id ? 0 : item.user_id
  rate.level = item.level || ''
  rate.review_note = item.review_note || ''
}

async function load() {
  const [metaRes, overviewRes, projectRes, producerRes] = await Promise.all([
    meta.value ? Promise.resolve(meta.value) : orderHallAPI.meta(),
    orderHallAPI.adminOverview(),
    orderHallAPI.adminProjects(),
    orderHallAPI.adminProducers(),
  ])
  meta.value = metaRes
  overview.value = overviewRes
  projects.value = projectRes.items || []
  producers.value = producerRes.items || []
}

async function rateProducer(item, status) {
  busy.value = true
  msg.value = ''
  try {
    await orderHallAPI.adminRateProducer(item.user_id, { status, level: rate.level, review_note: rate.review_note })
    msg.value = `${item.team_name || item.username}：${labelOf(meta.value?.producer_statuses, status)}`
    await load()
  } catch (err) {
    msg.value = err?.message || '评级失败'
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  try {
    await load()
  } catch (err) {
    error.value = err?.message || '运营台加载失败'
  }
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
  padding: 20px 20px 80px;
  color: var(--text-1);
  --oh-accent: #f97316;
}
.oh-back { color: var(--accent-text); font-size: 13px; }
.oh-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.oh-header h1 { margin: 12px 0 6px; color: var(--text-0); }
.oh-header p, .dim { margin: 0; color: var(--text-2); }
.oh-error { color: #f87171; }
.oh-msg { color: var(--accent-text); font-size: 13px; }
.oh-stats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin: 18px 0; }
.oh-stats button { text-align: left; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-1); color: inherit; cursor: pointer; }
.oh-stats span { display: block; color: var(--text-2); font-size: 12px; }
.oh-stats strong { color: var(--text-0); font-size: 22px; }
.oh-stats strong.hot, small.hot { color: var(--oh-accent); }
.oh-tabs { display: inline-flex; gap: 4px; padding: 4px; border-radius: 10px; background: var(--bg-2); }
.oh-tabs button { border: 0; padding: 6px 14px; border-radius: 8px; background: transparent; color: var(--text-2); cursor: pointer; }
.oh-tabs button.active { background: var(--oh-accent); color: #fff; }
.oh-card { margin-top: 12px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.oh-card h2 { margin: 0; color: var(--text-0); font-size: 16px; }
.oh-card h3 { margin: 0 0 6px; color: var(--text-2); font-size: 13px; font-weight: 500; }
.oh-card-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
.oh-select { width: auto; }
.oh-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.oh-table th, .oh-table td { padding: 9px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.oh-table small { display: block; margin-top: 2px; color: var(--text-2); }
.oh-pill { padding: 2px 8px; border-radius: 999px; background: var(--bg-2); font-size: 12px; white-space: nowrap; }
.oh-pill[data-status="open"], .oh-pill[data-status="rated"] { color: #34d399; }
.oh-pill[data-status="reviewing"], .oh-pill[data-status="pending"] { color: #fbbf24; }
.oh-pill[data-status="in_production"] { color: var(--oh-accent); }
.oh-pill[data-status="rejected"], .oh-pill[data-status="suspended"], .oh-pill[data-status="closed"] { color: #f87171; }
.oh-producer { border-top: 1px solid var(--border); }
.oh-producer-head { display: flex; justify-content: space-between; gap: 12px; padding: 12px 4px; cursor: pointer; }
.oh-producer-head strong { color: var(--text-0); }
.oh-producer-head small { display: block; color: var(--text-2); font-size: 12px; }
.oh-producer-meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
.oh-lv { color: var(--oh-accent); font-weight: 600; }
.oh-producer-body { display: grid; gap: 12px; padding: 0 4px 16px; }
.oh-dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 0; }
.oh-dl dt { color: var(--text-2); font-size: 12px; }
.oh-dl dd { margin: 2px 0 0; }
.oh-text { margin: 0; white-space: pre-wrap; color: var(--text-1); font-size: 13px; }
.oh-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.oh-rate { display: grid; grid-template-columns: 160px minmax(0, 1fr) auto auto auto; gap: 8px; align-items: center; }
@media (max-width: 900px) {
  .oh-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .oh-two, .oh-dl, .oh-rate { grid-template-columns: 1fr; }
}
</style>
