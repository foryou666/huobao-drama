<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">失败提示对应表</h2>
      <p class="settings-desc">
        把上游返回的原文映射成用户可见文案。按列表从上到下第一条命中生效；未命中仍显示「视频生成失败，请稍后重试」。
        原文只在各通道设置明细里可见。可先空着，后面陆续补。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">Preview</div>
          <div class="setup-title">试匹配</div>
          <div class="setup-desc">粘贴一条上游失败原文，看当前规则会给用户看什么。</div>
        </div>
        <button type="button" class="btn btn-sm" :disabled="previewing || !previewSample.trim()" @click="runPreview">
          {{ previewing ? '匹配中…' : '试匹配' }}
        </button>
      </div>
      <textarea
        v-model="previewSample"
        class="input map-preview-input"
        rows="3"
        placeholder="例如：系统异常，请重新提交"
      />
      <p v-if="previewResult" class="setup-desc map-preview-result">
        <span v-if="previewResult.matched" class="tag tag-success">命中 #{{ previewResult.rule_id }}</span>
        <span v-else class="tag">未命中</span>
        <span>{{ previewResult.matched ? previewResult.user_message : '视频生成失败，请稍后重试' }}</span>
      </p>
    </section>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">Rules</div>
          <div class="setup-title">{{ editingId ? `编辑规则 #${editingId}` : '新增规则' }}</div>
          <div class="setup-desc">匹配方式默认「包含」。错误码选填，填写后原文里也要包含该码才命中。</div>
        </div>
        <button v-if="editingId" type="button" class="btn btn-sm btn-ghost" @click="resetForm">取消编辑</button>
      </div>
      <form class="map-form" @submit.prevent="saveRow">
        <label class="field">
          <span class="field-label">匹配方式</span>
          <select v-model="form.match_mode" class="input">
            <option value="contains">包含</option>
            <option value="exact">完全一致</option>
            <option value="regex">正则</option>
          </select>
        </label>
        <label class="field map-form-wide">
          <span class="field-label">匹配内容</span>
          <input v-model="form.match_text" class="input" type="text" placeholder="上游原文中的关键词或整句" required />
        </label>
        <label class="field">
          <span class="field-label">错误码（可选）</span>
          <input v-model="form.error_code" class="input" type="text" placeholder="如 400 / insufficient_quota" />
        </label>
        <label class="field map-form-wide">
          <span class="field-label">用户可见文案</span>
          <input v-model="form.user_message" class="input" type="text" placeholder="给用户看的提示" required />
        </label>
        <label class="field map-form-wide">
          <span class="field-label">备注（仅后台）</span>
          <input v-model="form.note" class="input" type="text" placeholder="来源通道、收集日期等" />
        </label>
        <label class="field map-enabled">
          <span class="field-label">启用</span>
          <label class="map-check">
            <input v-model="form.enabled" type="checkbox" />
            <span>{{ form.enabled ? '已启用' : '已停用' }}</span>
          </label>
        </label>
        <div class="map-form-actions">
          <button type="submit" class="btn btn-primary" :disabled="saving">
            {{ saving ? '保存中…' : (editingId ? '保存修改' : '添加规则') }}
          </button>
        </div>
      </form>
    </section>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-title">已有规则</div>
          <div class="setup-desc">{{ rows.length ? `共 ${rows.length} 条，上移/下移改变命中优先级。` : '还没有规则，未匹配的上游失败统一走通用提示。' }}</div>
        </div>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
      <p v-if="loadError" class="aistarslab-remote-error">{{ loadError }}</p>
      <table v-if="rows.length" class="map-table">
        <thead>
          <tr>
            <th>顺序</th>
            <th>匹配</th>
            <th>用户可见</th>
            <th>状态</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="row.id" :class="{ 'is-disabled': !row.enabled }">
            <td class="mono">{{ index + 1 }}</td>
            <td>
              <div class="map-match">
                <span class="tag">{{ modeLabel(row.match_mode) }}</span>
                <code>{{ row.match_text }}</code>
              </div>
              <div v-if="row.error_code" class="dim mono map-code">code {{ row.error_code }}</div>
              <div v-if="row.note" class="dim map-note">{{ row.note }}</div>
            </td>
            <td>{{ row.user_message }}</td>
            <td>
              <span v-if="row.enabled" class="tag tag-success">启用</span>
              <span v-else class="tag">停用</span>
            </td>
            <td class="map-actions">
              <button type="button" class="btn btn-sm btn-ghost" :disabled="index === 0 || saving" @click="moveRow(index, -1)">上移</button>
              <button type="button" class="btn btn-sm btn-ghost" :disabled="index === rows.length - 1 || saving" @click="moveRow(index, 1)">下移</button>
              <button type="button" class="btn btn-sm" @click="startEdit(row)">编辑</button>
              <button type="button" class="btn btn-sm" @click="toggleEnabled(row)">
                {{ row.enabled ? '停用' : '启用' }}
              </button>
              <button type="button" class="btn btn-sm btn-ghost" @click="removeRow(row)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { upstreamErrorMapAPI } from '~/composables/useApi'
