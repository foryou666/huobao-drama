<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>团员邀请</h1>
        <p>把你的团长编号发给合作的创作者。对方填入后，就挂到你的名下。</p>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <section class="dist-card">
        <h2>我的团长编号</h2>
        <p class="dist-code">{{ code || '—' }}</p>
        <form @submit.prevent="join">
          <label>加入别人的团<input v-model="joinCode" class="input" placeholder="例如 DR000001" /></label>
          <button class="btn" type="submit">加入</button>
          <p v-if="message" class="dim">{{ message }}</p>
        </form>
      </section>
      <section class="dist-card">
        <h2>我的团员</h2>
        <p v-if="!members.length" class="dim">还没有人加入。</p>
        <ul v-else>
          <li v-for="item in members" :key="item.id">{{ item.display_name }} · {{ item.joined_at }}</li>
        </ul>
      </section>
      <section class="dist-card">
        <h2>我加入的团</h2>
        <p v-if="!joined.length" class="dim">还没有加入别的团。</p>
        <ul v-else>
          <li v-for="item in joined" :key="item.id">{{ item.display_name }} · {{ item.joined_at }}</li>
        </ul>
      </section>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'

const code = ref('')
const members = ref([])
const joined = ref([])
const joinCode = ref('')
const error = ref('')
const message = ref('')

async function load() {
  const res = await distributionAPI.team()
  code.value = res.code
  members.value = res.members || []
  joined.value = res.joined || []
}

async function join() {
  message.value = ''
  error.value = ''
  try {
    await distributionAPI.joinTeam(joinCode.value)
    message.value = '已加入。'
    joinCode.value = ''
    await load()
  } catch (err) {
    error.value = err?.message || '加入失败'
  }
}

onMounted(async () => {
  try {
    await load()
  } catch (err) {
    error.value = err?.message || '团员信息加载失败'
  }
})
</script>

<style scoped>
.dist-page { max-width: 720px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; gap: 8px; margin-top: 14px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { margin: 0; color: var(--text-0); font-size: 16px; }
.dist-card form { display: grid; gap: 8px; }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
.dist-code { margin: 0; color: var(--text-0); font-size: 28px; letter-spacing: 0.04em; }
.dist-card ul { margin: 0; padding-left: 18px; }
</style>
