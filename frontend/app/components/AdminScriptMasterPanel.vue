<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">编剧大师</h2>
      <p class="settings-desc">
        配置全站共用的编剧大师会员登录态。用户在「全部工具 → 编剧大师」中查看与管理剧本项目。
      </p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">登录态</div>
          <div class="setup-title">会员 Session JSON</div>
          <div class="setup-desc">
            浏览器登录后，打开 F12 → Application → Local Storage → 复制登录态 JSON 粘贴到下方。
            全站共用该会员额度。
          </div>
        </div>
        <div class="jimeng-session-status">
          <span class="tag" :class="session?.configured ? 'tag-accent' : ''">
            {{ session?.configured ? '已配置' : '未配置' }}
          </span>
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            :disabled="loading"
            @click="reload"
          >
            {{ loading ? '刷新中…' : '刷新' }}
          </button>
        </div>
      </div>

      <div v-if="session?.configured" class="sm-meta-row">
        <span>{{ session.nickname || session.email || '—' }}</span>
        <span v-if="account?.subscription?.product_tier" class="tag">{{ account.subscription.product_tier }}</span>
        <span v-if="account?.credits?.balance != null" class="tag tag-accent">积分 {{ account.credits.balance }}</span>
        <span v-if="session.updated_at" class="dim mono">更新 {{ formatTime(session.updated_at) }}</span>
      </div>

      <textarea
        v-model="tokenJson"
        class="jimeng-session-input"
        rows="6"
        placeholder='粘贴 {"access_token":"...","refresh_token":"...",...}'
      />

      <div class="jimeng-session-actions">
        <button
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="saving || !tokenJson.trim()"
          @click="saveSession"
        >
          {{ saving ? '保存中…' : '保存登录态' }}
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="!session?.configured || validating"
          @click="validateSession"
        >
          {{ validating ? '校验中…' : '校验' }}
        </button>
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="!session?.configured || clearing"
          @click="clearSession"
        >
          {{ clearing ? '清除中…' : '清除' }}
        </button>
        <NuxtLink to="/script-master" class="btn btn-sm btn-ghost">打开编剧大师</NuxtLink>
        <span v-if="msg" class="dim">{{ msg }}</span>
      </div>
    </section>
  </div>
</template>

<script setup>
import { scriptMasterAPI } from '~/composables/useApi'
import { toast } from 'vue-sonner'

const loading = ref(false)
const saving = ref(false)
const validating = ref(false)
const clearing = ref(false)
const session = ref(null)
const account = ref(null)
const tokenJson = ref('')
const msg = ref('')

function formatTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

async function reload() {
  loading.value = true
  msg.value = ''
  try {
    session.value = await scriptMasterAPI.session()
    if (session.value?.configured) {
      try {
        account.value = await scriptMasterAPI.account()
      } catch {
        account.value = null
      }
    } else {
      account.value = null
    }
  } catch (err) {
    session.value = { configured: false }
    account.value = null
    msg.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function saveSession() {
  saving.value = true
  msg.value = ''
  try {
    const data = await scriptMasterAPI.saveSession({ token_json: tokenJson.value })
    session.value = data
    tokenJson.value = ''
    msg.value = data?.valid ? '已保存并校验通过' : '已保存'
    toast.success(msg.value)
    if (data?.valid) {
      account.value = {
        profile: data.profile,
        credits: data.credits,
        subscription: data.subscription,
      }
    } else {
      await reload()
    }
  } catch (err) {
    msg.value = err?.message || '保存失败'
    toast.error(msg.value)
  } finally {
    saving.value = false
  }
}

async function validateSession() {
  validating.value = true
  msg.value = ''
  try {
    const data = await scriptMasterAPI.validateSession()
    session.value = data
    account.value = {
      profile: data.profile,
      credits: data.credits,
      subscription: data.subscription,
    }
    msg.value = data?.valid ? '校验通过' : '校验完成'
    toast.success(msg.value)
  } catch (err) {
    msg.value = err?.message || '校验失败'
    toast.error(msg.value)
  } finally {
    validating.value = false
  }
}

async function clearSession() {
  if (!confirm('确定清除本站保存的编剧大师登录态？')) return
  clearing.value = true
  msg.value = ''
  try {
    session.value = await scriptMasterAPI.clearSession()
    account.value = null
    msg.value = '已清除'
    toast.success(msg.value)
  } catch (err) {
    msg.value = err?.message || '清除失败'
    toast.error(msg.value)
  } finally {
    clearing.value = false
  }
}

onMounted(reload)
</script>

<style scoped>
.sm-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 10px 0 12px;
  font-size: 13px;
}
.jimeng-session-input {
  width: 100%;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
</style>
