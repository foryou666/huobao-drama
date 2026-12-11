<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <div class="settings-copy">
        <h2 class="settings-title">首页活动</h2>
        <p class="settings-desc">发布后出现在首页输入框和创作工具之间。可以同时上多条，未发布的只在这里看得到。</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" @click="startCreate">新建活动</button>
    </div>

    <p v-if="error" class="form-error">{{ error }}</p>
    <p v-else-if="loading" class="dim">加载中…</p>
    <p v-else-if="!items.length" class="dim">还没有活动。</p>

    <div v-else class="campaign-list">
      <article v-for="item in items" :key="item.id" class="campaign-row card">
        <div>
          <div class="campaign-title">{{ item.title }}</div>
          <div class="dim campaign-meta">
            {{ item.published ? '已发布' : '未发布' }}
            · {{ item.status || '进行中' }}
            · 排序 {{ item.sortOrder }}
            <template v-if="item.posterAmount"> · {{ item.posterKicker }} {{ item.posterAmount }}{{ item.posterUnit }}</template>
          </div>
        </div>
        <div class="campaign-actions">
          <NuxtLink v-if="item.published" class="btn btn-sm" :to="`/campaigns/${item.id}`">查看</NuxtLink>
          <button type="button" class="btn btn-sm" @click="startEdit(item)">修改</button>
          <button type="button" class="btn btn-sm" :disabled="saving" @click="remove(item)">删除</button>
        </div>
      </article>
    </div>

    <form v-if="editing" class="card campaign-form" @submit.prevent="save">
      <h3>{{ form.id ? '修改活动' : '新建活动' }}</h3>
      <label class="field">
        <span>标题</span>
        <input v-model="form.title" class="input" maxlength="40" required placeholder="12月导演席" />
      </label>
      <div class="field-grid">
        <label class="field">
          <span>状态</span>
          <input v-model="form.status" class="input" maxlength="12" placeholder="进行中" />
        </label>
        <label class="field">
          <span>时间说明</span>
          <input v-model="form.periodLabel" class="input" maxlength="40" placeholder="2026年12月1日—12月29日" />
        </label>
        <label class="field">
          <span>排序</span>
          <input v-model.number="form.sortOrder" class="input" type="number" />
        </label>
      </div>
      <div class="field-grid">
        <label class="field">
          <span>海报小字</span>
          <input v-model="form.posterKicker" class="input" maxlength="24" placeholder="超创导演席" />
        </label>
        <label class="field">
          <span>海报金额</span>
          <input v-model="form.posterAmount" class="input" maxlength="16" placeholder="20,000" />
        </label>
        <label class="field">
          <span>单位</span>
          <input v-model="form.posterUnit" class="input" maxlength="8" placeholder="元" />
        </label>
      </div>
      <label class="field">
        <span>摘要</span>
        <textarea v-model="form.summary" class="input" rows="3" maxlength="200" placeholder="首页点进去后，标题下面的第一段说明" />
      </label>

      <div class="field">
        <span>席位</span>
        <div v-for="(seat, index) in form.seats" :key="index" class="seat-line">
          <input v-model="seat.name" class="input" maxlength="24" placeholder="席位" />
          <input v-model="seat.quota" class="input" maxlength="24" placeholder="名额" />
          <input v-model="seat.amount" class="input" maxlength="24" placeholder="金额" />
          <input v-model="seat.when" class="input" maxlength="80" placeholder="何时结算" />
          <button type="button" class="btn btn-sm" @click="form.seats.splice(index, 1)">去掉</button>
        </div>
        <button type="button" class="btn btn-sm" @click="form.seats.push(emptySeat())">加一档</button>
      </div>

      <label class="field">
        <span>规则，一行一条</span>
        <textarea v-model="form.rulesText" class="input" rows="8" placeholder="12月29日截止" />
      </label>

      <label class="publish-line">
        <input v-model="form.published" type="checkbox" />
        <span>发布到首页</span>
      </label>

      <div class="form-actions">
        <button type="submit" class="btn btn-primary btn-sm" :disabled="saving">{{ saving ? '保存中…' : '保存' }}</button>
        <button type="button" class="btn btn-sm" @click="editing = false">取消</button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { homeCampaignAPI } from '~/composables/useApi'

