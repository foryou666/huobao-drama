<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <div>
          <h1>{{ pageTitle }}</h1>
          <p>上传成片后，发行同学审核剧壳和正片，再回写各平台的发布状态。</p>
        </div>
        <NuxtLink to="/distribution/new" class="btn btn-primary">上传漫剧</NuxtLink>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <p v-if="!titles.length" class="dim">还没有剧目。上传后会出现在这张表里。</p>
      <div v-else class="dist-table-wrap">
        <table class="dist-table">
          <thead>
            <tr>
              <th>剧集信息</th>
              <th>剧壳状态</th>
              <th>正片状态</th>
              <th v-if="channel === 'douyin'">抖音发布账号</th>
              <th v-if="channel === 'douyin'">红果发布状态</th>
              <th>{{ channel === 'wechat' ? '视频号发布状态' : '抖音发布状态' }}</th>
              <th>创建时间</th>
              <th>男女频</th>
              <th>分类</th>
              <th>版权状态</th>
              <th>合同状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in titles" :key="item.id">
              <td>
                <strong>{{ item.title || '未命名' }}</strong>
                <small>{{ item.code }} · {{ item.total_episodes }} 集 · 已传 {{ item.counts.uploaded }}</small>
              </td>
              <td>{{ label(meta?.title_statuses, item.status) }}</td>
              <td>{{ filmLabel(item.film_status) }}</td>
              <td v-if="channel === 'douyin'">{{ douyinAccount || '—' }}</td>
              <td v-if="channel === 'douyin'">{{ platformLabel(item, 'hongguo') }}</td>
              <td>{{ platformLabel(item, channel === 'wechat' ? 'channels' : 'douyin') }}</td>
              <td>{{ item.created_at || '—' }}</td>
              <td>{{ label(meta?.audiences, item.audience) }}</td>
              <td>{{ categoryText(item) }}</td>
              <td>{{ label(meta?.copyright_statuses, item.copyright_status) }}</td>
              <td>{{ item.terms_accepted_at ? '已确认' : '未确认' }}</td>
              <td><NuxtLink :to="`/distribution/${item.id}`">查看详情</NuxtLink></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { distributionAPI } from '~/composables/useApi'

const route = useRoute()
const meta = ref(null)
const titles = ref([])
const douyinAccount = ref('')
const error = ref('')
const channel = computed(() => (route.query.channel === 'wechat' ? 'wechat' : 'douyin'))
const pageTitle = computed(() => (channel.value === 'wechat' ? '微信漫剧' : '抖音漫剧'))

function label(list, id) {
  return list?.find((item) => item.id === id)?.label || (id ? String(id) : '—')
}

function filmLabel(id) {
  return { empty: '未上传', uploaded: '已上传', approved: '审核通过', rejected: '审核不通过' }[id] || '—'
}

function platformLabel(item, platformId) {
  if (!item.platforms?.includes(platformId)) return '未选择'
  return label(meta.value?.platform_statuses, item.platform_status?.[platformId] || 'queued')
}

function categoryText(item) {
  const names = (item.categories || []).map((id) => label(meta.value?.categories, id)).filter(Boolean)
  return names.join('、') || '—'
}

async function load() {
  error.value = ''
  try {
    const [metaRes, titleRes, accountRes] = await Promise.all([
      distributionAPI.meta(),
      distributionAPI.titles(),
      distributionAPI.channelAccounts(),
    ])
    meta.value = metaRes
    titles.value = titleRes.items || []
    const account = (accountRes.items || []).find((item) => item.platform === 'douyin')
    douyinAccount.value = account?.account_name || ''
  } catch (err) {
    error.value = err?.message || '剧目加载失败'
  }
}

onMounted(load)
watch(channel, load)
</script>

<style scoped>
.dist-page { padding: 28px 20px 72px; color: var(--text-1); }
.dist-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-end; }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-table-wrap { overflow-x: auto; margin-top: 16px; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; white-space: nowrap; }
.dist-table small { display: block; color: var(--text-2); white-space: normal; }
</style>
