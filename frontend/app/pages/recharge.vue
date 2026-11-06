<template>
  <div class="recharge-page" :class="{ 'is-membership': productTab === 'membership' }">
    <div class="recharge-card card">
      <div class="recharge-head">
        <h1 class="recharge-title">{{ productTab === 'membership' ? (membershipPage.hero_title || '开通会员') : '积分充值' }}</h1>
        <p class="dim">{{ productTab === 'membership' ? (membershipPage.hero_subtitle || '') : paySubtitle }}</p>
        <p v-if="balance != null" class="recharge-balance">当前余额：<strong>{{ balance }}</strong> 积分</p>
      </div>

      <div v-if="productTab === 'credits'" class="recharge-notice">
        <p><strong>充值前请注意：</strong></p>
        <ul>
          <li>积分有效期为 <strong>30 天</strong>（自充值到账之日起计算），逾期未使用自动失效，不予延期或退款。</li>
          <li>积分仅限本平台使用，不兑换现金、不可转让；充值成功后原则上不支持退款。</li>
          <li>支付即表示您已阅读并同意
            <NuxtLink to="/recharge-agreement" target="_blank" rel="noopener">《积分充值与支付协议》</NuxtLink>。
          </li>
        </ul>
      </div>

      <div v-if="configLoading" class="dim recharge-empty">加载中…</div>
      <div v-else-if="!rechargeReady" class="recharge-warn">
        <p>支付功能尚未配置完成。</p>
      </div>

      <template v-else>
        <div v-if="!activeOrder && showMembership" class="product-tabs">
          <button
            type="button"
            class="pay-method-tab"
            :class="{ active: productTab === 'credits' }"
            @click="switchProductTab('credits')"
          >
            积分充值
          </button>
          <button
            type="button"
            class="pay-method-tab"
            :class="{ active: productTab === 'membership' }"
            @click="switchProductTab('membership')"
          >
            {{ membershipPage.tab_label || '开通会员' }}
          </button>
        </div>

        <div v-if="!activeOrder && productTab === 'membership'" class="membership-hero">
          <p class="membership-promo-banner">{{ membershipPage.hero_promo }}</p>
          <p class="membership-status" v-if="membershipInfo">
            <template v-if="membershipInfo.is_member">
              当前会员：<strong>{{ membershipInfo.tier_label || '会员' }}</strong>
              · 有效至 {{ formatMembershipDate(membershipInfo.expires_at) }}
              · 视频实付约 {{ formatMultiplier(membershipInfo.effective_multiplier) }}
            </template>
            <template v-else>当前未开通会员</template>
          </p>
          <p v-if="membershipInfo?.promo?.active" class="membership-promo-on">
            限时特惠进行中：会员消耗约 {{ formatMultiplier(membershipInfo.promo.multiplier) }}
            <template v-if="membershipInfo.promo.ends_at">
              · 截止 {{ formatMembershipDate(membershipInfo.promo.ends_at) }}
            </template>
          </p>
        </div>

        <div v-if="!activeOrder && payMethods.length > 1" class="pay-method-tabs">
          <button
            v-for="item in payMethods"
            :key="item.id"
            type="button"
            class="pay-method-tab"
            :class="{ active: payMethod === item.id }"
            @click="payMethod = item.id"
          >
            {{ item.label }}
          </button>
        </div>

        <!-- 积分充值档位 -->
        <div v-if="!activeOrder && productTab === 'credits'" class="package-grid">
          <button
            v-for="item in packages"
            :key="item.id"
            type="button"
            class="package-item"
            :class="{ active: selectedId === item.id }"
            @click="selectedId = item.id"
          >
            <div class="package-yuan">{{ item.label }}</div>
            <div class="package-credits">{{ item.credits }} 积分</div>
            <div v-if="item.bonus_label" class="package-bonus">{{ item.bonus_label }}</div>
          </button>
        </div>

        <!-- 开通会员 · 套餐卡 -->
        <div v-if="!activeOrder && productTab === 'membership'" class="member-card-grid">
          <button
            v-for="item in membershipPackages"
            :key="item.id"
            type="button"
            class="member-card"
            :class="{ active: selectedId === item.id, [`tier-${item.tier}`]: true }"
            @click="selectedId = item.id"
          >
            <div class="member-card-top">
              <div class="member-card-title">{{ item.label || item.tier_label }}</div>
              <span v-if="item.promo_tag || item.badge" class="member-card-tag">{{ item.promo_tag || item.badge }}</span>
            </div>
            <p v-if="item.highlight" class="member-card-highlight">{{ item.highlight }}</p>
            <div class="member-card-price">
              <span class="member-card-currency">¥</span>
              <span class="member-card-amount">{{ formatYuan(item.yuan) }}</span>
              <span class="member-card-period">每年</span>
              <span v-if="item.list_yuan" class="member-card-list">¥{{ formatYuan(item.list_yuan) }}</span>
            </div>
            <p class="member-card-price-note">{{ item.price_note }}</p>
            <p class="member-card-credits">{{ formatMonthlyCredits(item.monthly_credits) }} 积分每月</p>
            <p v-if="item.bonus_note" class="member-card-bonus">{{ item.bonus_note }}</p>
            <ul v-if="item.perks?.length" class="member-card-perks">
              <li v-for="(perk, idx) in item.perks.slice(0, 6)" :key="idx">{{ perk }}</li>
              <li v-if="item.perks.length > 6" class="dim">…等 {{ item.perks.length }} 项权益</li>
            </ul>
          </button>
        </div>

        <div v-if="!activeOrder && productTab === 'membership' && membershipPage.rules?.length" class="membership-rules">
          <p class="membership-rules-title">{{ membershipPage.rules_title || '购买说明' }}</p>
          <ol>
            <li v-for="(rule, idx) in membershipPage.rules" :key="idx">{{ rule }}</li>
          </ol>
        </div>

        <div v-if="!activeOrder" class="recharge-actions">
          <button
            type="button"
            class="btn pay-submit-btn"
            :class="payMethod === 'wechat' ? 'btn-wechat' : 'btn-primary'"
            :disabled="!selectedId || paying"
            @click="createOrder"
          >
            {{ paying ? '创建订单中…' : membershipPayLabel }}
          </button>
          <p v-if="orderStatusText && !activeOrder" class="pay-status is-error">{{ orderStatusText }}</p>
        </div>

        <div v-else class="pay-panel">
          <template v-if="activeOrder.provider === 'alipay'">
            <p class="pay-summary">
              正在确认支付宝支付结果
              <strong>{{ activeOrder.amount_yuan }} 元</strong>
              <template v-if="activeOrder.package_kind === 'channel10_membership'">（开通会员）</template>
              <template v-else-if="activeOrder.credits">（到账 <strong>{{ activeOrder.credits }}</strong> 积分）</template>
            </p>
            <p class="dim pay-hint">支付完成后会自动刷新；若长时间未到账可点击下方按钮查询。</p>
          </template>
          <template v-else>
            <p class="pay-summary">
              请使用微信扫描下方二维码支付
              <strong>{{ activeOrder.amount_yuan }} 元</strong>
              <template v-if="activeOrder.package_kind === 'channel10_membership'">（开通会员）</template>
              <template v-else-if="activeOrder.credits">（到账 <strong>{{ activeOrder.credits }}</strong> 积分）</template>
            </p>
            <div class="qr-wrap">
              <img v-if="qrDataUrl" :src="qrDataUrl" alt="支付二维码" class="qr-image" />
            </div>
            <p class="dim pay-hint">支付完成后页面将自动刷新；若长时间未到账可点击下方按钮查询。</p>
          </template>
          <div class="recharge-actions">
            <button type="button" class="btn btn-ghost" :disabled="polling" @click="pollOrder">
              {{ polling ? '查询中…' : '我已支付，查询状态' }}
            </button>
            <button type="button" class="btn btn-ghost" @click="resetOrder">重新选择套餐</button>
          </div>
          <p v-if="orderStatusText" class="pay-status" :class="orderStatusClass">{{ orderStatusText }}</p>
        </div>
      </template>
    </div>

    <p v-if="rechargeReady && !configLoading" class="recharge-agreement">
      <template v-if="productTab === 'membership'">连续包年可随时取消 · </template>
      <template v-else>积分有效期 30 天 · </template>
      支付即表示您已阅读并同意
      <NuxtLink to="/recharge-agreement" target="_blank" rel="noopener">《积分充值与支付协议》</NuxtLink>
    </p>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import QRCode from 'qrcode'