const items = ref([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const editing = ref(false)
const form = reactive(blankForm())

function emptySeat() {
  return { name: '', quota: '', amount: '', when: '' }
}

function blankForm() {
  return {
    id: null,
    title: '',
    status: '进行中',
    periodLabel: '',
    posterKicker: '',
    posterAmount: '',
    posterUnit: '元',
    summary: '',
    seats: [emptySeat()],
    rulesText: '',
    published: true,
    sortOrder: 0,
  }
}

function startCreate() {
  Object.assign(form, blankForm())
  form.seats = [emptySeat()]
  editing.value = true
}

function startEdit(item) {
  Object.assign(form, {
    id: item.id,
    title: item.title || '',
    status: item.status || '进行中',
    periodLabel: item.periodLabel || '',
    posterKicker: item.posterKicker || '',
    posterAmount: item.posterAmount || '',
    posterUnit: item.posterUnit || '元',
    summary: item.summary || '',
    seats: item.seats?.length ? item.seats.map((seat) => ({ ...seat })) : [emptySeat()],
    rulesText: Array.isArray(item.rules) ? item.rules.join('\n') : '',
    published: !!item.published,
    sortOrder: Number(item.sortOrder) || 0,
  })
  editing.value = true
}

function payload() {
  return {
    title: form.title,
    status: form.status,
    periodLabel: form.periodLabel,
    posterKicker: form.posterKicker,
    posterAmount: form.posterAmount,
    posterUnit: form.posterUnit,
    summary: form.summary,
    seats: form.seats,
    rules: String(form.rulesText || '').split('\n'),
    published: form.published,
    sortOrder: form.sortOrder,
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await homeCampaignAPI.adminList()
    items.value = Array.isArray(data?.items) ? data.items : []
  } catch (err) {
    error.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  error.value = ''
  try {
    if (form.id) await homeCampaignAPI.update(form.id, payload())
    else await homeCampaignAPI.create(payload())
    toast.success('已保存')
    editing.value = false
    await load()
  } catch (err) {
    error.value = err?.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function remove(item) {
  if (!window.confirm(`删除「${item.title}」？`)) return
  saving.value = true
  error.value = ''
  try {
    await homeCampaignAPI.remove(item.id)
    if (form.id === item.id) editing.value = false
    toast.success('已删除')
    await load()
  } catch (err) {
    error.value = err?.message || '删除失败'
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.settings-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.settings-copy { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.settings-title { margin: 0; }
.settings-desc { margin: 0; max-width: 42em; }
.dim { color: var(--text-2); }
.form-error { color: #e25b2a; }
.campaign-list, .campaign-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 16px;
}
.campaign-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
}
.campaign-title { font-weight: 680; }
.campaign-meta { margin-top: 4px; font-size: 13px; }
.campaign-actions { display: flex; gap: 8px; flex: 0 0 auto; }
.campaign-form { padding: 16px; }
.campaign-form h3 { margin: 0 0 8px; }
.field, .field-grid { display: flex; flex-direction: column; gap: 6px; }
.field > span { font-size: 13px; color: var(--text-2); }
.field-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.seat-line {
  display: grid;
  grid-template-columns: 1fr 0.8fr 0.9fr 1.4fr auto;
  gap: 8px;
  align-items: center;
}
.publish-line, .form-actions { display: flex; align-items: center; gap: 8px; }
textarea.input { resize: vertical; width: 100%; box-sizing: border-box; }
@media (max-width: 860px) {
  .field-grid, .seat-line { grid-template-columns: 1fr; }
  .campaign-row { flex-direction: column; align-items: flex-start; }
}
</style>
