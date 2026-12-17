<template>
  <div class="recharge-page" :class="{ 'is-membership': productTab === 'membership', 'has-d11': productTab === 'double11' }">
    <div class="recharge-card card">
      <div class="recharge-head">
        <h1 class="recharge-title">{{ pageTitle }}</h1>
        <p class="dim">{{ pageSubtitle }}</p>
        <p v-if="balance != null" class="recharge-balance">当前余额：<strong>{{ balance }}</strong> 积分</p>
      </div>

      <div v-if="productTab === 'credits' || productTab === 'double11'" class="recharge-notice">
        <p><strong>充值前请注意：</strong></p>
        <ul>
          <li v-if="customRechargeMode">
            当前账号为管理员指定充值档，仅可选择页面展示的金额。
          </li>
          <li v-if="productTab === 'double11'">
            积分超市积分有效期以套餐标注为准（当前为 <strong>90 / 180 天</strong>，自充值到账之日起计算），逾期未使用自动失效，不予延期或退款。
          </li>
          <li v-else>
            积分有效期为 <strong>90 天</strong>（自充值到账之日起计算），逾期未使用自动失效，不予延期或退款。
          </li>
          <li v-if="productTab === 'double11'">
            每个套餐每位用户仅可购买 <strong>1 次</strong>；已购买档位将显示「已购买过」，不可再次下单。
          </li>
          <li v-if="productTab === 'double11'">
            会员门槛按套餐标注（基础 / 标准 / 高级 / 超级）；未达门槛将显示「会员专享」，不可下单。
          </li>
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
        <div v-if="!activeOrder && showProductTabs" class="product-tabs">
          <button
            type="button"
            class="pay-method-tab"
            :class="{ active: productTab === 'credits' }"
            @click="switchProductTab('credits')"
          >
            积分充值
          </button>
          <button
            v-if="showMembership"
            type="button"
            class="pay-method-tab"
            :class="{ active: productTab === 'membership' }"
            @click="switchProductTab('membership')"
          >
            {{ membershipPage.tab_label || '开通会员' }}
          </button>
          <button
            v-if="double11Enabled"
            type="button"
            class="pay-method-tab d11-tab"
            :class="{ active: productTab === 'double11' }"
            @click="switchProductTab('double11')"
          >
            {{ double11Meta.title || '积分超市' }}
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

        <!-- 默认微信扫码，不展示支付方式切换 -->

        <!-- 双11积分专区 -->
        <div v-if="!activeOrder && productTab === 'double11' && double11Enabled" class="d11-zone">
          <div class="d11-hero">
            <h2 class="d11-headline">{{ double11Meta.headline || '🔥 本周超值推荐 🔥' }}</h2>
            <p class="d11-tagline">{{ double11Meta.tagline || '精选热门补给组合，适合项目冲刺时快速补量' }}</p>
            <div v-if="double11Countdown.show" class="d11-countdown" aria-live="polite">
              <div class="d11-cd-unit">
                <span class="d11-cd-num">{{ double11Countdown.days }}</span>
                <span class="d11-cd-label">天</span>
              </div>
              <span class="d11-cd-sep">:</span>
              <div class="d11-cd-unit">
                <span class="d11-cd-num">{{ double11Countdown.hours }}</span>
                <span class="d11-cd-label">小时</span>
              </div>
              <span class="d11-cd-sep">:</span>
              <div class="d11-cd-unit">
                <span class="d11-cd-num">{{ double11Countdown.minutes }}</span>
                <span class="d11-cd-label">分钟</span>
              </div>
              <span class="d11-cd-sep">:</span>
              <div class="d11-cd-unit">
                <span class="d11-cd-num">{{ double11Countdown.seconds }}</span>
                <span class="d11-cd-label">秒</span>
              </div>
            </div>
            <p class="d11-rules">
              精选热门补给组合 · 有效期见套餐 · 每档限购 1 次 · {{ double11Meta.member_exclusive_label || '基础会员及以上专享' }}
              <template v-if="double11EndsLabel"> · 截止 {{ double11EndsLabel }}</template>
            </p>
          </div>
          <div v-if="!double11CanPurchase" class="d11-gate">
            <p>{{ double11Meta.member_exclusive_label || '基础会员及以上专享' }}</p>
            <button
              v-if="showMembership"
              type="button"
              class="btn btn-primary d11-gate-btn"
              @click="switchProductTab('membership')"
            >
              去开通会员
            </button>
          </div>
          <div class="package-grid d11-grid">
            <button
              v-for="item in double11Packages"
              :key="item.id"
              type="button"
              class="package-item d11-item"
              :class="{
                active: selectedId === item.id && !isDouble11Unavailable(item),
                purchased: item.purchased,
                locked: !item.purchased && item.locked,
              }"
              :disabled="isDouble11Unavailable(item)"
              @click="selectDouble11Package(item)"
            >
              <div class="d11-card-head">
                <div class="d11-pack-title">{{ item.title || item.label }}</div>
                <span v-if="item.purchased" class="d11-badge purchased">已购买过</span>
                <span v-else-if="item.locked" class="d11-badge locked">会员专享</span>
              </div>
              <div class="d11-badge-row">
                <span v-if="item.off_label" class="d11-chip off">{{ item.off_label }}</span>
                <span v-if="item.save_yuan" class="d11-chip save">立省{{ formatSaveYuan(item.save_yuan) }}元</span>
              </div>
              <div class="d11-price-row">
                <span class="d11-price">¥{{ formatYuan(item.yuan) }}</span>
                <span v-if="item.list_yuan" class="d11-list">¥{{ formatYuan(item.list_yuan) }}</span>
              </div>
              <div class="package-credits">+{{ formatCredits(item.credits) }} 积分</div>
              <div v-if="item.credit_valid_days" class="d11-valid">
                有效期 {{ item.credit_valid_days }} 天
              </div>
              <div v-if="item.member_exclusive" class="d11-member-tag">
                {{ item.member_exclusive_label || double11Meta.member_exclusive_label || '基础会员及以上专享' }}
              </div>
            </button>
          </div>
        </div>

        <!-- 日常积分充值档位 -->
        <div v-if="!activeOrder && productTab === 'credits'" class="standard-zone">
          <div class="package-grid">
            <button
              v-for="item in standardPackages"
              :key="item.id"
              type="button"
              class="package-item"
              :class="{ active: selectedId === item.id }"
              @click="selectedId = item.id"
            >
              <div class="package-yuan">{{ item.label }}</div>
              <div class="package-credits">{{ formatCredits(item.credits) }} 积分</div>
              <div v-if="item.bonus_label" class="package-bonus">{{ item.bonus_label }}</div>
            </button>
          </div>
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
            <p class="member-card-credits">{{ formatMonthlyCredits(item.monthly_credits) }} 积分每月 · 有效期 30 天</p>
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
            :disabled="!canSubmitPay || paying"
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
      <template v-else-if="productTab === 'double11'">积分超市 · 本周超值推荐 · 有效期见套餐 · 每档限购 1 次 · </template>
      <template v-else>积分有效期 90 天 · </template>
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
const double11Meta = ref({
  enabled: false,
  title: '积分超市',
  subtitle: '本周超值推荐 · 积分有效期见套餐 · 每档限购 1 次 · 会员档位门槛见套餐',
  headline: '🔥 本周超值推荐 🔥',
  tagline: '精选热门补给组合，适合项目冲刺时快速补量',
  member_exclusive_label: '高级会员及以上专享',
  member_min_tier: 'advanced',
  can_purchase: false,
  ends_at: null,
  credit_valid_days: 90,
  once_per_package: true,
})
const nowMs = ref(Date.now())
let countdownTimer = null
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
const customRechargeMode = ref(false)
const showMembership = computed(() => rechargeTier.value !== 'special_invite' && !customRechargeMode.value)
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

