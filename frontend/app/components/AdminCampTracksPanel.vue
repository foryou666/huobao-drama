<template>
  <div class="settings-scroll admin-camp-tracks">
    <div class="settings-head">
      <h2 class="settings-title">训练营班次</h2>
      <p class="settings-desc">
        三档班次共用同一套课表：1个月学到第30天，2个月到第60天，3个月到第90天。
        现有学员默认归入「1个月班」；可在此逐人调整或一键全部设为1个月班。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="section-head">
        <h3>开课日历暂停</h3>
        <p class="dim">
          周末休息等场景：选暂停天数后，这些天不 unlock 新课；已开放日仍可学可交。
          例如今天周五选 2 天 → 休周六日，周一继续开下一课。
        </p>
      </div>
      <div class="duration-form">
        <label class="duration-field">
          <span>暂停天数</span>
          <input v-model.number="pauseForm.days" class="input" type="number" min="1" max="30" />
        </label>
        <label class="duration-field">
          <span>起始日（可选）</span>
          <input v-model="pauseForm.from" class="input pause-date" type="date" />
        </label>
        <label class="duration-field pause-note-field">
          <span>备注</span>
          <input v-model="pauseForm.note" class="input" type="text" maxlength="80" placeholder="如：周末休息" />
        </label>
        <button type="button" class="btn btn-sm btn-primary" :disabled="pauseSaving" @click="savePause">
          {{ pauseSaving ? '设置中…' : '设置暂停' }}
        </button>
      </div>
      <p class="dim duration-preview">
        <template v-if="pauseStatus?.today_paused">
          当前暂停中：{{ pauseStatus.from }} → {{ pauseStatus.to }}，
          {{ pauseStatus.resume_date }} 恢复开课
          <span v-if="pauseStatus.days_remaining">（剩 {{ pauseStatus.days_remaining }} 天）</span>
        </template>
        <template v-else-if="pauseStatus?.from && pauseStatus.from > todayYmd">
          已安排：{{ pauseStatus.from }} → {{ pauseStatus.to }}，
          {{ pauseStatus.resume_date }} 恢复开课
        </template>
        <template v-else>当前无进行中/待开始的暂停</template>
        <template v-if="!pauseForm.from"> · 不填起始日则默认从明天起算</template>
      </p>
      <div v-if="pauseRanges.length" class="pause-list">
        <div v-for="r in pauseRanges" :key="r.id" class="pause-row">
          <div class="pause-row-main">
            <strong>{{ r.from }} → {{ r.to }}</strong>
            <span class="dim">共 {{ r.days }} 天</span>
            <span v-if="r.note" class="dim">· {{ r.note }}</span>
            <em class="pause-badge" :data-state="pauseState(r)">{{ pauseStateLabel(r) }}</em>
          </div>
          <div class="pause-row-actions">
            <button
              v-if="r.from > todayYmd"
              type="button"
              class="btn btn-sm"
              :disabled="pauseSaving"
              @click="cancelPause(r.id, 'cancel')"
            >
              取消
            </button>
            <button
              v-else-if="r.from <= todayYmd && r.to >= todayYmd"
              type="button"
              class="btn btn-sm"
              :disabled="pauseSaving"
              @click="cancelPause(r.id, 'end_now')"
            >
              提前恢复开课
            </button>
            <span v-else class="dim mono">历史保留</span>
          </div>
        </div>
      </div>
    </section>

    <section class="setup-panel card">
      <div class="section-head">
        <h3>交作业最短时长</h3>
        <p class="dim">低于此时长的视频不能勾选交作业。任务本身更短时（如复刻短包）仍跟任务时长。</p>
      </div>
      <div class="duration-form">
        <label class="duration-field">
          <span>前期截止到第几天（含）</span>
          <input v-model.number="durationForm.early_through_day" class="input" type="number" min="1" max="90" />
        </label>
        <label class="duration-field">
          <span>前期最短秒数</span>
          <input v-model.number="durationForm.early_min_sec" class="input" type="number" min="1" max="120" />
        </label>
        <label class="duration-field">
          <span>后期最短秒数</span>
          <input v-model.number="durationForm.later_min_sec" class="input" type="number" min="1" max="120" />
        </label>
        <button type="button" class="btn btn-sm btn-primary" :disabled="durationSaving" @click="saveDuration">
          {{ durationSaving ? '保存中…' : '保存时长规则' }}
        </button>
      </div>
      <p class="dim duration-preview">
        当前生效：第1–{{ durationForm.early_through_day }}天 ≥{{ durationForm.early_min_sec }}秒；
        第{{ Number(durationForm.early_through_day) + 1 }}天起 ≥{{ durationForm.later_min_sec }}秒
        <template v-if="durationUpdatedAt"> · 上次保存 {{ durationUpdatedAt }}</template>
      </p>
    </section>

    <section class="setup-panel card">
      <div class="track-summary">
        <div v-for="t in tracks" :key="t.id" class="track-stat">
          <span class="dim">{{ t.short_label || t.label }}</span>
          <strong>{{ t.count || 0 }}</strong>
          <em class="quota-sub">至第{{ t.max_day }}天</em>
        </div>
        <div class="track-stat">
          <span class="dim">学员合计</span>
          <strong>{{ total }}</strong>
        </div>
      </div>
      <div class="camp-toolbar">
        <input
          v-model="keyword"
          class="input track-search"
          type="search"
          placeholder="搜索姓名 / 用户名"
        />
        <button type="button" class="btn btn-sm btn-primary" :disabled="loading" @click="reload">
          {{ loading ? '加载中…' : '刷新' }}
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="loading || assigning"
          @click="assignAllMonth1"
        >
          {{ assigning ? '处理中…' : '全部设为1个月班' }}
        </button>
      </div>
      <p v-if="loadError" class="course-error">{{ loadError }}</p>
      <p v-else-if="!filteredItems.length" class="dim records-empty">暂无学员</p>
      <div v-else class="records-table-wrap">
        <table class="records-table">
          <thead>
            <tr>
              <th>学员</th>
              <th>用户名</th>
              <th>进度</th>
              <th>已交</th>
              <th>班次</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredItems" :key="row.user_id">
              <td>{{ row.display_name }}</td>
              <td class="dim mono">{{ row.username }}</td>
              <td class="mono">D{{ row.current_day }} / {{ row.total_days }}</td>
              <td class="mono">{{ row.submitted_tasks || 0 }}</td>
              <td>
                <select
                  class="input track-select"
                  :value="row.track || 'month1'"
                  :disabled="savingId === row.user_id"
                  @change="onTrackChange(row, ($event.target as HTMLSelectElement).value)"
                >
                  <option v-for="t in tracks" :key="t.id" :value="t.id">{{ t.short_label || t.label }}</option>
                </select>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="toast" class="track-toast">{{ toast }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { courseAPI } from '~/composables/useApi'

const loading = ref(false)
const assigning = ref(false)
const savingId = ref<number | null>(null)
const durationSaving = ref(false)
const pauseSaving = ref(false)
const loadError = ref('')
const toast = ref('')
const keyword = ref('')
const tracks = ref<any[]>([])
const items = ref<any[]>([])
const total = ref(0)
const durationForm = ref({
  early_through_day: 9,
  early_min_sec: 10,
  later_min_sec: 15,
})
const durationUpdatedAt = ref('')
const pauseForm = ref({
  days: 2,
  from: '',
  note: '周末休息',
})
const pauseStatus = ref<any>(null)
const pauseRanges = ref<any[]>([])

const todayYmd = computed(() => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
})

