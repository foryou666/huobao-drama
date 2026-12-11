<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <div>
          <h1>{{ title }}</h1>
          <p>播放和收益由发行同学按天上架后的实际数据回写。没有记录时这里是空的。</p>
        </div>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <form v-if="isAdmin" class="dist-card" @submit.prevent="add">
        <h2>回写一条数据</h2>
        <label>剧目编号<input v-model="titleId" class="input" placeholder="剧目 ID" /></label>
        <label>日期<input v-model="statDate" class="input" type="date" /></label>
        <label>播放<input v-model="playCount" class="input" inputmode="numeric" /></label>
        <label>收益（元）<input v-model="revenueYuan" class="input" inputmode="decimal" /></label>
        <button class="btn" type="submit" :disabled="saving">保存</button>
      </form>
      <p v-if="!items.length" class="dim">还没有{{ title }}。</p>
      <table v-else class="dist-table">
        <thead>
          <tr>
            <th>日期</th>
            <th>剧目</th>
            <th>播放</th>
            <th>收益</th>
            <th v-if="isAdmin">创作者</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id">
            <td>{{ item.stat_date }}</td>
            <td>{{ item.title_name }}</td>
            <td>{{ item.play_count }}</td>
            <td>¥{{ yuan(item.revenue_cents) }}</td>
            <td v-if="isAdmin">{{ item.user?.display_name || '—' }}</td>
            <td>{{ item.note || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { distributionAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'

const NAMES = {
  douyin: '抖音漫剧数据',
  hongguo: '红果漫剧数据',
  tiktok: 'TikTok漫剧数据',
  channels: '视频号剧集数据',
}

const route = useRoute()
const { isAdmin } = useAuth()
const items = ref([])
const error = ref('')
const saving = ref(false)
const titleId = ref('')
const statDate = ref('')
const playCount = ref('')
const revenueYuan = ref('')
const platform = computed(() => String(route.query.platform || 'douyin'))
const title = computed(() => NAMES[platform.value] || '漫剧数据')

function yuan(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}

async function load() {
  error.value = ''
  try {
    const res = isAdmin.value
      ? await distributionAPI.adminStats(platform.value)
      : await distributionAPI.stats(platform.value)
    items.value = res.items || []
  } catch (err) {
    error.value = err?.message || '数据加载失败'
  }
}

async function add() {
  saving.value = true
  error.value = ''
  try {
    await distributionAPI.adminAddStat({
      title_id: Number(titleId.value),
      platform_id: platform.value,
      stat_date: statDate.value,
      play_count: Number(playCount.value || 0),
      revenue_yuan: Number(revenueYuan.value || 0),
    })
    titleId.value = ''
    playCount.value = ''
    revenueYuan.value = ''
    await load()
  } catch (err) {
    error.value = err?.message || '保存失败'
  } finally {
    saving.value = false
  }
}

onMounted(load)
watch(platform, load)
</script>

<style scoped>
.dist-page { max-width: 1080px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; grid-template-columns: repeat(4, 1fr) auto; gap: 8px; align-items: end; margin: 16px 0; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { grid-column: 1 / -1; margin: 0; color: var(--text-0); font-size: 16px; }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; }
@media (max-width: 860px) { .dist-card { grid-template-columns: 1fr; } }
</style>
