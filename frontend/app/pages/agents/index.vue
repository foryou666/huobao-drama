<template>
  <div class="ag-page">
    <header class="ag-head">
      <p>代理合作</p>
      <h1>预存一次，两个产品同时打折</h1>
      <p v-if="account">当前是{{ account.label }}。婚礼微电影和企业微短剧都按 {{ account.pay_percent / 10 }} 折，从积分余额扣。</p>
      <p v-else>一次预存同时开通婚礼微电影和企业微短剧。钱按 1 元 100 积分进余额，两个产品下单都按这一档折扣。已有更高档时，再付低档不会降级。</p>
    </header>
    <p v-if="error" class="ag-error">{{ error }}</p>
    <div class="ag-grid">
      <article v-for="tier in tiers" :key="tier.id" class="ag-card" :class="{ on: account?.tier_id === tier.id }">
        <strong>{{ tier.label }}</strong>
        <b>预存 {{ tier.deposit_yuan }} 元</b>
        <em>{{ tier.pay_percent / 10 }} 折</em>
        <small>到账 {{ (tier.deposit_yuan * 100).toLocaleString() }} 积分</small>
        <button type="button" :disabled="paying" @click="pay(tier)">{{ account?.tier_id === tier.id ? '已开通' : '预存这一档' }}</button>
      </article>
    </div>
    <section v-if="order" class="ag-pay">
      <p>请用微信扫码支付 {{ order.amount_yuan }} 元。支付成功后折扣立即生效。</p>
      <img v-if="qrUrl" :src="qrUrl" alt="微信支付二维码" />
      <button type="button" @click="poll">我已支付，查询</button>
      <p v-if="payNote">{{ payNote }}</p>
    </section>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import QRCode from 'qrcode'
import { toast } from 'vue-sonner'
import { api, paymentsAPI } from '~/composables/useApi'

const { isLoggedIn } = useAuth()

const tiers = ref([
  { id: 'agent_1000', label: '合作代理', deposit_yuan: 1000, pay_percent: 90 },
  { id: 'agent_3000', label: '城市代理', deposit_yuan: 3000, pay_percent: 80 },
  { id: 'agent_10000', label: '核心代理', deposit_yuan: 10000, pay_percent: 65 },
  { id: 'agent_20000', label: '总代', deposit_yuan: 20000, pay_percent: 50 },
])
const account = ref(null)
const error = ref('')
const paying = ref(false)
const order = ref(null)
const qrUrl = ref('')
const payNote = ref('')

async function load() {
  const meta = await api.get('/agents/meta')
  if (Array.isArray(meta?.tiers) && meta.tiers.length) tiers.value = meta.tiers
  if (!isLoggedIn.value) return
  try {
    const me = await api.get('/agents/me')
    account.value = me?.account || null
  } catch { /* 未登录时介绍页仍可看 */ }
}

async function pay(tier) {
  if (!isLoggedIn.value) {
    await navigateTo('/login')
    return
  }
  paying.value = true
  payNote.value = ''
  try {
    const created = await paymentsAPI.createWechatOrder({ package_id: tier.id })
    order.value = created
    qrUrl.value = created?.code_url ? await QRCode.toDataURL(created.code_url, { width: 240, margin: 1 }) : ''
  } catch (err) {
    toast.error(err?.message || '暂时无法发起支付')
  } finally {
    paying.value = false
  }
}

async function poll() {
  if (!order.value?.id) return
  try {
    const latest = await paymentsAPI.getOrder(order.value.id)
    order.value = latest
    if (latest?.status === 'paid') {
      payNote.value = '已到账，折扣已生效。'
      await load()
    } else {
      payNote.value = '还没查到支付结果，请稍后再查。'
    }
  } catch (err) {
    payNote.value = err?.message || '查询失败'
  }
}

onMounted(async () => {
  try {
    await load()
  } catch (err) {
    error.value = err?.message || '加载失败'
  }
})
</script>

<style scoped>
.ag-page { max-width: 960px; margin: 0 auto; padding: 28px 20px 72px; color: var(--text-1); }
.ag-head p { color: var(--text-2); }
.ag-head h1 { margin: 6px 0 8px; color: var(--text-0); font-size: 28px; }
.ag-error { color: #f87171; }
.ag-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 18px; }
.ag-card { display: grid; gap: 6px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.ag-card.on { border-color: var(--text-0); }
.ag-card strong, .ag-card b { color: var(--text-0); }
.ag-card b { font-size: 22px; }
.ag-card em { font-style: normal; color: var(--text-1); }
.ag-card small { color: var(--text-3); }
.ag-card button, .ag-pay button { justify-self: start; padding: 8px 14px; border: 0; border-radius: 999px; background: var(--text-0); color: var(--bg-base); cursor: pointer; }
.ag-pay { margin-top: 18px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.ag-pay img { display: block; width: 240px; height: 240px; margin: 12px 0; background: #fff; }
@media (max-width: 800px) { .ag-grid { grid-template-columns: 1fr 1fr; } }
</style>