import { paymentsAPI, creditsAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'

const router = useRouter()
const route = useRoute()

const { refreshBalance, user } = useAuth()

const configLoading = ref(true)
const wechatEnabled = ref(false)
const alipayEnabled = ref(false)
const packages = ref([])
const membershipPackages = ref([])
const membershipInfo = ref(null)
const membershipPage = ref({
  tab_label: '开通会员',
  hero_title: '开通会员',
  hero_subtitle: '',
  hero_promo: '',
  rules_title: '购买说明',
  rules: [],
})
const rechargeTier = ref('standard')
const showMembership = computed(() => rechargeTier.value !== 'special_invite')
const productTab = ref('credits')
const creditsPerYuan = ref(10)
const selectedId = ref('')
const payMethod = ref('wechat')
const paying = ref(false)
const polling = ref(false)
const activeOrder = ref(null)
const qrDataUrl = ref('')
const balance = ref(null)
const orderStatusText = ref('')
let pollTimer = null
let redirectTimer = null

const payMethods = computed(() => {
  const items = []
  if (wechatEnabled.value) items.push({ id: 'wechat', label: '微信支付' })
  if (alipayEnabled.value) items.push({ id: 'alipay', label: '支付宝' })
  return items
})

const rechargeReady = computed(() => payMethods.value.length > 0)

const paySubtitle = computed(() => {
  const parts = [`1 元 = ${creditsPerYuan.value || 10} 积分`]
  if (wechatEnabled.value && alipayEnabled.value) parts.push('微信扫码 / 支付宝网页支付')
  else if (wechatEnabled.value) parts.push('微信扫码支付')
  else if (alipayEnabled.value) parts.push('支付宝网页支付')
  return parts.join(' · ')
})

const membershipPayLabel = computed(() => {
  if (productTab.value === 'membership') {
    if (payMethod.value === 'alipay') return '开通会员 · 跳转支付宝'
    return '开通会员 · 微信扫码支付'
  }
  if (payMethod.value === 'alipay') return '跳转支付宝支付'
  return '微信扫码支付'
})

const orderStatusClass = computed(() => {
  const status = activeOrder.value?.status
  if (status === 'paid') return 'is-success'
  if (status === 'failed' || status === 'closed') return 'is-error'
  return ''
})

function formatMembershipDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString('zh-CN', { hour12: false })
}

