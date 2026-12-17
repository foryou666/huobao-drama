<template>
  <div class="login-page" :style="{ backgroundImage: `url(${heroPosterUrl})` }">
    <div class="login-veil" aria-hidden="true" />
    <ThemePicker v-if="!isDedicatedChannelHost()" class="login-theme" />
    <div class="login-shell">
      <div class="login-card">
        <div class="login-brand">
          <div class="login-mark">影</div>
          <div>
            <h1 class="login-title">影光工场</h1>
            <p class="login-desc">{{ inviteKind === 'api_invite' ? 'API 用户注册 · 开通活动通道与 Open API' : '注册后即可开始制作' }}</p>
          </div>
        </div>

        <p v-if="checking" class="login-desc">正在打开注册页…</p>
        <p v-else-if="!linkOk" class="login-error">链接无效，请向管理员索取注册链接。</p>

        <form v-else class="login-form" @submit.prevent="submitRegister">
          <label class="field">
            <span class="field-label">手机号</span>
            <input v-model="phone" class="login-input" inputmode="numeric" autocomplete="tel" maxlength="11" required />
          </label>
          <label class="field">
            <span class="field-label">验证码</span>
            <div class="code-row">
              <input v-model="smsCode" class="login-input" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required />
              <button type="button" class="code-btn" :disabled="sending || cooldown > 0" @click="sendCode">
                {{ cooldown > 0 ? `${cooldown}s` : (sending ? '发送中…' : '获取验证码') }}
              </button>
            </div>
          </label>
          <label class="field">
            <span class="field-label">昵称</span>
            <input v-model="displayName" class="login-input" maxlength="32" autocomplete="nickname" required />
          </label>
          <label class="field">
            <span class="field-label">密码</span>
            <input v-model="password" class="login-input" type="password" autocomplete="new-password" minlength="6" required />
          </label>
          <label class="agree-row">
            <input v-model="agreed" class="agree-check" type="checkbox" />
            <span>我已阅读并同意 <NuxtLink class="agree-link" to="/user-agreement" target="_blank">用户协议</NuxtLink></span>
          </label>
          <p v-if="error" class="login-error">{{ error }}</p>
          <button type="submit" class="btn btn-primary login-btn" :disabled="loading">
            {{ loading ? '注册中…' : '注册' }}
          </button>
          <NuxtLink class="agree-link" to="/login">已有账号，去登录</NuxtLink>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { isDedicatedChannelHost } from '~/utils/channel-host.js'
import { api } from '~/composables/useApi'
import heroPosterUrl from '~/assets/login/hero.jpg'

definePageMeta({ layout: false })

const route = useRoute()
const { register } = useAuth()
const inviteCode = computed(() => String(route.params.code || '').trim())

const checking = ref(true)
const linkOk = ref(false)
const inviteKind = ref('')
const phone = ref('')
const smsCode = ref('')
const displayName = ref('')
const password = ref('')
const agreed = ref(false)
const error = ref('')
const loading = ref(false)
const sending = ref(false)
const cooldown = ref(0)
let cooldownTimer = 0

onMounted(async () => {
  try {
    const res = await api.get(`/auth/invite/${encodeURIComponent(inviteCode.value)}`)
    linkOk.value = true
    inviteKind.value = String(res?.kind || '')
  } catch {
    linkOk.value = false
  } finally {
    checking.value = false
  }
})

onUnmounted(() => {
  if (cooldownTimer) window.clearInterval(cooldownTimer)
})

function startCooldown(seconds) {
  cooldown.value = seconds
  if (cooldownTimer) window.clearInterval(cooldownTimer)
  cooldownTimer = window.setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0) {
      cooldown.value = 0
      window.clearInterval(cooldownTimer)
      cooldownTimer = 0
    }
  }, 1000)
}

async function sendCode() {
  error.value = ''
  if (!/^1[3-9]\d{9}$/.test(phone.value.trim())) {
    error.value = '请输入有效的手机号'
    return
  }
  sending.value = true
  try {
    const res = await api.post('/auth/sms/send', {
      phone: phone.value.trim(),
      purpose: 'register',
      invite_code: inviteCode.value,
    })
    startCooldown(Number(res?.cooldown_seconds) || 60)
    toast.success('验证码已发送')
  } catch (e) {
    error.value = e?.message || '验证码发送失败'
  } finally {
    sending.value = false
  }
}

async function submitRegister() {
  error.value = ''
  if (!agreed.value) {
    error.value = '请先阅读并同意用户协议'
    return
  }
  loading.value = true
  try {
    await register(phone.value.trim(), password.value, displayName.value.trim(), {
      phone: phone.value.trim(),
      sms_code: smsCode.value.trim(),
      invite_code: inviteCode.value,
    })
    toast.success('注册成功')
    navigateTo('/')
  } catch (e) {
    error.value = e?.message || '注册失败'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-page {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  background-color: #07080c;
  background-size: cover;
  background-position: center;
  color: #f4f6fb;
  color-scheme: dark;
}
.login-veil {
  position: absolute;
  inset: 0;
  z-index: 1;
  background:
    radial-gradient(ellipse at center, rgba(6, 7, 12, 0.28) 0%, rgba(6, 7, 12, 0.62) 100%),
    linear-gradient(180deg, rgba(6, 7, 12, 0.28) 0%, transparent 40%, rgba(6, 7, 12, 0.4) 100%);
}
.login-theme {
  position: absolute;
  top: 20px;
  right: 20px;
  z-index: 3;
}
.login-shell {
  position: relative;
  z-index: 2;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.login-card {
  width: 100%;
  max-width: 400px;
  padding: 32px 28px;
  border-radius: 20px;
  background: rgba(10, 12, 18, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(18px);
}
.login-brand {
  display: flex;
  gap: 14px;
  align-items: center;
  margin-bottom: 20px;
}
.login-mark {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  font-weight: 700;
  color: #fff;
}
.login-title {
  font-size: 22px;
  margin: 0;
  color: #f7f8fc;
}
.login-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: rgba(244, 246, 251, 0.62);
}
.login-form { display: flex; flex-direction: column; gap: 16px; }
.field { display: flex; flex-direction: column; gap: 6px; }
.field-label { font-size: 12px; color: rgba(244, 246, 251, 0.72); }
.login-input {
  width: 100%;
  padding: 10px 13px;
  font-size: 14px;
  color: #f4f6fb;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--radius);
  outline: none;
}
.code-row { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
.code-btn {
  white-space: nowrap;
  min-width: 108px;
  padding: 10px 12px;
  font-size: 13px;
  color: #f4f6fb;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: var(--radius);
  cursor: pointer;
}
.code-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.login-btn { width: 100%; margin-top: 4px; }
.login-error { margin: 0; color: #ff6b81; font-size: 13px; }
.agree-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.5;
  color: rgba(244, 246, 251, 0.72);
}
.agree-link { color: #fff; text-decoration: underline; text-underline-offset: 2px; }
</style>