const standardPackages = computed(() =>
  packages.value.filter((item) => item.zone !== 'double11'),
)
const double11Packages = computed(() =>
  packages.value.filter((item) => item.zone === 'double11'),
)
const double11Enabled = computed(() =>
  !!double11Meta.value?.enabled && double11Packages.value.length > 0,
)
const double11CreditDays = computed(() => {
  const n = Number(double11Meta.value?.credit_valid_days)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 90
})
const showProductTabs = computed(() => showMembership.value || double11Enabled.value)
const double11CanPurchase = computed(() => !!double11Meta.value?.can_purchase)
const availableDouble11Packages = computed(() =>
  double11Packages.value.filter((item) => !item.purchased && !item.locked),
)
const double11EndsLabel = computed(() => {
  const iso = double11Meta.value?.ends_at
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
})
const double11Countdown = computed(() => {
  const iso = double11Meta.value?.ends_at
  if (!iso) return { show: false, days: '00', hours: '00', minutes: '00', seconds: '00' }
  const end = Date.parse(iso)
  if (!Number.isFinite(end)) return { show: false, days: '00', hours: '00', minutes: '00', seconds: '00' }
  const left = Math.max(0, end - nowMs.value)
  const totalSec = Math.floor(left / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  const pad = (n) => String(n).padStart(2, '0')
  return {
    show: true,
    days: pad(days),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  }
})

function startCountdownTick() {
  stopCountdownTick()
  nowMs.value = Date.now()
  countdownTimer = setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
}

function stopCountdownTick() {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}
const allCreditPackages = computed(() => [
  ...double11Packages.value,
  ...standardPackages.value,
])

/** 页面固定走微信；支付宝入口不展示（后端能力保留作兜底） */
const payMethods = computed(() => {
  if (wechatEnabled.value) return [{ id: 'wechat', label: '微信支付' }]
  if (alipayEnabled.value) return [{ id: 'alipay', label: '支付宝' }]
  return []
})

const rechargeReady = computed(() => payMethods.value.length > 0)

const selectedPackage = computed(() =>
  allCreditPackages.value.find((item) => item.id === selectedId.value)
  || membershipPackages.value.find((item) => item.id === selectedId.value)
  || null,
)

const canSubmitPay = computed(() => {
  if (!selectedId.value) return false
  if (productTab.value === 'double11') {
    if (!double11CanPurchase.value) return false
    if (selectedPackage.value?.purchased || selectedPackage.value?.locked) return false
  }
  return true
})

const paySubtitle = computed(() => {
  const parts = [`1 元 = ${creditsPerYuan.value || 10} 积分`]
  if (wechatEnabled.value) parts.push('微信扫码支付')
  else if (alipayEnabled.value) parts.push('支付宝网页支付')
  return parts.join(' · ')
})

const pageTitle = computed(() => {
  if (productTab.value === 'membership') return membershipPage.value.hero_title || '开通会员'
  if (productTab.value === 'double11') return double11Meta.value.title || '积分超市'
  return '积分充值'
})

const pageSubtitle = computed(() => {
  if (productTab.value === 'membership') return membershipPage.value.hero_subtitle || ''
  if (productTab.value === 'double11') {
    const bits = [double11Meta.value.subtitle || '限时加量到账']
    if (double11EndsLabel.value) bits.push(`截止 ${double11EndsLabel.value}`)
    return bits.join(' · ')
  }
  return paySubtitle.value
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
  const v = Math.round(Number(n) || 0)
  if (!Number.isFinite(v)) return '—'
  return v.toLocaleString('zh-CN')
}

/** 价格数字强制字符串，避免偶发空渲染 */
function formatYuan(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)
}

function formatCredits(n) {
  const v = Math.round(Number(n) || 0)
  if (!Number.isFinite(v)) return '—'
  return v.toLocaleString('zh-CN')
}

function formatSaveYuan(n) {
  const v = Math.round(Number(n) || 0)
  if (!Number.isFinite(v) || v <= 0) return '—'
  return v.toLocaleString('zh-CN')
}

function isDouble11Unavailable(item) {
  return !!(item?.purchased || item?.locked)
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

function packagesForTab(tab) {
  if (tab === 'membership') return membershipPackages.value
  if (tab === 'double11') return availableDouble11Packages.value
  return standardPackages.value
}

function selectDouble11Package(item) {
  if (isDouble11Unavailable(item)) return
  selectedId.value = item.id
}

function switchProductTab(tab) {
  productTab.value = tab
  selectedId.value = packagesForTab(tab)[0]?.id || ''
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
    packages.value = (pkgRes?.items || []).map((item) => ({
      ...item,
      kind: item.kind || 'recharge',
      zone: item.zone === 'double11' ? 'double11' : 'standard',
      purchased: !!item.purchased,
      locked: !!item.locked,
      title: item.title || null,
      off_label: item.off_label || item.bonus_label || null,
      save_yuan: item.save_yuan != null ? Number(item.save_yuan) : null,
      member_exclusive: !!item.member_exclusive,
      member_exclusive_label: item.member_exclusive_label || null,
      credit_valid_days: item.credit_valid_days != null ? Number(item.credit_valid_days) : null,
    }))
    double11Meta.value = {
      enabled: !!pkgRes?.double11?.enabled,
      title: pkgRes?.double11?.title || '积分超市',
      subtitle: pkgRes?.double11?.subtitle || '本周超值推荐 · 积分有效期见套餐 · 每档限购 1 次 · 会员档位门槛见套餐',
      headline: pkgRes?.double11?.headline || '🔥 本周超值推荐 🔥',
      tagline: pkgRes?.double11?.tagline || '精选热门补给组合，适合项目冲刺时快速补量',
      member_exclusive_label: pkgRes?.double11?.member_exclusive_label || '高级会员及以上专享',
      member_min_tier: pkgRes?.double11?.member_min_tier || 'advanced',
      can_purchase: !!pkgRes?.double11?.can_purchase,
      ends_at: pkgRes?.double11?.ends_at || null,
      credit_valid_days: Number(pkgRes?.double11?.credit_valid_days) > 0
        ? Number(pkgRes.double11.credit_valid_days)
        : 90,
      once_per_package: pkgRes?.double11?.once_per_package !== false,
    }
    if (double11Meta.value.enabled && double11Meta.value.ends_at) startCountdownTick()
    else stopCountdownTick()
    rechargeTier.value = pkgRes?.recharge_tier === 'special_invite' ? 'special_invite' : 'standard'
    customRechargeMode.value = !!pkgRes?.custom_recharge
    if ((rechargeTier.value === 'special_invite' || customRechargeMode.value) && productTab.value === 'membership') {
      productTab.value = 'credits'
    }
    if (customRechargeMode.value && productTab.value === 'double11') {
      productTab.value = 'credits'
    }
    creditsPerYuan.value = Number(pkgRes?.credits_per_yuan) > 0 ? Number(pkgRes.credits_per_yuan) : 10
    balance.value = balRes?.balance ?? user.value?.credits_balance ?? null
    if (rechargeTier.value !== 'special_invite' && !customRechargeMode.value) await loadMembership()
    if (!selectedId.value) {
      selectedId.value = packagesForTab(productTab.value)[0]?.id || ''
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
  if (productTab.value === 'double11') {
    if (!double11CanPurchase.value) {
      orderStatusText.value = '该积分超市套餐需达到对应会员档位，请先开通或升级会员'
      return
    }
    const picked = double11Packages.value.find((item) => item.id === selectedId.value)
    if (picked?.purchased) {
      orderStatusText.value = '该套餐您已购买过，每位用户每档限购 1 次'
      return
    }
    if (picked?.locked) {
      orderStatusText.value = '该套餐为高级以上会员专享'
      return
    }
  }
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
  const tabRaw = String(route.query.tab || '').trim().toLowerCase()
  if (tabRaw === 'membership' || tabRaw === 'member') productTab.value = 'membership'
  else if (tabRaw === 'double11' || tabRaw === 'credits') productTab.value = tabRaw === 'double11' ? 'double11' : 'credits'
  void loadConfig().then(() => resumeOrderFromQuery())
})

onBeforeUnmount(() => {
  stopPolling()
  stopCountdownTick()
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
  max-width: min(90vw, 1680px);
  margin: 0 auto;
  padding: 24px 16px 96px;
}
.recharge-page.is-membership,
.recharge-page.has-d11 {
  max-width: min(90vw, 1680px);
  padding-left: max(12px, 2vw);
  padding-right: max(12px, 2vw);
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
  grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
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
.pay-method-tab.d11-tab.active {
  border-color: #e6a23c;
  background: color-mix(in srgb, #e6a23c 18%, transparent);
  color: #c48a1a;
}
.d11-zone {
  margin-top: 18px;
  padding: 16px;
  border-radius: 14px;
  border: 1px solid color-mix(in srgb, #e6a23c 40%, var(--border));
  background:
    linear-gradient(165deg, color-mix(in srgb, #e6a23c 12%, transparent), transparent 55%),
    var(--bg-1);
}
.d11-hero {
  margin-top: 4px;
  padding: 18px 16px 16px;
  border-radius: 14px;
  text-align: center;
  background:
    radial-gradient(ellipse at 50% 0%, color-mix(in srgb, #e6a23c 28%, transparent), transparent 62%),
    linear-gradient(180deg, #1a140c 0%, #0f0d0a 100%);
  border: 1px solid color-mix(in srgb, #e6a23c 45%, transparent);
  color: #f6e7c2;
}
.d11-headline {
  margin: 0;
  font-size: clamp(18px, 3.2vw, 26px);
  font-weight: 800;
  line-height: 1.35;
  letter-spacing: 0.02em;
  color: #ffd24a;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.35);
}
.d11-tagline {
  margin: 10px 0 0;
  font-size: 13px;
  font-weight: 600;
  color: #f0c56a;
  line-height: 1.45;
}
.d11-countdown {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 16px;
  flex-wrap: wrap;
}
.d11-cd-unit {
  min-width: 58px;
  padding: 8px 10px 6px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, #e6a23c 55%, transparent);
  background: color-mix(in srgb, #2a1c0c 85%, black);
  box-shadow: inset 0 0 0 1px rgba(255, 210, 74, 0.08);
}
.d11-cd-num {
  display: block;
  font-size: 22px;
  font-weight: 800;
  line-height: 1.1;
  color: #ffd24a;
  font-variant-numeric: tabular-nums;
}
.d11-cd-label {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: #d4b56a;
}
.d11-cd-sep {
  font-size: 20px;
  font-weight: 700;
  color: #ffd24a;
  margin-bottom: 10px;
}
.d11-rules {
  margin: 14px 0 0;
  font-size: 12px;
  font-weight: 600;
  color: #d4b56a;
  line-height: 1.45;
}
.standard-zone { margin-top: 8px; }
.zone-title {
  margin: 18px 0 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-0);
}
.package-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
}
.d11-grid {
  margin-top: 14px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.package-item {
  border: 1px solid var(--border);
  background: var(--bg-1);
  border-radius: 12px;
  padding: 16px;
  text-align: left;
  cursor: pointer;
  color: var(--text-0);
}
.package-item.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent);
}
.d11-gate {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, #5b8def 40%, var(--border));
  background: color-mix(in srgb, #5b8def 10%, var(--bg-1));
  text-align: center;
}
.d11-gate p {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-0);
}
.d11-gate-sub {
  margin-top: 6px !important;
  font-size: 12px !important;
  font-weight: 500 !important;
  color: var(--text-1) !important;
}
.d11-gate-btn {
  margin-top: 10px;
}
.d11-item {
  position: relative;
  overflow: hidden;
  background:
    linear-gradient(165deg, color-mix(in srgb, #4f7fe8 18%, transparent), transparent 58%),
    color-mix(in srgb, #1c2a44 8%, var(--bg-1));
  border-color: color-mix(in srgb, #5b8def 35%, var(--border));
}
.d11-item.active {
  border-color: #5b8def;
  box-shadow: 0 0 0 1px #5b8def;
}
.d11-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.d11-pack-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-0);
}
.d11-badge {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: color-mix(in srgb, #5b8def 22%, transparent);
  color: #3d6fd1;
}
.d11-badge.purchased,
.d11-badge.locked {
  background: color-mix(in srgb, var(--text-1) 18%, transparent);
  color: var(--text-1);
}
.d11-badge-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.d11-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.4;
}
.d11-chip.off {
  background: #3d6fd1;
  color: #fff;
}
.d11-chip.save {
  background: #ffd24a;
  color: #1a140c;
}
.d11-price-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 12px;
}
.d11-price {
  font-size: 22px;
  font-weight: 800;
  color: var(--text-0);
  font-variant-numeric: tabular-nums;
}
.d11-list {
  font-size: 13px;
  color: var(--text-1);
  text-decoration: line-through;
}
.d11-valid {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-1);
}
.d11-member-tag {
  margin-top: 8px;
  font-size: 11px;
  font-weight: 600;
  color: #3d6fd1;
}
.d11-item.purchased,
.d11-item.locked {
  opacity: 0.55;
  cursor: not-allowed;
  filter: grayscale(0.75);
  border-color: var(--border);
  box-shadow: none;
  background: color-mix(in srgb, var(--text-1) 8%, var(--bg-1));
}
.d11-item.purchased .package-credits,
.d11-item.locked .package-credits,
.d11-item.purchased .d11-member-tag,
.d11-item.locked .d11-member-tag {
  color: var(--text-1);
}
.d11-item:disabled {
  pointer-events: none;
}
.package-yuan { font-size: 18px; font-weight: 700; }
.package-credits { margin-top: 6px; color: var(--accent-text); font-weight: 600; }
.package-bonus { margin-top: 4px; font-size: 12px; color: var(--text-1); }
.package-list {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-1);
  text-decoration: line-through;
}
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
@media (max-width: 1200px) {
  .d11-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .d11-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .package-grid,
  .d11-grid { grid-template-columns: 1fr; }
  .d11-cd-unit { min-width: 52px; padding: 7px 8px 5px; }
  .d11-cd-num { font-size: 18px; }
}
</style>