function formatMultiplier(raw) {
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return '全价'
  if (n >= 1) return '全价'
  const zhe = Math.round(n * 100) / 10
  return `${zhe % 1 === 0 ? Math.round(zhe) : zhe}折`
}

function formatMonthlyCredits(n) {
  const v = Number(n) || 0
  if (v >= 1000) {
    const k = v / 1000
    return Number.isInteger(k) ? `${k}K` : `${Math.round(k * 10) / 10}K`
  }
  return String(v)
}

/** 价格数字强制字符串，避免偶发空渲染 */
function formatYuan(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)
}

async function loadMembership() {
  try {
    const res = await paymentsAPI.channel10Membership()
    membershipPackages.value = (res?.items || []).map((item) => ({
      ...item,
      kind: 'channel10_membership',
    }))
    membershipInfo.value = res?.membership || null
    if (res?.page) membershipPage.value = { ...membershipPage.value, ...res.page }
  } catch {
    membershipPackages.value = []
    membershipInfo.value = null
  }
}

function switchProductTab(tab) {
  productTab.value = tab
  const list = tab === 'membership' ? membershipPackages.value : packages.value
  selectedId.value = list[0]?.id || ''
}

async function loadConfig() {
  configLoading.value = true
  try {
    const [cfg, pkgRes, balRes] = await Promise.all([
      paymentsAPI.config(),
      paymentsAPI.packages(),
      creditsAPI.balance(),
    ])
    wechatEnabled.value = !!cfg?.wechat_enabled
    alipayEnabled.value = !!cfg?.alipay_enabled
    packages.value = (pkgRes?.items || []).map((item) => ({ ...item, kind: item.kind || 'recharge' }))
    rechargeTier.value = pkgRes?.recharge_tier === 'special_invite' ? 'special_invite' : 'standard'
    if (rechargeTier.value === 'special_invite') productTab.value = 'credits'
    creditsPerYuan.value = Number(pkgRes?.credits_per_yuan) > 0 ? Number(pkgRes.credits_per_yuan) : 10
    balance.value = balRes?.balance ?? user.value?.credits_balance ?? null
    if (rechargeTier.value !== 'special_invite') await loadMembership()
    if (!selectedId.value && packages.value.length) {
      selectedId.value = packages.value[0].id
    }
    payMethod.value = wechatEnabled.value ? 'wechat' : (alipayEnabled.value ? 'alipay' : 'wechat')
  } finally {
    configLoading.value = false
  }
}

