<template>
  <div class="settings-scroll admin-camp-stats">
    <div class="settings-head">
      <h2 class="settings-title">训练营用量</h2>
      <p class="settings-desc">
        「{{ data?.team_name || '实战营' }}」团队学员（不含站点管理员与团队所有者/管理员）按东八区（Asia/Shanghai）日历日统计：每天 0:00–24:00（不含次日 0 点）。生图/生视频按任务状态拆成功与失败；积分消耗为当日扣费减去对应失败退款后的净消耗。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="camp-toolbar">
        <label class="camp-date-field">
          <span>日期</span>
          <input v-model="selectedDate" class="input" type="date" @change="loadDay" />
        </label>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="goToday">今天</button>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="shiftDay(-1)">前一天</button>
        <button type="button" class="btn btn-sm" :disabled="loading || (!!data?.today && selectedDate >= data.today)" @click="shiftDay(1)">后一天</button>
        <button type="button" class="btn btn-sm btn-primary" :disabled="loading" @click="reload">
          {{ loading ? '加载中…' : '刷新' }}
        </button>
        <span v-if="data?.is_future" class="tag">未到该日</span>
        <span v-else-if="data?.is_today" class="tag tag-success">今天</span>
      </div>
      <div class="camp-day-chips">
        <button
          v-for="d in recentDays"
          :key="d"
          type="button"
          class="camp-chip"
          :class="{ on: d === selectedDate }"
          @click="selectDate(d)"
        >{{ chipLabel(d) }}</button>
      </div>
    </section>

    <section class="setup-panel card">
      <div class="quota-summary">
        <div class="quota-stat">
          <span class="dim">学员</span>
          <strong>{{ totals.members || 0 }}</strong>
        </div>
        <div class="quota-stat">
          <span class="dim">生图成功 / 失败</span>
          <strong>{{ splitText(totals.images_ok, totals.images_fail, totals.images_pending) }}</strong>
        </div>
        <div class="quota-stat">
          <span class="dim">生视频成功 / 失败</span>
          <strong>{{ splitText(totals.videos_ok, totals.videos_fail, totals.videos_pending) }}</strong>
        </div>
        <div class="quota-stat">
          <span class="dim">当日积分净消耗</span>
          <strong>{{ totals.credits_spent || 0 }}</strong>
          <em v-if="totals.credits_refunded" class="quota-sub">已退 {{ totals.credits_refunded }}</em>
        </div>
        <div class="quota-stat">
          <span class="dim">{{ data?.is_today || data?.is_future ? '当前余额合计' : '当日结余合计' }}</span>
          <strong>{{ totals.balance || 0 }}</strong>
        </div>
      </div>
      <p v-if="loadError" class="course-error">{{ loadError }}</p>
      <p v-else-if="!data?.teams?.length" class="dim records-empty">未找到「实战营 / 训练营」团队。</p>
      <div v-else class="records-table-wrap">
        <table class="records-table">
          <thead>
            <tr>
              <th>学员</th>
              <th>用户名</th>
              <th>生图成功</th>
              <th>生图失败</th>
              <th>生视频成功</th>
              <th>生视频失败</th>
              <th>积分净消耗</th>
              <th>已退积分</th>
              <th>余额</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in items" :key="row.user_id">
              <td>
                {{ row.display_name }}
                <span v-if="row.team_role && row.team_role !== 'member'" class="tag">{{ roleLabel(row.team_role) }}</span>
              </td>
              <td class="dim mono">{{ row.username }}</td>
              <td class="mono">{{ row.images_ok || 0 }}{{ pendingHint(row.images_pending) }}</td>
              <td class="mono" :class="{ fail: row.images_fail }">{{ row.images_fail || 0 }}</td>
              <td class="mono">{{ row.videos_ok || 0 }}{{ pendingHint(row.videos_pending) }}</td>
              <td class="mono" :class="{ fail: row.videos_fail }">{{ row.videos_fail || 0 }}</td>
              <td class="mono">{{ row.credits_spent || 0 }}</td>
              <td class="mono dim">{{ row.credits_refunded || 0 }}</td>
              <td class="mono">{{ row.balance }}</td>
            </tr>
            <tr class="camp-total-row">
              <td colspan="2">团队合计</td>
              <td class="mono">{{ totals.images_ok || 0 }}{{ pendingHint(totals.images_pending) }}</td>
              <td class="mono">{{ totals.images_fail || 0 }}</td>
              <td class="mono">{{ totals.videos_ok || 0 }}{{ pendingHint(totals.videos_pending) }}</td>
              <td class="mono">{{ totals.videos_fail || 0 }}</td>
              <td class="mono">{{ totals.credits_spent || 0 }}</td>
              <td class="mono dim">{{ totals.credits_refunded || 0 }}</td>
              <td class="mono">{{ totals.balance || 0 }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="setup-panel card">
      <div class="camp-range-head">
        <div class="setup-title">最近 {{ rangeSpan }} 天 · 团队每日合计</div>
        <div class="camp-range-tabs">
          <button
            v-for="n in [10, 30]"
            :key="n"
            type="button"
            class="camp-chip"
            :class="{ on: rangeSpan === n }"
            :disabled="rangeLoading"
            @click="setRangeSpan(n)"
          >近 {{ n }} 天</button>
        </div>
      </div>
      <p class="setup-desc">今天在最上面，往下依次是昨天、前天…（不含管理员）。点击日期可查看学员明细。</p>
      <div v-if="rangeLoading && !rangeDays.length" class="dim records-empty">加载趋势…</div>
      <div v-else class="records-table-wrap">
        <table class="records-table">
          <thead>
            <tr>
              <th>日期</th>
              <th>生图成功 / 失败</th>
              <th>生视频成功 / 失败</th>
              <th>积分净消耗</th>
              <th>余额合计</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="day in rangeDays"
              :key="day.date"
              class="camp-range-row"
              :class="{ on: day.date === selectedDate, future: day.is_future }"
              @click="selectDate(day.date)"
            >
              <td>
                {{ day.date }}
                <span v-if="day.is_today" class="tag tag-success">今天</span>
                <span v-else-if="day.is_future" class="tag">未到</span>
              </td>
              <td class="mono">{{ splitText(day.images_ok, day.images_fail) }}</td>
              <td class="mono">{{ splitText(day.videos_ok, day.videos_fail) }}</td>
              <td class="mono">{{ day.credits_spent }}<span v-if="day.credits_refunded" class="dim">（退 {{ day.credits_refunded }}）</span></td>
              <td class="mono">{{ day.balance }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { courseAPI } from '~/composables/useApi'

const loading = ref(false)
const rangeLoading = ref(false)
const loadError = ref('')
const selectedDate = ref('')
const data = ref(null)
const rangeDays = ref([])
const rangeSpan = ref(10)

const items = computed(() => data.value?.items || [])
const totals = computed(() => data.value?.totals || {})

const recentDays = computed(() => {
  const today = data.value?.today || selectedDate.value
  if (!today) return []
  return Array.from({ length: 14 }, (_, i) => addDays(today, -i))
})

function addDays(dateStr, days) {
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d + days))
  const yy = dt.getUTCFullYear()
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function chipLabel(dateStr) {
  const today = data.value?.today
  if (dateStr === today) return '今天'
  if (today && dateStr === addDays(today, -1)) return '昨天'
  if (today && dateStr === addDays(today, -2)) return '前天'
  return dateStr.slice(5)
}

function roleLabel(role) {
  if (role === 'owner') return '所有者'
  if (role === 'admin') return '管理员'
  return role
}

function splitText(ok, fail, pending) {
  const success = Number(ok) || 0
  const failed = Number(fail) || 0
  const wait = Number(pending) || 0
  return wait > 0 ? `${success} / ${failed}（进行中 ${wait}）` : `${success} / ${failed}`
}

function pendingHint(pending) {
  const wait = Number(pending) || 0
  return wait > 0 ? `（${wait}进行中）` : ''
}

async function loadDay() {
  if (!selectedDate.value) return
  loading.value = true
  loadError.value = ''
  try {
    data.value = await courseAPI.campStats(selectedDate.value)
    selectedDate.value = data.value.date
  } catch (err) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function loadRange() {
  rangeLoading.value = true
  try {
    const res = await courseAPI.campStatsRange({ days: rangeSpan.value })
    rangeDays.value = res.days || []
    if (!selectedDate.value && res.today) selectedDate.value = res.today
  } catch {
    rangeDays.value = []
  } finally {
    rangeLoading.value = false
  }
}

function setRangeSpan(n) {
  if (rangeSpan.value === n) return
  rangeSpan.value = n
  loadRange()
}

function selectDate(date) {
  selectedDate.value = date
  loadDay()
}

function goToday() {
  selectedDate.value = data.value?.today || selectedDate.value
  loadDay()
}

function shiftDay(delta) {
  if (!selectedDate.value) return
  selectedDate.value = addDays(selectedDate.value, delta)
  loadDay()
}

async function reload() {
  await Promise.all([loadDay(), loadRange()])
}

onMounted(async () => {
  await loadRange()
  if (!selectedDate.value) selectedDate.value = rangeDays.value[0]?.date || ''
  await loadDay()
})
</script>

<style scoped>
.admin-camp-stats {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.camp-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.camp-date-field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-2, #a8a8a8);
}
.camp-date-field .input {
  width: 150px;
}
.camp-day-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
.camp-chip {
  appearance: none;
  border: 1px solid var(--border, #2a2a2a);
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
.camp-chip.on {
  border-color: var(--accent, #d4a574);
  background: rgba(212, 165, 116, 0.16);
}
.camp-range-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.camp-range-tabs {
  display: flex;
  gap: 6px;
}
.quota-summary {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.quota-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.quota-stat strong {
  font-size: 22px;
}
.quota-sub {
  font-style: normal;
  font-size: 12px;
  color: var(--text-2, #a8a8a8);
}
.records-table td.fail {
  color: #ff6b81;
}
.records-table-wrap {
  overflow-x: auto;
}
.records-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.records-table th,
.records-table td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border, #2a2a2a);
  vertical-align: middle;
}
.camp-total-row td {
  font-weight: 650;
  background: rgba(255, 255, 255, 0.04);
}
.camp-range-row {
  cursor: pointer;
}
.camp-range-row:hover,
.camp-range-row.on {
  background: rgba(212, 165, 116, 0.08);
}
.camp-range-row.future {
  opacity: 0.7;
}
.records-empty {
  margin: 8px 0 0;
}
.course-error {
  color: #ff6b81;
  font-size: 13px;
}
.tag {
  display: inline-flex;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid var(--border, #2a2a2a);
}
.tag-success {
  color: #6fbf8a;
  border-color: rgba(111, 191, 138, 0.4);
}
.mono {
  font-variant-numeric: tabular-nums;
}
</style>