const filteredItems = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  if (!q) return items.value
  return items.value.filter((row) => {
    const name = String(row.display_name || '').toLowerCase()
    const user = String(row.username || '').toLowerCase()
    return name.includes(q) || user.includes(q)
  })
})

function showToast(msg: string) {
  toast.value = msg
  window.setTimeout(() => {
    if (toast.value === msg) toast.value = ''
  }, 2400)
}

function pauseState(r: any): 'upcoming' | 'active' | 'past' {
  const t = todayYmd.value
  if (r.to < t) return 'past'
  if (r.from > t) return 'upcoming'
  return 'active'
}

function pauseStateLabel(r: any) {
  const s = pauseState(r)
  if (s === 'past') return '已结束'
  if (s === 'upcoming') return '待开始'
  return '进行中'
}

async function reloadDuration() {
  try {
    const res: any = await courseAPI.adminHomeworkDuration()
    const s = res.settings || {}
    durationForm.value = {
      early_through_day: Number(s.early_through_day) || 9,
      early_min_sec: Number(s.early_min_sec) || 10,
      later_min_sec: Number(s.later_min_sec) || 15,
    }
    durationUpdatedAt.value = s.updated_at ? String(s.updated_at).replace('T', ' ').slice(0, 19) : ''
  } catch {
    /* 列表仍可加载 */
  }
}

async function reloadPause() {
  try {
    const res: any = await courseAPI.adminSchedulePause()
    pauseStatus.value = res.status || null
    pauseRanges.value = res.settings?.ranges || res.status?.ranges || []
  } catch {
    pauseStatus.value = null
    pauseRanges.value = []
  }
}

async function savePause() {
  const days = Math.floor(Number(pauseForm.value.days))
  if (!Number.isFinite(days) || days < 1) {
    showToast('请填写暂停天数')
    return
  }
  pauseSaving.value = true
  try {
    const payload: { days: number; from?: string; note?: string } = { days }
    if (pauseForm.value.from) payload.from = pauseForm.value.from
    if (pauseForm.value.note?.trim()) payload.note = pauseForm.value.note.trim()
    const res: any = await courseAPI.adminAddSchedulePause(payload)
    pauseStatus.value = res.status || null
    pauseRanges.value = res.settings?.ranges || []
    const r = res.range
    showToast(r ? `已暂停 ${r.from} → ${r.to}` : '暂停已设置')
  } catch (err: any) {
    showToast(err?.message || '设置暂停失败')
  } finally {
    pauseSaving.value = false
  }
}

