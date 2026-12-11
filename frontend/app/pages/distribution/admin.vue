<template>
  <DistributionDesk>
  <div class="dist-page">
    <header class="dist-head">
      <div>
        <NuxtLink to="/distribution" class="dist-back">返回全球发行</NuxtLink>
        <h1>发行审核台</h1>
        <p>这里改状态、回写各平台进度、录入月结，并处理提现。用户看到的就是这些结果。</p>
      </div>
    </header>
    <p v-if="error" class="dist-error">{{ error }}</p>

    <section class="dist-card">
      <div class="dist-head">
        <h2>剧目</h2>
        <select v-model="statusFilter" class="input">
          <option value="">全部状态</option>
          <option v-for="item in statuses" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
      </div>
      <table class="dist-table">
        <thead>
          <tr><th>剧目</th><th>投稿人</th><th>成片</th><th>状态</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="item in filtered" :key="item.id">
            <td>{{ item.title }}<small>{{ item.code }}</small></td>
            <td>{{ item.owner_name }}</td>
            <td>{{ item.counts.uploaded }}/{{ item.counts.total }}</td>
            <td>{{ statusName(item.status) }}</td>
            <td><button type="button" class="dist-link" @click="openTitle(item)">处理</button></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section v-if="current" class="dist-card">
      <h2>{{ current.title }} · {{ current.owner_name }}</h2>
      <div class="dist-grid">
        <label>总状态
          <select v-model="edit.status" class="input">
            <option v-for="item in statuses.filter((row) => row.id !== 'draft')" :key="item.id" :value="item.id">{{ item.label }}</option>
          </select>
        </label>
        <label>驳回原因
          <input v-model="edit.reject_reason" class="input" placeholder="驳回时必填，用户会按这个改" />
        </label>
      </div>
      <div class="dist-platforms">
        <label v-for="id in current.platforms" :key="id">
          {{ platformName(id) }}
          <select v-model="edit.platform_status[id]" class="input">
            <option v-for="item in platformStatuses" :key="item.id" :value="item.id">{{ item.label }}</option>
          </select>
        </label>
      </div>
      <button type="button" class="btn btn-primary" :disabled="saving" @click="saveTitle">保存剧目状态</button>
      <table class="dist-table">
        <thead>
          <tr><th>集</th><th>成片</th><th>审核</th><th>内容安全</th><th>版权</th><th>原因</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="episode in current.episodes" :key="episode.id">
            <td>第{{ episode.episode_number }}集</td>
            <td><a v-if="episode.video_url" :href="episode.video_url" target="_blank" rel="noopener">查看</a></td>
            <td>
              <select v-model="episode.status" class="input">
                <option v-for="item in episodeStatuses" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </td>
            <td>
              <select v-model="episode.safety_status" class="input">
                <option v-for="item in safetyStatuses" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </td>
            <td>
              <select v-model="episode.copyright_status" class="input">
                <option v-for="item in copyrightStatuses" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </td>
            <td><input v-model="episode.reject_reason" class="input" /></td>
            <td><button type="button" class="dist-link" @click="saveEpisode(episode)">保存</button></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="dist-card">
      <h2>录入收益</h2>
      <p class="dim">填写平台结算原额。系统按 70% 记入创作者可提现余额。</p>
      <form class="dist-grid" @submit.prevent="addRevenue">
        <select v-model="revenue.title_id" class="input" required>
          <option value="">选择剧目</option>
          <option v-for="item in titles" :key="item.id" :value="item.id">{{ item.title }} · {{ item.owner_name }}</option>
        </select>
        <select v-model="revenue.platform_id" class="input" required>
          <option value="">选择平台</option>
          <option v-for="item in platforms" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
        <input v-model="revenue.month" class="input" type="month" required />
        <input v-model="revenue.gross_yuan" class="input" inputmode="decimal" placeholder="平台结算金额（元）" required />
        <input v-model="revenue.note" class="input" maxlength="200" placeholder="备注，可选" />
        <button class="btn btn-primary" type="submit">入账</button>
      </form>
      <p v-if="revenueMsg" class="dim">{{ revenueMsg }}</p>
    </section>

    <section class="dist-card">
      <h2>提现处理</h2>
      <table class="dist-table">
        <thead>
          <tr><th>用户</th><th>金额</th><th>账户</th><th>状态</th><th>申请时间</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="item in withdrawals" :key="item.id">
            <td>{{ item.owner_name }}</td>
            <td>¥{{ yuan(item.amount_cents) }}</td>
            <td>{{ item.account ? `${item.account.bank_name} ${item.account.account_name} ${item.account.account_no}` : '—' }}</td>
            <td>{{ item.status }}</td>
            <td>{{ item.requested_at?.replace('T', ' ').slice(0, 16) }}</td>
            <td v-if="item.status === 'pending'">
              <button type="button" class="dist-link" @click="settle(item, 'paid')">已打款</button>
              <button type="button" class="dist-link" @click="settle(item, 'rejected')">驳回</button>
            </td>
            <td v-else>{{ item.reject_reason }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
  </DistributionDesk>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'

const titles = ref([])
const withdrawals = ref([])
const platforms = ref([])
const statuses = ref([])
const platformStatuses = ref([])
const episodeStatuses = ref([])
const safetyStatuses = ref([])
const copyrightStatuses = ref([])
const statusFilter = ref('')
const current = ref(null)
const edit = reactive({ status: 'submitted', reject_reason: '', platform_status: {} })
const revenue = reactive({ title_id: '', platform_id: '', month: '', gross_yuan: '', note: '' })
const error = ref('')
const revenueMsg = ref('')
const saving = ref(false)

const filtered = computed(() => titles.value.filter((item) => !statusFilter.value || item.status === statusFilter.value))

function yuan(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}
function statusName(id) {
  return statuses.value.find((item) => item.id === id)?.label || id
}
function platformName(id) {
  return platforms.value.find((item) => item.id === id)?.name || id
}

async function load() {
  const [meta, list, withdrawalRes] = await Promise.all([
    distributionAPI.meta(),
    distributionAPI.adminTitles(),
    distributionAPI.adminWithdrawals(),
  ])
  platforms.value = meta.platforms || []
  statuses.value = meta.title_statuses || []
  platformStatuses.value = meta.platform_statuses || []
  episodeStatuses.value = meta.episode_statuses || []
  safetyStatuses.value = meta.safety_statuses || []
  copyrightStatuses.value = meta.copyright_statuses || []
  titles.value = list.items || []
  withdrawals.value = withdrawalRes.items || []
  if (current.value) {
    current.value = titles.value.find((item) => item.id === current.value.id) || null
    if (current.value) openTitle(current.value)
  }
}

function openTitle(item) {
  current.value = item
  edit.status = item.status === 'draft' ? 'submitted' : item.status
  edit.reject_reason = item.reject_reason || ''
  edit.platform_status = { ...item.platform_status }
}

async function saveTitle() {
  if (!current.value) return
  saving.value = true
  error.value = ''
  try {
    await distributionAPI.adminUpdateTitle(current.value.id, {
      status: edit.status,
      reject_reason: edit.reject_reason,
      platform_status: edit.platform_status,
    })
    await load()
  } catch (err) {
    error.value = err?.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function saveEpisode(episode) {
  error.value = ''
  try {
    await distributionAPI.adminUpdateEpisode(current.value.id, episode.episode_number, {
      status: episode.status,
      safety_status: episode.safety_status,
      copyright_status: episode.copyright_status,
      reject_reason: episode.reject_reason,
    })
    await load()
  } catch (err) {
    error.value = err?.message || '分集保存失败'
  }
}

async function addRevenue() {
  revenueMsg.value = ''
  try {
    const res = await distributionAPI.adminAddRevenue({
      title_id: Number(revenue.title_id),
      platform_id: revenue.platform_id,
      month: revenue.month,
      gross_yuan: revenue.gross_yuan,
      note: revenue.note,
    })
    revenueMsg.value = `已入账。创作者收益 ¥${yuan(res.creator_cents)}`
    revenue.gross_yuan = ''
    revenue.note = ''
  } catch (err) {
    revenueMsg.value = err?.message || '入账失败'
  }
}

async function settle(item, status) {
  const rejectReason = status === 'rejected' ? window.prompt('驳回原因') : ''
  if (status === 'rejected' && !rejectReason) return
  try {
    await distributionAPI.adminUpdateWithdrawal(item.id, { status, reject_reason: rejectReason || '' })
    await load()
  } catch (err) {
    error.value = err?.message || '处理失败'
  }
}

onMounted(async () => {
  try {
    await load()
  } catch (err) {
    error.value = err?.message || '审核台加载失败'
  }
})
</script>

<style scoped>
/* layout .content 限高且 overflow:hidden，页面根节点必须自己滚 */
.dist-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 1100px;
  margin: 0 auto;
  padding: 28px 20px 80px;
  color: var(--text-1);
}
.dist-back { color: var(--accent-text); font-size: 13px; }
h1 { margin: 8px 0; color: var(--text-0); }
header p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { margin-top: 14px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { margin: 0; font-size: 16px; color: var(--text-0); }
.dist-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.dist-grid, .dist-platforms { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 12px 0; }
.dist-platforms { grid-template-columns: repeat(3, 1fr); }
.dist-card label { display: grid; gap: 4px; font-size: 13px; color: var(--text-2); }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.dist-table small { display: block; color: var(--text-2); }
.dist-link { border: 0; background: transparent; color: var(--accent-text); cursor: pointer; margin-right: 8px; }
.dist-grid .input { width: 100%; }
@media (max-width: 800px) {
  .dist-grid, .dist-platforms { grid-template-columns: 1fr; }
}
</style>
