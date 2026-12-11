<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通道8</h2>
      <p class="settings-desc">橙星梦工厂 Token Session，以及 Seedance 各分辨率积分单价。</p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道8</div>
          <div class="setup-title">橙星梦工厂 Token</div>
          <div class="setup-desc">
            打开
            <a href="https://mgc.funshion.com" target="_blank" rel="noopener">橙星梦工厂</a>
            视频页 → F12 → Network → 任选接口 → Headers → Authorization（或 Application → Local Storage → token）粘贴到下方。
            同时填写地址栏 <code>/ai-app/video/</code> 后面的项目 ID。仅管理员配置。
          </div>
        </div>
        <div class="jimeng-session-status">
          <span class="tag" :class="funshionHasValidSession ? 'tag-accent' : ''">{{ funshionSessionStatusLabel }}</span>
          <span v-if="funshionActiveCoinLabel" class="tag tag-success jimeng-credit-tag">{{ funshionActiveCoinLabel }}</span>
          <span v-if="funshionSessions.length" class="mono dim">{{ funshionSessions.length }} 个 Session</span>
          <button
            v-if="funshionSessions.length"
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="funshionSessionSaving || funshionCreditsLoading"
            @click="loadFunshionSessionStatus"
          >
            {{ funshionCreditsLoading ? '刷新中…' : '刷新积分' }}
          </button>
        </div>
      </div>
      <div v-if="funshionSessions.length" class="jimeng-session-list">
        <div
          v-for="item in funshionSessions"
          :key="item.id"
          class="jimeng-session-row"
          :class="{ active: item.is_active }"
        >
          <div class="jimeng-session-row-main">
            <span class="jimeng-session-row-label">{{ item.label || '未命名' }}</span>
            <span v-if="item.token_masked" class="mono dim">Token {{ item.token_masked }}</span>
            <span v-if="item.project_id" class="mono dim">项目 {{ item.project_id }}</span>
            <span class="tag" :class="item.valid ? 'tag-accent' : ''">{{ item.valid ? '有效' : '无效' }}</span>
            <span
              v-if="item.valid && item.coin_amount != null"
              class="tag tag-success jimeng-credit-tag"
              :title="funshionCoinTitle(item)"
            >
              剩余 {{ item.coin_amount }} 星币
            </span>
            <span v-else-if="item.valid" class="dim mono jimeng-credit-tag">星币 —</span>
            <span v-else-if="item.coin_error" class="dim mono jimeng-credit-tag" :title="item.coin_error">余额查询失败</span>
            <span v-if="item.is_active" class="tag">当前启用</span>
          </div>
          <div class="jimeng-session-row-actions">
            <button
              v-if="!item.is_active"
              type="button"
              class="btn btn-sm"
              :disabled="funshionSessionSaving"
              @click="activateFunshionSession(item.id)"
            >
              设为当前
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :disabled="funshionSessionSaving"
              @click="validateFunshionSessionItem(item.id)"
            >
              验证
            </button>
            <button
              type="button"
              class="btn btn-sm btn-ghost"
              :disabled="funshionSessionSaving"
              @click="removeFunshionSession(item.id)"
            >
              删除
            </button>
          </div>
        </div>
      </div>
      <div v-else class="setup-desc dim" style="margin-top: 12px;">尚未保存任何橙星 Session</div>
      <textarea
        v-model="funshionSessionTokenInput"
        class="jimeng-session-input"
        rows="2"
        placeholder="粘贴 Authorization / localStorage.token…"
      />
      <input
        v-model="funshionSessionProjectIdInput"
        class="jimeng-session-label"
        type="text"
        placeholder="项目 ID（URL /ai-app/video/ 后面那段，必填）"
        style="width: 100%; margin-top: 8px;"
      />
      <input
        v-model="funshionSessionAppIdInput"
        class="jimeng-session-label"
        type="text"
        placeholder="appId（可选，无项目 ID 时用于自动创建）"
        style="width: 100%; margin-top: 8px;"
      />
      <input
        v-model="funshionSessionBaseUrlInput"
        class="jimeng-session-label"
        type="text"
        placeholder="站点 Base（可选，默认 https://mgc.funshion.com）"
        style="width: 100%; margin-top: 8px;"
      />
      <div class="jimeng-session-actions">
        <input v-model="funshionSessionLabel" class="jimeng-session-label" type="text" placeholder="备注（可选）" />
        <button
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="funshionSessionSaving || !funshionSessionTokenInput.trim() || (!funshionSessionProjectIdInput.trim() && !funshionSessionAppIdInput.trim())"
          @click="saveFunshionSession"
        >
          {{ funshionSessionSaving ? '保存中…' : '添加 Session' }}
        </button>
        <button
          v-if="funshionSessions.length"
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="funshionSessionSaving"
          @click="clearFunshionSession"
        >
          清除全部
        </button>
      </div>
    </section>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道8</div>
          <div class="setup-title">模型价格</div>
          <div class="setup-desc">
            按<strong>积分/秒</strong>设置，实际扣费 = 单价 × 时长（2.0 档 4–15 秒，S 2.5 Plus 4–30 秒）。Fast 有 480p、720p；满血 2.0 另支持 1080p；S 2.5 Plus 只开放 480p。
            下表默认值：Fast 60/128，2.0 80/174/349，S 2.5 Plus 72。
          </div>
        </div>
        <div class="jimeng-session-status">
          <button type="button" class="btn btn-sm btn-ghost" :disabled="pricingSaving || pricingLoading" @click="resetFunshionPricing">
            恢复默认
          </button>
          <button type="button" class="btn btn-sm btn-primary" :disabled="pricingSaving || pricingLoading || !pricingModels.length" @click="saveFunshionPricing">
            {{ pricingSaving ? '保存中…' : '保存价格' }}
          </button>
        </div>
      </div>
      <p v-if="pricingError" class="aistarslab-remote-error">{{ pricingError }}</p>
      <p v-else-if="pricingLoading" class="dim setup-desc">正在读取价格…</p>
      <table v-else class="user-table funshion-pricing-table">
        <thead>
          <tr>
            <th>模型</th>
            <th>480p</th>
            <th>720p</th>
            <th>1080p</th>
            <th>5秒一口价</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in pricingModels" :key="item.id">
            <td>
              <div>{{ item.label }}</div>
              <div class="dim mono aistarslab-pricing-action">{{ item.credit_action }}</div>
            </td>
            <td>
              <div class="pricing-input-row">
                <input v-model.number="item.rates['480p']" class="input input-sm pricing-cost-input" type="number" min="1" step="1" />
                <span class="dim pricing-unit">积分/秒</span>
              </div>
            </td>
            <td>
              <div v-if="item.resolutions.includes('720p')" class="pricing-input-row">
                <input v-model.number="item.rates['720p']" class="input input-sm pricing-cost-input" type="number" min="1" step="1" />
                <span class="dim pricing-unit">积分/秒</span>
              </div>
              <span v-else class="dim">—</span>
            </td>
            <td>
              <div v-if="item.resolutions.includes('1080p')" class="pricing-input-row">
                <input v-model.number="item.rates['1080p']" class="input input-sm pricing-cost-input" type="number" min="1" step="1" />
                <span class="dim pricing-unit">积分/秒</span>
              </div>
              <span v-else class="dim">—</span>
            </td>
            <td class="dim mono">{{ sampleLabel(item) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { funshionSessionAPI } from '~/composables/useApi'

const funshionSessions = ref([])
const funshionSessionTokenInput = ref('')
const funshionSessionProjectIdInput = ref('')
const funshionSessionAppIdInput = ref('')
const funshionSessionBaseUrlInput = ref('')
const funshionSessionLabel = ref('')
const funshionSessionSaving = ref(false)
const funshionCreditsLoading = ref(false)

const pricingModels = ref([])
const pricingDefaults = ref({})
const pricingLoading = ref(false)
const pricingSaving = ref(false)
const pricingError = ref('')

const funshionHasValidSession = computed(() => funshionSessions.value.some(item => item.valid))
const funshionSessionConfigured = computed(() => funshionSessions.value.length > 0)
const funshionSessionStatusLabel = computed(() => {
  if (funshionHasValidSession.value) return 'Session 可用'
  if (funshionSessionConfigured.value) return 'Session 均无效'
  return '未配置'
})
const funshionActiveCoinLabel = computed(() => {
  const active = funshionSessions.value.find(item => item.is_active && item.valid && item.coin_amount != null)
    || funshionSessions.value.find(item => item.valid && item.coin_amount != null)
  if (!active || active.coin_amount == null) return ''
  return `上游 ${active.coin_amount} 星币`
})

function funshionCoinTitle(item) {
  if (!item) return ''
  const parts = []
  if (item.coin_vip != null) parts.push(`VIP ${item.coin_vip}`)
  if (item.coin_package != null) parts.push(`套餐 ${item.coin_package}`)
  if (item.coin_give != null) parts.push(`赠送 ${item.coin_give}`)
  if (item.coin_error) parts.push(item.coin_error)
  return parts.length ? parts.join(' · ') : '橙星上游星币余额'
}

function sampleFor(item, res) {
  const unit = Math.max(0, Math.round(Number(item?.rates?.[res]) || 0))
  return unit > 0 ? unit * 5 : null
}

function sampleLabel(item) {
  const parts = []
  for (const res of item.resolutions || []) {
    const total = sampleFor(item, res)
    if (total != null) parts.push(`${res} ${total}`)
  }
  return parts.join(' · ') || '—'
}

async function loadFunshionSessionStatus() {
  funshionCreditsLoading.value = true
  try {
    const res = await funshionSessionAPI.list()
    funshionSessions.value = res?.items || res?.sessions || []
  } catch {
    funshionSessions.value = []
  } finally {
    funshionCreditsLoading.value = false
  }
}

async function saveFunshionSession() {
  if (!funshionSessionTokenInput.value.trim()) return
  if (!funshionSessionProjectIdInput.value.trim() && !funshionSessionAppIdInput.value.trim()) {
    toast.error('请填写项目 ID 或 appId')
    return
  }
  funshionSessionSaving.value = true
  try {
    const res = await funshionSessionAPI.save({
      token: funshionSessionTokenInput.value.trim(),
      project_id: funshionSessionProjectIdInput.value.trim() || undefined,
      app_id: funshionSessionAppIdInput.value.trim() || undefined,
      base_url: funshionSessionBaseUrlInput.value.trim() || undefined,
      label: funshionSessionLabel.value || undefined,
      set_active: true,
    })
    funshionSessionTokenInput.value = ''
    funshionSessionProjectIdInput.value = ''
    funshionSessionAppIdInput.value = ''
    funshionSessionBaseUrlInput.value = ''
    funshionSessionLabel.value = ''
    await loadFunshionSessionStatus()
    toast.success(res?.valid ? '橙星 Session 已添加且有效' : 'Session 已添加，但验证未通过')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    funshionSessionSaving.value = false
  }
}

async function validateFunshionSessionItem(id) {
  funshionSessionSaving.value = true
  try {
    const res = await funshionSessionAPI.validate(id)
    await loadFunshionSessionStatus()
    toast.success(res?.valid ? 'Token 有效' : 'Token 无效，请重新从视频页复制')
  } catch (err) {
    toast.error(err?.message || '验证失败')
  } finally {
    funshionSessionSaving.value = false
  }
}

async function activateFunshionSession(id) {
  funshionSessionSaving.value = true
  try {
    await funshionSessionAPI.setActive(id)
    await loadFunshionSessionStatus()
    toast.success('已设为当前启用 Session')
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    funshionSessionSaving.value = false
  }
}

async function removeFunshionSession(id) {
  funshionSessionSaving.value = true
  try {
    await funshionSessionAPI.remove(id)
    await loadFunshionSessionStatus()
    toast.success('Session 已删除')
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    funshionSessionSaving.value = false
  }
}

async function clearFunshionSession() {
  if (!confirm('确定清除全部橙星 Session？')) return
  funshionSessionSaving.value = true
  try {
    await funshionSessionAPI.clear()
    await loadFunshionSessionStatus()
    toast.success('已清除全部 Session')
  } catch (err) {
    toast.error(err?.message || '清除失败')
  } finally {
    funshionSessionSaving.value = false
  }
}

function applyPricingPayload(res) {
  pricingModels.value = (res?.models || []).map(item => ({
    ...item,
    rates: { ...(item.rates || {}) },
    resolutions: Array.isArray(item.resolutions) ? item.resolutions : [],
  }))
  pricingDefaults.value = res?.defaults || {}
}

async function loadFunshionPricing() {
  pricingLoading.value = true
  pricingError.value = ''
  try {
    const res = await funshionSessionAPI.pricing()
    applyPricingPayload(res)
  } catch (err) {
    pricingError.value = err?.message || '读取价格失败'
    pricingModels.value = []
  } finally {
    pricingLoading.value = false
  }
}

function collectRates() {
  const rates = {}
  for (const item of pricingModels.value) {
    rates[item.id] = { ...(item.rates || {}) }
  }
  return rates
}

async function saveFunshionPricing() {
  pricingSaving.value = true
  try {
    const res = await funshionSessionAPI.savePricing(collectRates())
    applyPricingPayload(res)
    toast.success('通道8 价格已保存')
  } catch (err) {
    toast.error(err?.message || '保存价格失败')
  } finally {
    pricingSaving.value = false
  }
}

async function resetFunshionPricing() {
  if (!confirm('恢复通道8 默认定价？当前未保存的修改也会被覆盖。')) return
  const defaults = pricingDefaults.value || {}
  for (const item of pricingModels.value) {
    item.rates = { ...(defaults[item.id] || item.rates || {}) }
  }
  await saveFunshionPricing()
}

onMounted(() => {
  void loadFunshionSessionStatus()
  void loadFunshionPricing()
})
</script>

<style src="~/assets/admin-channel-panel.css"></style>
<style scoped>
.funshion-pricing-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-top: 12px;
}
.funshion-pricing-table th,
.funshion-pricing-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}
.funshion-pricing-table th {
  color: var(--text-3);
  font-size: 12px;
  font-weight: 500;
}
.funshion-pricing-table .pricing-input-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.funshion-pricing-table .pricing-cost-input {
  width: 88px;
  padding: 6px 8px;
  font-size: 13px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-input, var(--bg-1));
  color: var(--text-1);
}
.funshion-pricing-table .pricing-unit {
  font-size: 12px;
  white-space: nowrap;
}
.aistarslab-pricing-action {
  margin-top: 4px;
  font-size: 11px;
}
.jimeng-session-input {
  width: 100%;
  margin-top: 12px;
}
</style>
