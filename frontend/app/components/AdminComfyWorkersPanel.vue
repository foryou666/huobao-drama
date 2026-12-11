<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">Comfy 工作节点</h2>
      <p class="settings-desc">
        通道12（视频 H3）/ 通道14（Q-Image）/ 通道15（MiniMax H3-Image）共用一把 worker 密钥。
        上线分两步：先生成密钥给本机配置，确认后再开启强制校验。
      </p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">统一密钥</div>
          <div class="setup-title">鉴权状态</div>
          <div class="setup-desc">
            请求头：
            <code>Authorization: Bearer &lt;密钥&gt;</code>
            或
            <code>X-Api-Key: &lt;密钥&gt;</code>
          </div>
        </div>
        <div class="jimeng-session-status">
          <button type="button" class="btn btn-sm btn-ghost" :disabled="loading" @click="load">
            {{ loading ? '刷新中…' : '刷新' }}
          </button>
        </div>
      </div>

      <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
      <p v-else-if="loading && !info" class="dim setup-desc">读取中…</p>
      <div v-else-if="info" class="jimeng-session-list">
        <div class="jimeng-session-row">
          <div class="jimeng-session-row-main">
            <span class="jimeng-session-row-label">密钥 {{ info.has_key ? (info.api_key_masked || '已配置') : '未生成' }}</span>
            <span :class="['tag', info.auth_required ? 'tag-success' : 'tag-warn']">
              强制校验 {{ info.auth_required ? '已开启' : '关闭（兼容旧 worker）' }}
            </span>
          </div>
        </div>
        <div v-for="ch in (info.channels || [])" :key="ch.id" class="jimeng-session-row">
          <div class="jimeng-session-row-main">
            <span class="jimeng-session-row-label">通道{{ ch.channel }} · {{ ch.id }}</span>
            <span class="dim">{{ ch.kind }} · {{ ch.prefix }}</span>
          </div>
        </div>
      </div>

      <div v-if="plaintextKey" class="setup-desc" style="margin-top: 12px">
        <strong>新密钥（仅显示一次）：</strong>
        <code>{{ plaintextKey }}</code>
        <button type="button" class="btn btn-sm btn-ghost" @click="copyKey">复制</button>
      </div>

      <div class="setup-panel-actions" style="margin-top: 16px; display: flex; gap: 8px; flex-wrap: wrap">
        <button type="button" class="btn btn-sm btn-primary" :disabled="busy" @click="rotateKey">
          {{ busy === 'rotate' ? '生成中…' : '生成 / 轮换密钥' }}
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :class="info?.auth_required ? 'btn-ghost' : 'btn-primary'"
          :disabled="busy || !info?.has_key"
          @click="setAuthRequired(!info?.auth_required)"
        >
          {{ busy === 'auth' ? '保存中…' : (info?.auth_required ? '关闭强制校验' : '开启强制校验') }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { api } from '~/composables/useApi'
import { toast } from 'vue-sonner'
const loading = ref(false)
const busy = ref('')
const error = ref('')
const info = ref(null)
const plaintextKey = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    info.value = await api.get('/admin/comfy-workers')
  } catch (e) {
    error.value = e?.message || '读取失败'
  } finally {
    loading.value = false
  }
}

async function rotateKey() {
  if (!confirm('生成新密钥后，旧密钥立即失效。确认本机三台 worker 稍后都会更新？')) return
  busy.value = 'rotate'
  error.value = ''
  try {
    const res = await api.post('/admin/comfy-workers/rotate-key')
    info.value = res
    plaintextKey.value = res?.api_key || ''
    toast.success('密钥已生成，请立即写入 apikey.txt')
  } catch (e) {
    error.value = e?.message || '生成失败'
  } finally {
    busy.value = ''
  }
}

async function setAuthRequired(required) {
  const tip = required
    ? '开启后，无密钥的 health/claim 将返回 401。请确认三台 worker 都已配置密钥。'
    : '关闭后，无密钥也可访问（兼容旧 worker）。'
  if (!confirm(tip)) return
  busy.value = 'auth'
  error.value = ''
  try {
    info.value = await api.post('/admin/comfy-workers/auth-required', { required: !!required })
    toast.success(required ? '已开启强制校验' : '已关闭强制校验')
  } catch (e) {
    error.value = e?.message || '保存失败'
  } finally {
    busy.value = ''
  }
}

async function copyKey() {
  if (!plaintextKey.value) return
  try {
    await navigator.clipboard.writeText(plaintextKey.value)
    toast.success('已复制')
  } catch {
    toast.warning('复制失败，请手动选中')
  }
}

onMounted(load)
</script>