async function buildWechatQrDataUrl(codeUrl) {
  return QRCode.toDataURL(String(codeUrl || '').trim(), {
    width: 260,
    margin: 1,
    errorCorrectionLevel: 'M',
  })
}

async function createOrder() {
  if (!selectedId.value) return
  paying.value = true
  orderStatusText.value = ''
  try {
    if (payMethod.value === 'alipay') {
      const order = await paymentsAPI.createAlipayOrder({ package_id: selectedId.value })
      if (!order?.code_url) throw new Error('未获取到支付宝支付链接')
      window.location.href = order.code_url
      return
    }
    const order = await paymentsAPI.createWechatOrder({ package_id: selectedId.value })
    if (!order?.code_url) throw new Error('未获取到支付二维码')
    qrDataUrl.value = await buildWechatQrDataUrl(order.code_url)
    activeOrder.value = order
    startPolling()
  } catch (err) {
    orderStatusText.value = err?.message || '创建订单失败'
  } finally {
    paying.value = false
  }
}

async function pollOrder() {
  if (!activeOrder.value?.id) return
  polling.value = true
  try {
    const next = await paymentsAPI.getOrder(activeOrder.value.id)
    activeOrder.value = next
    if (next.status === 'paid') {
      orderStatusText.value = next.package_kind === 'channel10_membership'
        ? '支付成功，会员已开通…'
        : '支付成功，积分已到账，即将跳转到积分明细…'
      await refreshBalance()
      const balRes = await creditsAPI.balance()
      balance.value = balRes?.balance ?? balance.value
      await loadMembership()
      stopPolling()
      scheduleRedirectToRecords()
    } else if (next.status === 'closed' || next.status === 'failed') {
      orderStatusText.value = next.error_msg || '订单已关闭，请重新下单'
      stopPolling()
    } else {
      orderStatusText.value = activeOrder.value?.provider === 'alipay'
        ? '尚未检测到支付，请完成支付宝付款后重试'
        : '尚未检测到支付，请完成扫码后重试'
    }
  } catch (err) {
    orderStatusText.value = err?.message || '查询失败'
  } finally {
    polling.value = false
  }
}

