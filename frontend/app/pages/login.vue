<template>
  <div
    class="login-page"
    :style="heroReady ? undefined : { backgroundImage: `url(${heroPosterUrl})` }"
  >
    <video
      ref="heroRef"
      class="login-hero"
      autoplay
      muted
      playsinline
      preload="auto"
      :poster="heroReady ? undefined : heroPosterUrl"
      :src="heroClips[heroIndex]"
      @playing="heroReady = true"
      @ended="advanceHero"
    />
    <div class="login-veil" aria-hidden="true" />
    <ThemePicker class="login-theme" />
    <div class="login-shell">
      <div class="login-card">
        <div class="login-brand">
          <div class="login-mark">影</div>
          <div>
            <h1 class="login-title">影光工场</h1>
            <p class="login-desc">登录后继续制作</p>
          </div>
        </div>

        <form class="login-form" @submit.prevent="submitLogin">
          <label class="field">
            <span class="field-label">手机号 / 用户名</span>
            <input v-model="username" class="login-input" autocomplete="username" required autofocus />
          </label>
          <label class="field">
            <span class="field-label">密码</span>
            <input v-model="password" class="login-input" type="password" autocomplete="current-password" required />
          </label>
          <p v-if="loginError" class="login-error">{{ loginError }}</p>
          <button type="submit" class="btn btn-primary login-btn" :disabled="loading">
            {{ loading ? '登录中…' : '登录' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import heroPosterUrl from '~/assets/login/hero.jpg'
import hero1 from '~/assets/login/hero-1.mp4'
import hero2 from '~/assets/login/hero-2.mp4'
import hero3 from '~/assets/login/hero-3.mp4'
import hero4 from '~/assets/login/hero-4.mp4'
import hero5 from '~/assets/login/hero-5.mp4'

definePageMeta({ layout: false })

const { login } = useAuth()
const username = ref('')
const password = ref('')
const loading = ref(false)
const loginError = ref('')
const heroRef = ref(null)
const heroClips = [hero1, hero2, hero3, hero4, hero5]
const heroIndex = ref(0)
/** 首帧开播后去掉豹子 poster/背景，避免段间闪回第一镜 */
const heroReady = ref(false)
const preloadVideos = []

function playHero() {
  const el = heroRef.value
  if (!el) return
  el.muted = true
  el.play?.().catch(() => {})
}

function advanceHero() {
  const el = heroRef.value
  if (!el) return
  heroIndex.value = (heroIndex.value + 1) % heroClips.length
  // 不 remount、不改 poster：原地换源，避免段间露出封面
  el.removeAttribute('poster')
  el.src = heroClips[heroIndex.value]
  el.load()
  playHero()
}

onMounted(() => {
  const el = heroRef.value
  if (!el) return
  el.addEventListener('canplay', playHero, { once: true })
  playHero()
  for (const url of heroClips.slice(1)) {
    const v = document.createElement('video')
    v.preload = 'auto'
    v.muted = true
    v.src = url
    preloadVideos.push(v)
  }
})

onUnmounted(() => {
  for (const v of preloadVideos) {
    v.removeAttribute('src')
    v.load()
  }
  preloadVideos.length = 0
})

async function submitLogin() {
  loading.value = true
  loginError.value = ''
  try {
    await login(username.value.trim(), password.value)
    toast.success('登录成功')
    navigateTo('/')
  } catch (e) {
    const msg = e.message || '登录失败'
    loginError.value = msg
    toast.error(msg)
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
  background-repeat: no-repeat;
  color: #f4f6fb;
  color-scheme: dark;
}
.login-hero {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 0;
  filter: saturate(1.08) contrast(1.1) brightness(1.12);
}
.login-veil {
  position: absolute;
  inset: 0;
  z-index: 1;
  background:
    radial-gradient(ellipse at center, rgba(6, 7, 12, 0.12) 0%, rgba(6, 7, 12, 0.38) 100%),
    linear-gradient(180deg, rgba(6, 7, 12, 0.18) 0%, transparent 40%, rgba(6, 7, 12, 0.28) 100%);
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
  background: rgba(10, 12, 18, 0.58);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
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
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  color: #fff;
}
.login-title {
  font-family: var(--font-display);
  font-size: 22px;
  margin: 0;
  color: #f7f8fc;
}
.login-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: rgba(244, 246, 251, 0.62);
}
.mode-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 18px;
  padding: 4px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
}
.mode-tab {
  border: 0;
  background: transparent;
  color: rgba(244, 246, 251, 0.62);
  font-size: 13px;
  padding: 8px 10px;
  border-radius: 9px;
  cursor: pointer;
  font-family: var(--font-body);
}
.mode-tab.active {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
}
.login-form { display: flex; flex-direction: column; gap: 16px; }
.field { display: flex; flex-direction: column; gap: 6px; }
.field-label {
  font-size: 12px;
  color: rgba(244, 246, 251, 0.72);
}
.login-input {
  width: 100%;
  padding: 10px 13px;
  font-size: 14px;
  font-family: var(--font-body);
  color: #f4f6fb;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: var(--radius);
  outline: none;
}
.login-input:hover { border-color: rgba(255, 255, 255, 0.28); }
.login-input:focus {
  border-color: color-mix(in srgb, var(--accent) 70%, #fff);
  box-shadow: 0 0 0 3px var(--accent-glow);
}
.code-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
}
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
.code-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.login-btn { width: 100%; margin-top: 4px; }
.login-error {
  margin: 0;
  color: #ff6b81;
  font-size: 13px;
}
.agree-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.5;
  color: rgba(244, 246, 251, 0.72);
  cursor: pointer;
}
.agree-check {
  margin-top: 2px;
  flex-shrink: 0;
}
.agree-link {
  color: #fff;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.agree-link:hover { color: color-mix(in srgb, var(--accent) 80%, #fff); }

@media (max-width: 720px) {
  .login-veil {
    background:
      radial-gradient(ellipse at center, rgba(6, 7, 12, 0.16) 0%, rgba(6, 7, 12, 0.42) 100%),
      linear-gradient(180deg, rgba(6, 7, 12, 0.18) 0%, transparent 40%, rgba(6, 7, 12, 0.32) 100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-hero { display: none; }
}
</style>
