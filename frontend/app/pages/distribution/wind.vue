<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>风向标活动</h1>
        <p>发行侧发布活动后，你可以拿已有剧目报名。没有活动时列表是空的。</p>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <form v-if="isAdmin" class="dist-card" @submit.prevent="create">
        <h2>发布活动</h2>
        <label>名称<input v-model="form.title" class="input" maxlength="40" /></label>
        <label>说明<input v-model="form.summary" class="input" maxlength="300" /></label>
        <label>开始<input v-model="form.starts_on" class="input" type="date" /></label>
        <label>结束<input v-model="form.ends_on" class="input" type="date" /></label>
        <button class="btn" type="submit">发布</button>
      </form>
      <p v-if="!items.length" class="dim">当前没有风向标活动。</p>
      <article v-for="item in items" :key="item.id" class="dist-card">
        <h2>{{ item.title }}</h2>
        <p>{{ item.summary || '暂无说明' }}</p>
        <p class="dim">{{ item.starts_on || '不限' }} 至 {{ item.ends_on || '不限' }} · {{ item.status === 'open' ? '报名中' : '已结束' }}</p>
        <form v-if="item.status === 'open' && !item.signed" @submit.prevent="signup(item)">
          <label>剧目编号<input v-model="item.draftTitleId" class="input" placeholder="选填，自己的剧目 ID" /></label>
          <label>备注<input v-model="item.draftNote" class="input" maxlength="200" /></label>
          <button class="btn" type="submit">报名</button>
        </form>
        <p v-else-if="item.signed" class="dim">已报名</p>
      </article>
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
const form = reactive({ title: '', summary: '', starts_on: '', ends_on: '' })

async function load() {
  error.value = ''
  try {
    const res = await distributionAPI.activities()
    items.value = (res.items || []).map((item) => ({ ...item, draftTitleId: '', draftNote: '' }))
  } catch (err) {
    error.value = err?.message || '活动加载失败'
  }
}

async function create() {
  error.value = ''
  try {
    await distributionAPI.createActivity({ ...form })
    form.title = ''
    form.summary = ''
    await load()
  } catch (err) {
    error.value = err?.message || '发布失败'
  }
}

async function signup(item) {
  error.value = ''
  try {
    await distributionAPI.signupActivity(item.id, {
      title_id: Number(item.draftTitleId || 0),
      note: item.draftNote,
    })
    await load()
  } catch (err) {
    error.value = err?.message || '报名失败'
  }
}

onMounted(load)
</script>

<style scoped>
.dist-page { max-width: 860px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; gap: 8px; margin-top: 14px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { margin: 0; color: var(--text-0); font-size: 16px; }
.dist-card p { margin: 0; }
.dist-card form { display: grid; gap: 8px; }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
</style>
