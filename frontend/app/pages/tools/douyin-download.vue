<template>
  <div class="dl-page">
    <h1>下载抖音视频</h1>
    <p class="dim">粘贴抖音分享链接。解析后把无水印原片存到站内，再下载到本地。</p>

    <form class="card dl-form" @submit.prevent="submit">
      <label class="field">
        <span>分享链接</span>
        <textarea
          v-model="url"
          class="input"
          rows="4"
          required
          placeholder="粘贴抖音分享文案或 https://v.douyin.com/..."
        />
      </label>
      <label class="field">
        <span>解析接口</span>
        <select v-model="provider" class="input">
          <option value="auto">自动（先净影，失败再用 nologo）</option>
          <option value="vidtidy">净影</option>
          <option value="nologo">nologo</option>
        </select>
      </label>
      <button type="submit" class="btn btn-primary" :disabled="loading">
        {{ loading ? '解析中…' : '解析并下载' }}
      </button>
      <p v-if="error" class="form-error">{{ error }}</p>
    </form>

    <article v-if="result" class="card dl-result">
      <h2>{{ result.title }}</h2>
      <p class="dim">{{ result.providerName }}<template v-if="result.author"> · {{ result.author }}</template></p>
      <video v-if="result.url" class="dl-video" :src="result.url" :poster="result.cover || undefined" controls playsinline />
      <a class="btn btn-primary" :href="result.url" :download="result.filename">保存到本地</a>
    </article>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { douyinDownloadAPI } from '~/composables/useApi'

useHead({ title: '下载抖音视频' })

const url = ref('')
const provider = ref('auto')
const loading = ref(false)
const error = ref('')
const result = ref(null)

async function submit() {
  error.value = ''
  result.value = null
  loading.value = true
  try {
    result.value = await douyinDownloadAPI.parse({
      url: url.value.trim(),
      provider: provider.value,
    })
    toast.success('已解析，可以保存')
  } catch (err) {
    error.value = err?.message || '下载失败'
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.dl-page {
  width: min(760px, 100%);
  margin: 0 auto;
  padding: 28px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
}
.dl-page h1 {
  margin: 0;
  font-size: 28px;
}
.dl-form,
.dl-result {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
}
.dl-result h2 {
  margin: 0;
  font-size: 18px;
}
.dl-video {
  width: 100%;
  max-height: 70vh;
  background: #000;
  border-radius: 12px;
}
.dim { color: var(--text-2); margin: 0; }
</style>