import { refreshActiveUpstreamErrorMaps } from '~/utils/upstream-error-map'

const rows = ref([])
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const editingId = ref(null)
const previewSample = ref('')
const previewing = ref(false)
const previewResult = ref(null)

const form = reactive({
  match_mode: 'contains',
  match_text: '',
  error_code: '',
  user_message: '',
  note: '',
  enabled: true,
})

function modeLabel(mode) {
  if (mode === 'exact') return '完全一致'
  if (mode === 'regex') return '正则'
  return '包含'
}

function resetForm() {
  editingId.value = null
  form.match_mode = 'contains'
  form.match_text = ''
  form.error_code = ''
  form.user_message = ''
  form.note = ''
  form.enabled = true
}

function startEdit(row) {
  editingId.value = row.id
  form.match_mode = row.match_mode || 'contains'
  form.match_text = row.match_text || ''
  form.error_code = row.error_code || ''
  form.user_message = row.user_message || ''
  form.note = row.note || ''
  form.enabled = row.enabled !== false
}

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await upstreamErrorMapAPI.list()
    rows.value = data?.items || []
  } catch (err) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function afterWrite() {
  await refreshActiveUpstreamErrorMaps()
  await reload()
}

async function saveRow() {
  if (saving.value) return
  saving.value = true
  try {
    const payload = {
      match_mode: form.match_mode,
      match_text: form.match_text,
      error_code: form.error_code,
      user_message: form.user_message,
      note: form.note,
      enabled: form.enabled,
    }
    if (editingId.value) {
      await upstreamErrorMapAPI.update(editingId.value, payload)
      toast.success('规则已更新')
    } else {
      await upstreamErrorMapAPI.create(payload)
      toast.success('规则已添加')
    }
    resetForm()
    await afterWrite()
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function toggleEnabled(row) {
  if (saving.value) return
  saving.value = true
  try {
    await upstreamErrorMapAPI.update(row.id, { enabled: !row.enabled })
    await afterWrite()
  } catch (err) {
    toast.error(err?.message || '更新失败')
  } finally {
    saving.value = false
  }
}

async function removeRow(row) {
  if (!confirm(`确定删除「${row.match_text}」？`)) return
  if (saving.value) return
  saving.value = true
  try {
    await upstreamErrorMapAPI.del(row.id)
    if (editingId.value === row.id) resetForm()
    toast.success('已删除')
    await afterWrite()
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    saving.value = false
  }
}

async function moveRow(index, delta) {
  const next = index + delta
  if (next < 0 || next >= rows.value.length) return
  const ids = rows.value.map(row => row.id)
  const [moved] = ids.splice(index, 1)
  ids.splice(next, 0, moved)
  saving.value = true
  try {
    const data = await upstreamErrorMapAPI.reorder(ids)
    rows.value = data?.items || []
    await refreshActiveUpstreamErrorMaps()
  } catch (err) {
    toast.error(err?.message || '排序失败')
  } finally {
    saving.value = false
  }
}

async function runPreview() {
  previewing.value = true
  try {
    previewResult.value = await upstreamErrorMapAPI.preview(previewSample.value)
  } catch (err) {
    toast.error(err?.message || '试匹配失败')
  } finally {
    previewing.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<style src="~/assets/admin-channel-panel.css"></style>
<style scoped>
.map-preview-input {
  width: 100%;
  min-height: 72px;
  resize: vertical;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 13px;
  line-height: 1.45;
}
.map-preview-result {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}
.map-form {
  display: grid;
  grid-template-columns: 160px 1fr 220px;
  gap: 12px 14px;
  align-items: end;
}
.map-form-wide { grid-column: 1 / -1; }
.map-form-actions { grid-column: 1 / -1; }
.map-enabled { align-self: end; }
.map-check {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  font-size: 13px;
  color: var(--text-1);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field-label {
  font-size: 12px;
  color: var(--text-3);
}
.map-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-top: 8px;
}
.map-table th,
.map-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.map-table th {
  color: var(--text-3);
  font-size: 12px;
  font-weight: 500;
}
.map-table tr.is-disabled td { opacity: 0.55; }
.map-match {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.map-match code {
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px;
  word-break: break-all;
}
.map-code,
.map-note { margin-top: 4px; font-size: 12px; }
.map-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
@media (max-width: 900px) {
  .map-form { grid-template-columns: 1fr; }
}
</style>
