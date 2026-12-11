<template>
  <CreatorShell title="作品列表" lead="婚礼成片和企业成片都可以提交。选用后同一条作品同时进入两个产品的案例库。">
    <p v-if="error" class="cr-error">{{ error }}</p>
    <section class="cr-card">
      <h2>提交成片</h2>
      <label>从我的成片里选
        <select v-model="picked">
          <option value="">请选择</option>
          <option v-for="item in sources" :key="`${item.source_kind}-${item.source_id}`" :value="`${item.source_kind}:${item.source_id}`">
            {{ item.title }} · {{ item.duration_sec }} 秒
          </option>
        </select>
      </label>
      <label>案例标题<input v-model="title" maxlength="40" placeholder="给这条案例起个名字" /></label>
      <button class="cr-btn" type="button" :disabled="saving || !picked" @click="submit">{{ saving ? '提交中…' : '提交到案例库' }}</button>
    </section>
    <section class="cr-card">
      <h2>已提交</h2>
      <p v-if="!works.length">还没有作品。</p>
      <article v-for="work in works" :key="work.id" class="cr-work">
        <div>
          <strong>{{ work.title }}</strong>
          <small>{{ statusLabel(work.status) }}<template v-if="work.reject_reason"> · {{ work.reject_reason }}</template></small>
        </div>
        <a v-if="work.public_url" :href="work.public_url" target="_blank" rel="noopener">查看</a>
      </article>
    </section>
  </CreatorShell>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { api } from '~/composables/useApi'
import CreatorShell from '~/components/CreatorShell.vue'

const sources = ref([])
const works = ref([])
const picked = ref('')
const title = ref('')
const error = ref('')
const saving = ref(false)

function statusLabel(status) {
  if (status === 'listed') return '已进案例库'
  if (status === 'rejected') return '未选用'
  return '等待选用'
}

async function load() {
  error.value = ''
  try {
    const [sourceRes, workRes] = await Promise.all([
      api.get('/creators/sources'),
      api.get('/creators/works'),
    ])
    sources.value = sourceRes?.items || []
    works.value = workRes?.items || []
  } catch (err) {
    error.value = err?.message || '读取失败'
  }
}

async function submit() {
  const [sourceKind, sourceId] = String(picked.value).split(':')
  saving.value = true
  try {
    await api.post('/creators/works', {
      source_kind: sourceKind,
      source_id: Number(sourceId),
      title: title.value.trim(),
    })
    title.value = ''
    picked.value = ''
    toast.success('已提交，等待选用')
    await load()
  } catch (err) {
    toast.error(err?.message || '提交失败')
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.cr-error { color: #f87171; }
.cr-card { display: grid; gap: 12px; margin-bottom: 12px; padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.cr-card h2 { margin: 0; color: var(--text-0); font-size: 18px; }
.cr-card label { display: grid; gap: 6px; color: var(--text-2); font-size: 13px; }
.cr-card input, .cr-card select { padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-input, transparent); color: var(--text-0); }
.cr-btn { justify-self: start; padding: 10px 16px; border: 0; border-radius: 999px; background: var(--text-0); color: var(--bg-base); cursor: pointer; }
.cr-work { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
.cr-work strong { display: block; color: var(--text-0); }
.cr-work small { color: var(--text-3); }
.cr-work a { color: var(--text-1); }
</style>