function startPolling() {
  stopPolling()
  pollTimer = setInterval(() => {
    void pollOrder()
  }, 4000)
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function scheduleRedirectToRecords() {
  if (redirectTimer) clearTimeout(redirectTimer)
  redirectTimer = setTimeout(() => {
    void router.push('/activity?tab=credits&recharge=success')
  }, 1500)
}

function resetOrder() {
  if (redirectTimer) {
    clearTimeout(redirectTimer)
    redirectTimer = null
  }
  stopPolling()
  activeOrder.value = null
  qrDataUrl.value = ''
  orderStatusText.value = ''
  if (route.query.order_id) {
    void router.replace({ path: '/recharge' })
  }
}

async function resumeOrderFromQuery() {
  const raw = route.query.order_id
  const orderId = Number(Array.isArray(raw) ? raw[0] : raw)
  if (!Number.isFinite(orderId) || orderId <= 0) return

  try {
    const next = await paymentsAPI.getOrder(orderId)
    activeOrder.value = next
    if (next.status === 'paid') {
      orderStatusText.value = '支付成功，积分已到账，即将跳转到积分明细…'
      await refreshBalance()
      const balRes = await creditsAPI.balance()
      balance.value = balRes?.balance ?? balance.value
      scheduleRedirectToRecords()
      return
    }
    if (next.status === 'closed' || next.status === 'failed') {
      orderStatusText.value = next.error_msg || '订单已关闭，请重新下单'
      return
    }
    orderStatusText.value = '正在确认支付宝支付结果…'
    startPolling()
  } catch (err) {
    orderStatusText.value = err?.message || '加载订单失败'
  }
}

onMounted(() => {
  void loadConfig().then(() => resumeOrderFromQuery())
})

onBeforeUnmount(() => {
  stopPolling()
  if (redirectTimer) {
    clearTimeout(redirectTimer)
    redirectTimer = null
  }
})
</script>

<style scoped>
/* layout .content > * 限高 overflow:hidden，本页根节点自己滚 */
.recharge-page {
  flex: 1 1 auto !important;
  flex-direction: column;
  min-height: 0 !important;
  max-height: 100% !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 24px 16px 96px;
}
.recharge-page.is-membership {
  max-width: min(1280px, 100%);
  padding-left: 12px;
  padding-right: 12px;
}
/* 避免子项被 flex 压扁导致「看起来不能滚」 */
.recharge-page > * {
  flex-shrink: 0;
}
.recharge-card {
  padding: 24px;
  overflow: visible;
  width: 100%;
  box-sizing: border-box;
}
.recharge-title { margin: 0 0 8px; font-size: 22px; }
.recharge-balance { margin-top: 12px; }
.recharge-notice {
  margin-top: 16px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border));
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 10%, var(--bg-1));
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-0);
}
.recharge-notice p { margin: 0 0 6px; }
.recharge-notice ul {
  margin: 0;
  padding-left: 1.2em;
}
.recharge-notice li + li { margin-top: 4px; }
.recharge-notice a {
  color: var(--accent-text);
  text-decoration: none;
}
.recharge-notice a:hover { text-decoration: underline; }
.recharge-empty, .recharge-warn { padding: 24px 0; }
.product-tabs {
  display: flex;
  gap: 8px;
  margin-top: 18px;
}
.membership-hero {
  margin-top: 14px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-1);
  font-size: 13px;
  line-height: 1.55;
}
.membership-promo-banner {
  margin: 0 0 8px;
  font-weight: 600;
  color: var(--accent-text);
}
.membership-status { margin: 0; color: var(--text-1); }
.membership-promo-on {
  margin: 8px 0 0;
  color: var(--accent-text);
  font-weight: 600;
}
.member-card-grid {
  display: grid !important;
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 12px;
  margin-top: 18px;
  align-items: stretch;
  width: 100%;
}
.member-card {
  border: 1px solid var(--border);
  background: var(--bg-1);
  border-radius: 14px;
  padding: 14px;
  text-align: left;
  cursor: pointer;
  color: var(--text-0);
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.member-card.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.member-card.tier-advanced.active,
.member-card.tier-super.active {
  border-color: #e6a23c;
  box-shadow: 0 0 0 1px #e6a23c;
}
.member-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.member-card-title {
  font-size: 16px;
  font-weight: 700;
}
.member-card-tag {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: color-mix(in srgb, #e6a23c 22%, transparent);
  color: #c48a1a;
}
.member-card-highlight {
  margin: 8px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-text);
  line-height: 1.35;
  min-height: 2.7em;
}
.member-card-price {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 4px;
  color: var(--text-0);
}
/*
 * 价格大数字：勿用 font-weight:800。
 * 站点只加载了 DM Sans ≤700，800 会触发偶发「白字空白 / 刷新才出现」。
 * 价格走系统字体，绕开 Google Fonts 加载与假字重合成。
 */
.member-card-currency,
.member-card-amount {
  color: var(--text-0);
  -webkit-text-fill-color: var(--text-0);
  opacity: 1;
  visibility: visible;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-variant-numeric: tabular-nums;
  font-synthesis: none;
}
.member-card-currency { font-size: 14px; font-weight: 700; }
.member-card-amount {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.02em;
}
.member-card-period { margin-left: 2px; font-size: 12px; color: var(--text-1); }
.member-card-list {
  margin-left: 4px;
  font-size: 12px;
  color: var(--text-1);
  text-decoration: line-through;
}
.member-card-price-note {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--text-1);
  line-height: 1.4;
  min-height: 2.8em;
}
.member-card-credits {
  margin: 8px 0 0;
  font-size: 14px;
  font-weight: 700;
}
.member-card-bonus {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--text-1);
  line-height: 1.4;
  min-height: 3.2em;
}
.member-card-perks {
  margin: 10px 0 0;
  padding-left: 1.05em;
  font-size: 11px;
  color: var(--text-1);
  line-height: 1.45;
  flex: 1;
}
.member-card-perks li + li { margin-top: 2px; }
.membership-rules {
  margin-top: 18px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-1);
  font-size: 12px;
  color: var(--text-1);
  line-height: 1.55;
}
.membership-rules-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-0);
}
.membership-rules ol {
  margin: 0;
  padding-left: 1.2em;
}
.membership-rules li + li { margin-top: 4px; }
.pay-method-tabs {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}
.pay-method-tab {
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-0);
  border-radius: 999px;
  padding: 8px 14px;
  cursor: pointer;
}
.pay-method-tab.active {
  border-color: var(--accent);
  background: var(--accent-bg);
  color: var(--accent-text);
}
.package-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
}
.package-item {
  border: 1px solid var(--border);
  background: var(--bg-1);
  border-radius: 12px;
  padding: 16px;
  text-align: left;
  cursor: pointer;
}
.package-item.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.package-yuan { font-size: 18px; font-weight: 700; }
.package-credits { margin-top: 6px; color: var(--accent-text); font-weight: 600; }
.package-bonus { margin-top: 4px; font-size: 12px; color: var(--text-1); }
.recharge-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 20px;
  margin-bottom: 8px;
}
.pay-panel { margin-top: 20px; text-align: center; }
.pay-summary { margin-bottom: 16px; }
.qr-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 260px;
  min-width: 260px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  padding: 12px;
}
.qr-image { width: 260px; height: 260px; }
.pay-hint { margin-top: 12px; font-size: 13px; }
.pay-status { margin-top: 12px; }
.pay-status.is-success { color: #66bb6a; }
.pay-status.is-error { color: #ef5350; }
.pay-submit-btn {
  min-width: 160px;
  font-weight: 600;
}
.btn-wechat {
  background: #07c160;
  border: 1px solid #07c160;
  color: #fff;
}
.btn-wechat:hover:not(:disabled) {
  background: #06ad56;
  border-color: #06ad56;
}
.btn-wechat:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.recharge-agreement {
  margin-top: 16px;
  text-align: center;
  font-size: 13px;
  color: var(--text-1);
}
.recharge-agreement a {
  color: var(--accent-text);
  text-decoration: none;
}
.recharge-agreement a:hover {
  text-decoration: underline;
}
@media (max-width: 1100px) {
  /* 窄屏：横向一排可左右滑 */
  .member-card-grid {
    display: flex;
    flex-wrap: nowrap;
    gap: 12px;
    overflow-x: auto;
    overflow-y: hidden;
    padding-bottom: 8px;
    -webkit-overflow-scrolling: touch;
    scroll-snap-type: x mandatory;
  }
  .member-card {
    flex: 0 0 min(280px, 78vw);
    scroll-snap-align: start;
  }
}
@media (max-width: 560px) {
  .package-grid { grid-template-columns: 1fr; }
}
</style>
