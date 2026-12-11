<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>抖音账号管理</h1>
        <p>登记用来发片的抖音、红果、视频号或 TikTok 账号。剧目表里会显示你登记的抖音账号。</p>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <form class="dist-card" @submit.prevent="add">
        <label>平台
          <select v-model="platform" class="input">
            <option value="douyin">抖音</option>
            <option value="hongguo">红果短剧</option>
            <option value="channels">微信视频号</option>
            <option value="tiktok">TikTok</option>
          </select>
        </label>
        <label>账号名称<input v-model="accountName" class="input" maxlength="40" /></label>
        <label>账号 ID<input v-model="accountUid" class="input" maxlength="64" placeholder="选填" /></label>
        <button class="btn" type="submit">添加</button>
      </form>
      <p v-if="!items.length" class="dim">还没有发布账号。</p>
      <ul v-else class="dist-list">
        <li v-for="item in items" :key="item.id">
          <span>{{ platformName(item.platform) }} · {{ item.account_name }} <small v-if="item.account_uid">{{ item.account_uid }}</small></span>
          <button type="button" @click="remove(item)">删除</button>
        </li>
      </ul>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'

const items = ref([])
const error = ref('')
const platform = ref('douyin')
const accountName = ref('')
const accountUid = ref('')

function platformName(id) {
  return { douyin: '抖音', hongguo: '红果短剧', channels: '微信视频号', tiktok: 'TikTok' }[id] || id
}

async function load() {
  const res = await distributionAPI.channelAccounts()
  items.value = res.items || []
}

async function add() {
  error.value = ''
  try {
    await distributionAPI.addChannelAccount({
      platform: platform.value,
      account_name: accountName.value,
      account_uid: accountUid.value,
    })
    accountName.value = ''
    accountUid.value = ''
    await load()
  } catch (err) {
    error.value = err?.message || '添加失败'
  }
}

async function remove(item) {
  error.value = ''
  try {
    await distributionAPI.removeChannelAccount(item.id)
    await load()
  } catch (err) {
    error.value = err?.message || '删除失败'
  }
}

onMounted(async () => {
  try {
    await load()
  } catch (err) {
    error.value = err?.message || '账号加载失败'
  }
})
</script>

<style scoped>
.dist-page { max-width: 720px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; gap: 8px; margin-top: 16px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
.dist-list { list-style: none; margin: 16px 0 0; padding: 0; display: grid; gap: 8px; }
.dist-list li { display: flex; justify-content: space-between; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--border); }
.dist-list small { color: var(--text-2); }
.dist-list button { border: 0; background: transparent; color: var(--text-2); cursor: pointer; }
</style>
