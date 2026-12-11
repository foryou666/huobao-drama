<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">通道12</h2>
      <p class="settings-desc">
        局域网 ComfyUI MiniMax Hailuo 3：用户提交后进队列。本机跑
        <code>deploy/comfy-h3-worker.mjs</code> 即可领取回传。密钥鉴权见「Comfy节点」。
      </p>
    </div>

    <section class="setup-panel card jimeng-session-panel">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">通道12</div>
          <div class="setup-title">队列</div>
          <div class="setup-desc">
            局域网那台机：ComfyUI 开着，然后
            <code>node deploy/comfy-h3-worker.mjs</code>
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
            <span class="jimeng-session-row-label">排队 {{ info.pending ?? 0 }}</span>
            <span class="dim">领取中 {{ info.claimed ?? 0 }}</span>
            <span class="dim">超时 {{ info.expire_minutes ?? 45 }} 分钟</span>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { videoAPI } from '~/composables/useApi'

const loading = ref(false)
const error = ref('')
const info = ref(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    info.value = await videoAPI.comfyH3Worker()
  } catch (e) {
    error.value = e?.message || '读取失败'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>