async function cancelPause(id: string, mode: 'cancel' | 'end_now') {
  const tip = mode === 'end_now'
    ? '确认提前恢复开课？今天起将继续 unlock 新课。'
    : '确认取消这段尚未开始的暂停？'
  if (!window.confirm(tip)) return
  pauseSaving.value = true
  try {
    const res: any = await courseAPI.adminCancelSchedulePause(id, mode)
    pauseStatus.value = res.status || null
    pauseRanges.value = res.settings?.ranges || []
    showToast(mode === 'end_now' ? '已提前恢复开课' : '已取消暂停')
  } catch (err: any) {
    showToast(err?.message || '操作失败')
  } finally {
    pauseSaving.value = false
  }
}

async function saveDuration() {
  durationSaving.value = true
  try {
    const res: any = await courseAPI.adminSaveHomeworkDuration({
      early_through_day: Number(durationForm.value.early_through_day),
      early_min_sec: Number(durationForm.value.early_min_sec),
      later_min_sec: Number(durationForm.value.later_min_sec),
    })
    const s = res.settings || durationForm.value
    durationForm.value = {
      early_through_day: Number(s.early_through_day),
      early_min_sec: Number(s.early_min_sec),
      later_min_sec: Number(s.later_min_sec),
    }
    durationUpdatedAt.value = s.updated_at ? String(s.updated_at).replace('T', ' ').slice(0, 19) : ''
    showToast('时长规则已保存')
  } catch (err: any) {
    showToast(err?.message || '保存失败')
  } finally {
    durationSaving.value = false
  }
}

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    const [res] = await Promise.all([
      courseAPI.adminTracks(),
      reloadDuration(),
      reloadPause(),
    ])
    tracks.value = (res as any).tracks || []
    items.value = (res as any).items || []
    total.value = Number((res as any).total) || items.value.length
  } catch (err: any) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function onTrackChange(row: any, track: string) {
  if (!row?.user_id || !track || track === row.track) return
  savingId.value = row.user_id
  try {
    await courseAPI.adminSetTrack(row.user_id, track)
    row.track = track
    const t = tracks.value.find((x) => x.id === track)
    row.track_label = t?.label
    row.track_short_label = t?.short_label
    row.total_days = t?.max_day || row.total_days
    showToast(`已将 ${row.display_name} 设为 ${t?.short_label || track}`)
    await reload()
  } catch (err: any) {
    showToast(err?.message || '设置失败')
    await reload()
  } finally {
    savingId.value = null
  }
}

async function assignAllMonth1() {
  if (!window.confirm('确认把全部训练营学员设为「1个月班」？')) return
  assigning.value = true
  try {
    const res: any = await courseAPI.adminAssignAllMonth1()
    tracks.value = res.tracks || tracks.value
    items.value = res.items || items.value
    total.value = Number(res.total) || items.value.length
    showToast(`已处理：${res.changed || 0} 人改为1个月班`)
  } catch (err: any) {
    showToast(err?.message || '批量设置失败')
  } finally {
    assigning.value = false
  }
}

onMounted(reload)
</script>

<style scoped>
.admin-camp-tracks {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.track-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 14px;
}
.track-stat {
  min-width: 110px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--bg-2) 80%, transparent);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.track-stat strong {
  font-size: 20px;
}
.quota-sub {
  font-size: 12px;
  color: var(--text-2);
  font-style: normal;
}
.section-head {
  margin-bottom: 12px;
}
.section-head h3 {
  margin: 0 0 4px;
  font-size: 16px;
}
.duration-form {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
  margin-bottom: 8px;
}
.duration-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 140px;
  font-size: 13px;
  color: var(--text-2);
}
.duration-field .input {
  width: 120px;
}
.duration-preview {
  margin: 0;
  font-size: 13px;
}
.pause-date {
  width: 160px;
}
.pause-note-field {
  min-width: 180px;
  flex: 1;
}
.pause-note-field .input {
  width: 100%;
  min-width: 160px;
}
.pause-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pause-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: color-mix(in srgb, var(--bg-2) 80%, transparent);
}
.pause-row-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.pause-row-actions {
  display: flex;
  gap: 6px;
}
.pause-badge {
  font-style: normal;
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  color: var(--text-2);
}
.pause-badge[data-state='active'] {
  color: #fbbf24;
  border-color: color-mix(in srgb, #fbbf24 45%, transparent);
}
.pause-badge[data-state='upcoming'] {
  color: #93c5fd;
  border-color: color-mix(in srgb, #93c5fd 45%, transparent);
}
.camp-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}
.track-search {
  min-width: 200px;
  flex: 1;
  max-width: 280px;
}
.track-select {
  min-width: 140px;
  padding: 6px 8px;
}
.course-error {
  color: #f87171;
}
.records-empty {
  padding: 12px 0;
}
.track-toast {
  margin: 10px 0 0;
  color: var(--text-2);
  font-size: 13px;
}
.mono {
  font-variant-numeric: tabular-nums;
}
</style>
