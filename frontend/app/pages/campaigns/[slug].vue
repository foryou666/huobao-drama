<template>
  <div class="campaign-page">
    <div v-if="missing" class="campaign-card">
      <NuxtLink to="/" class="campaign-back">返回首页</NuxtLink>
      <h1>没有这场活动</h1>
      <p class="dim">活动已下线，或链接不对。</p>
    </div>

    <article v-else-if="campaign" class="campaign-card">
      <NuxtLink to="/" class="campaign-back">返回首页</NuxtLink>
      <p class="campaign-kicker">
        <span>{{ campaign.status }}</span>
        <span v-if="campaign.periodLabel">{{ campaign.periodLabel }}</span>
      </p>
      <h1>{{ campaign.title }}</h1>
      <p v-if="campaign.summary" class="campaign-lead">{{ campaign.summary }}</p>

      <table v-if="campaign.seats?.length" class="campaign-seats">
        <thead>
          <tr>
            <th>席位</th>
            <th>名额</th>
            <th>金额</th>
            <th>何时结算</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="seat in campaign.seats" :key="seat.name + seat.amount">
            <td>{{ seat.name }}</td>
            <td>{{ seat.quota || '—' }}</td>
            <td>{{ seat.amount || '—' }}</td>
            <td>{{ seat.when || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <template v-if="campaign.rules?.length">
        <h2>规则</h2>
        <ol class="campaign-rules">
          <li v-for="rule in campaign.rules" :key="rule">{{ rule }}</li>
        </ol>
      </template>
    </article>

    <p v-else class="dim">加载中…</p>
  </div>
</template>

<script setup>
import { homeCampaignAPI } from '~/composables/useApi'

const route = useRoute()
const campaign = ref(null)
const missing = ref(false)

async function load() {
  missing.value = false
  campaign.value = null
  try {
    campaign.value = await homeCampaignAPI.get(String(route.params.slug || ''))
  } catch {
    missing.value = true
  }
}

watch(() => route.params.slug, load, { immediate: true })
</script>

<style scoped>
.campaign-page {
  width: min(880px, 100%);
  margin: 0 auto;
  padding: 28px 24px 64px;
  box-sizing: border-box;
}
.campaign-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.campaign-back {
  color: var(--text-2);
  text-decoration: none;
  font-size: 13px;
}
.campaign-back:hover { color: var(--text-1); }
.campaign-kicker {
  display: flex;
  gap: 12px;
  margin: 8px 0 0;
  font-size: 13px;
  color: var(--text-2);
}
.campaign-card h1 {
  margin: 0;
  font-size: 32px;
  font-weight: 720;
  letter-spacing: 0.01em;
}
.campaign-lead {
  margin: 0;
  max-width: 40em;
  line-height: 1.6;
}
.campaign-seats {
  width: 100%;
  border-collapse: collapse;
  margin-top: 8px;
  font-size: 14px;
}
.campaign-seats th,
.campaign-seats td {
  text-align: left;
  padding: 12px 10px;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.campaign-seats th {
  font-size: 12px;
  font-weight: 650;
  color: var(--text-2);
}
.campaign-card h2 {
  margin: 18px 0 0;
  font-size: 18px;
}
.campaign-rules {
  margin: 0;
  padding-left: 1.2em;
  display: flex;
  flex-direction: column;
  gap: 10px;
  line-height: 1.6;
}
.dim { color: var(--text-2); }
</style>
