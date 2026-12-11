<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <div class="settings-copy">
        <h2 class="settings-title">抖音下载</h2>
        <p class="settings-desc">系统里接过的两套无水印解析。密钥写在服务器环境变量里，这里只看是否配好。</p>
      </div>
    </div>

    <p v-if="error" class="form-error">{{ error }}</p>
    <p v-else-if="loading" class="dim">加载中…</p>

    <div v-else class="provider-list">
      <article v-for="item in items" :key="item.id" class="card provider-card">
        <div class="provider-title">
          <strong>{{ item.name }}</strong>
          <span class="tag">{{ item.role }}</span>
          <span class="tag" :class="item.configured ? 'tag-ok' : 'tag-off'">
            {{ item.configured ? '已配置' : '未配置' }}
          </span>
        </div>
        <p class="dim mono">{{ item.endpoint }}</p>
        <p class="dim">密钥 {{ item.keyMasked || '—' }}</p>
      </article>
    </div>
  </div>
</template>

<script setup>
import { douyinDownloadAPI } from '~/composables/useApi'

const items = ref([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const data = await douyinDownloadAPI.providers()
    items.value = Array.isArray(data?.items) ? data.items : []
  } catch (err) {
    error.value = err?.message || '读取失败'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.provider-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.provider-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
}
.provider-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  word-break: break-all;
}
.tag-ok { color: #34d399; }
.tag-off { color: #f87171; }
</style>
