<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">特价限量</h2>
      <p class="settings-desc">
        只在这里改。用户端不展示每日条数、排队分钟或加价比例。用满次数时才看到下面这句话。
        特价通道和特价通道2只给从下面这条链接注册的账号看。管理员始终能看，后台单独勾选了通道的账号也能看。
      </p>
    </div>

    <p v-if="inviteUrl" class="settings-desc">
      注册链接
      <code>{{ inviteUrl }}</code>
      <button type="button" class="btn btn-sm" @click="copyInvite">复制</button>
    </p>

    <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
    <p v-else-if="loading" class="dim setup-desc">加载中…</p>

    <form v-else class="setup-panel card" @submit.prevent="save">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">特价通道</div>
          <div class="setup-title">Fast 2.0 / 2.5 引流</div>
          <div class="setup-desc">
            走通道10 上游，仍是 0.19 元/秒，清晰度固定 480p，用户端没有清晰度选项。等待分钟是提交上游之前的额外排队，上游生成本身大约还要 5 分钟。
            默认 0 / 10 / 20，体感大约 5 / 15 / 25 分钟。取消或失败并退款的不占当日次数。管理员不占次数，也不排队。
          </div>
        </div>
      </div>

      <label class="studio-upstream-row">
        <input v-model="form.enabled" type="checkbox" :disabled="saving">
        <span>开放特价通道</span>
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

      <div class="setup-panel-head compact" style="margin-top: 1.25rem">
        <div>
          <div class="setup-kicker">特价通道2</div>
          <div class="setup-title">通道11 上游，保留利润</div>
          <div class="setup-desc">
            不限每日条数。售价 = 上游成本 ×（1 + 加价%）。Seedance2.5-DD 按条，MiniMax-H3 按秒。
            默认加价 10%：DD 约 4.95 元/条，H3 约 0.22 元/秒。
          </div>
        </div>
      </div>

      <label class="studio-upstream-row">
        <input v-model="form.special2_enabled" type="checkbox" :disabled="saving">
        <span>开放特价通道2</span>
      </label>

      <label class="setup-desc">
        加价
        <input v-model.number="form.special2_markup_percent" class="input" type="number" min="0" max="300" :disabled="saving" style="width: 5rem">
        %
      </label>

      <div class="setup-desc">
        可售型号
        <label v-for="item in special2Choices" :key="item.id" style="margin-right: 1rem">
          <input v-model="form.special2_models" type="checkbox" :value="item.id" :disabled="saving">
          {{ item.label }}<span v-if="item.perSecond" class="dim">（按秒）</span>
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
const loading = ref(true)
const inviteUrl = computed(() => {
  if (!invitePath.value) return ''
  if (typeof window === 'undefined') return invitePath.value
  return `${window.location.origin}${invitePath.value}`
})
const saving = ref(false)
const error = ref('')
const modelChoices = ref([])
const resolutionChoices = ref(['480p', '720p', '1080p'])
const special2Choices = ref([])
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
    special2Choices.value = res?.special2_models || []
    invitePath.value = String(res?.invite_path || '')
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

async function save() {
  if (saving.value) return
  if (!form.models.length || !form.special2_models.length) {
    toast.error('型号至少各留一项')
    return
  }
  saving.value = true
  try {
    const res = await videoAPI.saveSpecialOfferPolicy({
      enabled: form.enabled,
      daily_limit: form.daily_limit,
      exhausted_message: form.exhausted_message,
      hold_minutes: form.hold_minutes.map(n => Number(n) || 0),
      models: form.models,
      resolutions: ['480p'],
      special2_enabled: form.special2_enabled,
      special2_markup_percent: form.special2_markup_percent,
      special2_models: form.special2_models,
    })
    applyPolicy(res?.policy)
    toast.success('已保存')
  } catch (e) {
    toast.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
