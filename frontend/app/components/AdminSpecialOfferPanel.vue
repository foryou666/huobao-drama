<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">活动通道</h2>
      <p class="settings-desc">
        只在这里改。用户端不展示每日条数或排队分钟。用满次数时才看到下面这句话。
        活动通道默认只有管理员能看。其他人要在用户管理里单独勾选「活动通道」，「仅生成视频(新)」不会带上这个通道。
      </p>
    </div>

    <p v-if="inviteUrl" class="settings-desc">
      活动注册链接
      <code>{{ inviteUrl }}</code>
      <button type="button" class="btn btn-sm" @click="copyInvite">复制</button>
    </p>
    <p v-if="apiInviteUrl" class="settings-desc">
      API 用户邀请链接（活动+HappyWan · 上游+10% · 送 1000 积分）
      <code>{{ apiInviteUrl }}</code>
      <button type="button" class="btn btn-sm" @click="copyApiInvite">复制</button>
    </p>

    <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
    <p v-else-if="loading" class="dim setup-desc">加载中…</p>

    <form v-else class="setup-panel card" @submit.prevent="save">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">活动通道</div>
          <div class="setup-title">灵鹿 · 四个按条模型</div>
          <div class="setup-desc">
            上游是灵鹿。只卖按条的 4 个视频模型，用户价是上游单价的 2 倍，时长不加价。
            等待分钟是提交上游之前的额外排队。取消或失败并退款的不占当日次数。管理员不占次数，也不排队。
          </div>
        </div>
      </div>

      <label class="studio-upstream-row">
        <input v-model="form.enabled" type="checkbox" :disabled="saving">
        <span>开放活动通道</span>
      </label>

      <label class="setup-desc">
        灵鹿 API Key
        <span v-if="keyMasked" class="dim">当前 {{ keyMasked }}</span>
        <input v-model="apiKey" class="input" type="password" autocomplete="off" placeholder="留空则不修改" :disabled="saving" style="min-width: 18rem">
      </label>

      <label class="setup-desc">
        每人每天最多
        <input v-model.number="form.daily_limit" class="input" type="number" min="1" max="100" :disabled="saving" style="width: 5rem">
        条
      </label>

      <label class="setup-desc">
        用满后提示
        <input v-model="form.exhausted_message" class="input" type="text" maxlength="40" :disabled="saving" style="min-width: 16rem">
      </label>

      <div class="setup-desc">
        提交上游前额外等待（分钟）：
        第 1 条
        <input v-model.number="form.hold_minutes[0]" class="input" type="number" min="0" max="180" :disabled="saving" style="width: 4.5rem">
        第 2 条
        <input v-model.number="form.hold_minutes[1]" class="input" type="number" min="0" max="180" :disabled="saving" style="width: 4.5rem">
        第 3 条及以后
        <input v-model.number="form.hold_minutes[2]" class="input" type="number" min="0" max="180" :disabled="saving" style="width: 4.5rem">
      </div>

      <div class="setup-desc">
        可售型号
        <label v-for="item in modelChoices" :key="item.id" style="margin-right: 1rem">
          <input v-model="form.models" type="checkbox" :value="item.id" :disabled="saving">
          {{ item.label }}
        </label>
      </div>

      <div class="studio-upstream-actions">
        <button type="submit" class="btn btn-sm btn-primary" :disabled="saving">
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { videoAPI } from '~/composables/useApi'

const invitePath = ref('')
const apiInvitePath = ref('')
const loading = ref(true)
const inviteUrl = computed(() => {
  if (!invitePath.value) return ''
  if (typeof window === 'undefined') return invitePath.value
  return `${window.location.origin}${invitePath.value}`
})
const apiInviteUrl = computed(() => {
  if (!apiInvitePath.value) return ''
  if (typeof window === 'undefined') return apiInvitePath.value
  return `${window.location.origin}${apiInvitePath.value}`
})
const saving = ref(false)
const error = ref('')
const modelChoices = ref([])
const resolutionChoices = ref(['480p', '720p', '1080p'])
const apiKey = ref('')
const keyMasked = ref('')
const form = reactive({
  enabled: true,
  daily_limit: 8,
  exhausted_message: '通道资源紧张，明天再试',
  hold_minutes: [0, 10, 20],
  models: [],
  resolutions: ['480p', '720p'],
  special2_enabled: true,
  special2_markup_percent: 10,
  special2_models: [],
})

function applyPolicy(policy) {
  if (!policy) return
  form.enabled = policy.enabled !== false
  form.daily_limit = Number(policy.daily_limit) || 8
  form.exhausted_message = policy.exhausted_message || '通道资源紧张，明天再试'
  const hold = Array.isArray(policy.hold_minutes) ? policy.hold_minutes : [0, 10, 20]
  form.hold_minutes = [0, 1, 2].map(i => Number(hold[i] ?? hold[hold.length - 1] ?? 0))
  form.models = Array.isArray(policy.models) ? [...policy.models] : []
  form.resolutions = Array.isArray(policy.resolutions) ? [...policy.resolutions] : ['480p', '720p']
  form.special2_enabled = policy.special2_enabled !== false
  form.special2_markup_percent = Number(policy.special2_markup_percent) || 0
  form.special2_models = Array.isArray(policy.special2_models) ? [...policy.special2_models] : []
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await videoAPI.specialOfferPolicy()
    modelChoices.value = res?.models || []
    resolutionChoices.value = res?.resolutions || resolutionChoices.value
    invitePath.value = String(res?.invite_path || '')
    apiInvitePath.value = String(res?.api_invite_path || '')
    keyMasked.value = String(res?.linglu?.api_key_masked || '')
    applyPolicy(res?.policy)
  } catch (e) {
    error.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function copyInvite() {
  if (!inviteUrl.value) return
  try {
    await navigator.clipboard.writeText(inviteUrl.value)
    toast.success('注册链接已复制')
  } catch {
    toast.error('复制失败，请手动选择链接')
  }
}

async function copyApiInvite() {
  if (!apiInviteUrl.value) return
  try {
    await navigator.clipboard.writeText(apiInviteUrl.value)
    toast.success('API 邀请链接已复制')
  } catch {
    toast.error('复制失败，请手动选择链接')
  }
}

async function save() {
  if (saving.value) return
  if (!form.models.length) {
    toast.error('型号至少留一项')
    return
  }
  saving.value = true
  try {
    const payload = {
      enabled: form.enabled,
      daily_limit: form.daily_limit,
      exhausted_message: form.exhausted_message,
      hold_minutes: form.hold_minutes.map(n => Number(n) || 0),
      models: form.models,
      resolutions: ['480p', '720p'],
      special2_enabled: false,
      special2_markup_percent: form.special2_markup_percent,
      special2_models: form.special2_models,
    }
    if (apiKey.value.trim()) payload.api_key = apiKey.value.trim()
    const res = await videoAPI.saveSpecialOfferPolicy(payload)
    applyPolicy(res?.policy)
    if (res?.linglu?.api_key_masked) keyMasked.value = res.linglu.api_key_masked
    apiKey.value = ''
    toast.success('已保存')
  } catch (e) {
    toast.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
