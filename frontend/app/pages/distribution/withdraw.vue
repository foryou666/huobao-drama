<template>
  <DistributionDesk>
  <div class="dist-page">
    <header>
      <NuxtLink to="/distribution" class="dist-back">返回全球发行</NuxtLink>
      <h1>提现管理</h1>
      <p>满 100 元，周一至周六可申请。企业打款前需开 6% 增值税专用发票，个人由平台代扣代缴。</p>
    </header>
    <p v-if="error" class="dist-error">{{ error }}</p>
    <section class="dist-stats">
      <article><span>可提现</span><strong>¥{{ yuan(wallet.available_cents) }}</strong></article>
      <article><span>已提现</span><strong>¥{{ yuan(wallet.paid_cents) }}</strong></article>
      <article><span>申请中</span><strong>¥{{ yuan(wallet.locked_cents) }}</strong></article>
      <article>
        <span>今日</span>
        <strong :class="{ open: wallet.open_today }">{{ wallet.open_today ? '开放申请' : '周日暂停' }}</strong>
      </article>
    </section>
    <p class="dim">近期开放：{{ (wallet.upcoming_dates || []).join('、') }}</p>
    <p v-if="wallet.order_cents" class="dim">累计入账：全球发行 ¥{{ yuan(wallet.distribution_cents) }} · 接单大厅 ¥{{ yuan(wallet.order_cents) }}</p>

    <section class="dist-grid">
      <form class="dist-card" @submit.prevent="addAccount">
        <h2>收款账户</h2>
        <label>开户银行<input v-model="bankName" class="input" maxlength="40" placeholder="例如：招商银行" /></label>
        <label>开户名<input v-model="accountName" class="input" maxlength="40" /></label>
        <label>银行卡号<input v-model="accountNo" class="input" inputmode="numeric" maxlength="30" /></label>
        <button class="btn" type="submit" :disabled="savingAccount">添加银行卡</button>
        <ul class="dist-accounts">
          <li v-for="item in accounts" :key="item.id">
            <span>{{ item.bank_name }} · {{ item.account_name }} · {{ item.account_no }}</span>
            <button type="button" @click="removeAccount(item.id)">删除</button>
          </li>
        </ul>
      </form>

      <form class="dist-card" @submit.prevent="submitWithdraw">
        <h2>发起提现</h2>
        <label>
          收款卡
          <select v-model="accountId" class="input">
            <option value="">请选择</option>
            <option v-for="item in accounts" :key="item.id" :value="item.id">
              {{ item.bank_name }} {{ item.account_no }}
            </option>
          </select>
        </label>
        <label>金额（元）<input v-model="amount" class="input" inputmode="decimal" placeholder="不少于 100" /></label>
        <button class="btn btn-primary" type="submit" :disabled="submitting || !wallet.open_today">提交申请</button>
        <p v-if="message" class="dim">{{ message }}</p>
      </form>
    </section>

    <section class="dist-card">
      <h2>提现记录</h2>
      <p v-if="!withdrawals.length" class="dim">还没有提现记录。</p>
      <table v-else class="dist-table">
        <thead>
          <tr><th>申请时间</th><th>金额</th><th>账户</th><th>状态</th><th>处理时间</th></tr>
        </thead>
        <tbody>
          <tr v-for="item in withdrawals" :key="item.id">
            <td>{{ formatTime(item.requested_at) }}</td>
            <td>¥{{ yuan(item.amount_cents) }}</td>
            <td>{{ item.account ? `${item.account.bank_name} ${item.account.account_no}` : '—' }}</td>
            <td>{{ withdrawLabel(item) }}</td>
            <td>{{ item.processed_at ? formatTime(item.processed_at) : '—' }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
  </DistributionDesk>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'

const wallet = ref({ available_cents: 0, paid_cents: 0, locked_cents: 0, open_today: false, upcoming_dates: [] })
const accounts = ref([])
const withdrawals = ref([])
const bankName = ref('')
const accountName = ref('')
const accountNo = ref('')
const accountId = ref('')
const amount = ref('')
const error = ref('')
const message = ref('')
const savingAccount = ref(false)
const submitting = ref(false)

function yuan(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}
function formatTime(value) {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 16)
}
function withdrawLabel(item) {
  if (item.status === 'paid') return '已打款'
  if (item.status === 'rejected') return `已驳回 ${item.reject_reason || ''}`
  return '处理中'
}

async function refresh() {
  const [walletRes, accountRes, withdrawalRes] = await Promise.all([
    distributionAPI.wallet(),
    distributionAPI.accounts(),
    distributionAPI.withdrawals(),
  ])
  wallet.value = walletRes
  accounts.value = accountRes.items || []
  withdrawals.value = withdrawalRes.items || []
  if (!accountId.value && accounts.value[0]) accountId.value = accounts.value[0].id
}

async function addAccount() {
  savingAccount.value = true
  message.value = ''
  try {
    await distributionAPI.addAccount({
      bank_name: bankName.value,
      account_name: accountName.value,
      account_no: accountNo.value,
    })
    bankName.value = ''
    accountName.value = ''
    accountNo.value = ''
    await refresh()
  } catch (err) {
    message.value = err?.message || '添加失败'
  } finally {
    savingAccount.value = false
  }
}

async function removeAccount(id) {
  message.value = ''
  try {
    await distributionAPI.removeAccount(id)
    if (accountId.value === id) accountId.value = ''
    await refresh()
  } catch (err) {
    message.value = err?.message || '删除失败'
  }
}

async function submitWithdraw() {
  submitting.value = true
  message.value = ''
  try {
    await distributionAPI.withdraw({ account_id: Number(accountId.value), amount_yuan: amount.value })
    amount.value = ''
    message.value = '已提交。全球发行核对后打款，记录会出现在下面。'
    await refresh()
  } catch (err) {
    message.value = err?.message || '提现失败'
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  try {
    await refresh()
  } catch (err) {
    error.value = err?.message || '提现页加载失败'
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
  max-width: 980px;
  margin: 0 auto;
  padding: 28px 20px 72px;
  color: var(--text-1);
}
.dist-back { color: var(--accent-text); font-size: 13px; }
h1 { margin: 8px 0; color: var(--text-0); }
header p { margin: 0; color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; }
.dist-stats article { padding: 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-1); }
.dist-stats span { display: block; color: var(--text-2); font-size: 13px; }
.dist-stats strong { color: var(--text-0); font-size: 20px; }
.dist-stats .open { color: #34d399; }
.dist-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 16px 0; }
.dist-card { padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { margin: 0 0 12px; font-size: 16px; color: var(--text-0); }
.dist-card label { display: grid; gap: 4px; margin-bottom: 8px; font-size: 13px; color: var(--text-2); }
.dist-accounts { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 8px; }
.dist-accounts li { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
.dist-accounts button { border: 0; background: transparent; color: var(--text-2); cursor: pointer; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; }
@media (max-width: 800px) {
  .dist-stats, .dist-grid { grid-template-columns: 1fr; }
}
</style>
