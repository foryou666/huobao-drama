<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>TikTok漫剧收集</h1>
        <p>把准备出海的成片信息交过来。发行同学核对语言、集数和链接后再安排海外渠道。</p>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <form class="dist-card" @submit.prevent="create">
        <label>剧名<input v-model="form.title" class="input" maxlength="40" /></label>
        <label>语言<input v-model="form.language" class="input" maxlength="20" placeholder="例如：英语" /></label>
        <label>集数<input v-model="form.episodes" class="input" inputmode="numeric" /></label>
        <label>成片链接<input v-model="form.link" class="input" maxlength="300" /></label>
        <label>说明<textarea v-model="form.note" class="input" rows="3" maxlength="300" /></label>
        <button class="btn btn-primary" type="submit" :disabled="saving">提交</button>
      </form>
      <table v-if="items.length" class="dist-table">
        <thead>
          <tr>
            <th>剧名</th>
            <th>语言</th>
            <th>集数</th>
            <th>状态</th>
            <th v-if="isAdmin">提交人</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id">
            <td>
              <strong>{{ item.title }}</strong>
              <small v-if="item.link">{{ item.link }}</small>
            </td>
            <td>{{ item.language || '—' }}</td>
            <td>{{ item.episodes }}</td>
            <td>{{ statusText(item.status) }}</td>
            <td v-if="isAdmin">{{ item.user?.display_name || '—' }}</td>
            <td>
              {{ item.review_note || item.note || '—' }}
              <div v-if="isAdmin">
                <button class="dist-link" type="button" @click="review(item, 'approved')">通过</button>
                <button class="dist-link" type="button" @click="review(item, 'rejected')">驳回</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else class="dim">还没有收集记录。</p>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'

const { isAdmin } = useAuth()
const items = ref([])
const error = ref('')
const saving = ref(false)
const form = reactive({ title: '', language: '', episodes: '1', link: '', note: '' })

function statusText(id) {
  return { submitted: '已提交', reviewing: '审核中', approved: '已接收', rejected: '未通过' }[id] || id
}

async function load() {
  error.value = ''
  try {
    const res = isAdmin.value ? await distributionAPI.adminCollects() : await distributionAPI.collects()
    items.value = res.items || []
  } catch (err) {
    error.value = err?.message || '收集列表加载失败'
  }
}

async function create() {
  saving.value = true
  error.value = ''
  try {
    await distributionAPI.createCollect({ ...form, episodes: Number(form.episodes || 1) })
    form.title = ''
    form.link = ''
    form.note = ''
    await load()
  } catch (err) {
    error.value = err?.message || '提交失败'
  } finally {
    saving.value = false
  }
}

async function review(item, status) {
  const reviewNote = window.prompt(status === 'approved' ? '接收说明，可留空' : '驳回原因') || ''
  if (status === 'rejected' && !reviewNote.trim()) return
  try {
    await distributionAPI.adminUpdateCollect(item.id, { status, review_note: reviewNote })
    await load()
  } catch (err) {
    error.value = err?.message || '审核失败'
  }
}

onMounted(load)
</script>

<style scoped>
.dist-page { max-width: 980px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; gap: 8px; margin: 16px 0; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.dist-table small { display: block; color: var(--text-2); word-break: break-all; }
.dist-link { border: 0; background: transparent; color: var(--accent-text); cursor: pointer; margin-right: 8px; }
</style>
