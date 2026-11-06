<template>
  <div class="dist-page">
    <header class="dist-hero">
      <div>
        <p class="dist-kicker">全球发行</p>
        <h1>成片交到这里，我们帮你铺到各平台</h1>
        <p class="dist-lead">
          国内剧场、手机视频、电商，以及 YouTube、TikTok、ReelShort、DramaBox 等海外短剧渠道都在这张桌上。
          你提交成片和原创证明，发行同学审核后人工上架，每个平台的进度、结算和提现都回写在这里。
        </p>
      </div>
      <div class="dist-hero-side">
        <p class="dist-balance">可提现 <strong>¥{{ yuan(wallet.available_cents) }}</strong></p>
        <div class="dist-actions">
          <NuxtLink to="/distribution/new" class="btn btn-primary">新建漫剧</NuxtLink>
          <NuxtLink to="/distribution/revenue" class="btn">收益明细</NuxtLink>
          <NuxtLink to="/distribution/withdraw" class="btn">提现申请</NuxtLink>
          <NuxtLink v-if="isAdmin" to="/distribution/admin" class="btn">审核台</NuxtLink>
        </div>
      </div>
    </header>

    <p v-if="error" class="dist-error">{{ error }}</p>

    <ol class="dist-steps">
      <li>确认合作</li>
      <li>创建剧目</li>
      <li>上传成片和原创证明</li>
      <li>审核后分发上架</li>
      <li>按月结算、申请提现</li>
    </ol>

    <section class="dist-regions">
      <button type="button" class="dist-region" :class="{ active: region === 'domestic' }" @click="region = 'domestic'">
        <span>国内发行</span>
        <strong>{{ meta?.counts.domestic || 0 }}</strong>
        <small>短视频、长视频、短剧剧场、手机视频、电商</small>
      </button>
      <button type="button" class="dist-region overseas" :class="{ active: region === 'overseas' }" @click="region = 'overseas'">
        <span>海外发行</span>
        <strong>{{ meta?.counts.overseas || 0 }}</strong>
        <small>全球短视频、海外短剧 App、区域长视频</small>
      </button>
      <button type="button" class="dist-region quiet" :class="{ active: region === 'all' }" @click="region = 'all'">
        <span>全部渠道</span>
        <strong>{{ meta?.counts.total || 0 }}</strong>
        <small>点进剧目里勾选要发的平台</small>
      </button>
    </section>

    <section class="dist-wall">
      <div v-for="group in visibleGroups" :key="group.name" class="dist-group">
        <h2>{{ group.name }}</h2>
        <div class="dist-chips">
          <span v-for="item in group.items" :key="item.id" class="dist-chip">{{ item.name }}</span>
        </div>
      </div>
    </section>

    <section class="dist-split">
      <div class="dist-card">
        <div class="dist-card-head">
          <h2>我的漫剧</h2>
          <span class="dim">{{ titles.length }} 部</span>
        </div>
        <p v-if="!titles.length" class="dim">还没有剧目。新建后上传成片，提交审核即可进入发行。</p>
        <table v-else class="dist-table">
          <thead>
            <tr>
              <th>剧目</th>
              <th>成片</th>
              <th>状态</th>
              <th>平台</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in titles" :key="item.id">
              <td>
                <strong>{{ item.title }}</strong>
                <small>{{ item.code }}</small>
              </td>
              <td>{{ item.counts.uploaded }}/{{ item.counts.total }}</td>
              <td><span class="dist-tag" :data-status="item.status">{{ statusLabel(item.status) }}</span></td>
              <td>{{ liveCount(item) }}/{{ item.platforms.length }} 已上线</td>
              <td><NuxtLink :to="`/distribution/${item.id}`">打开</NuxtLink></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="dist-card">
        <h2>合作条款</h2>
        <p class="dist-partner">达人编号 {{ profile.partner_code || '—' }} · {{ profile.cooperation_status || '正常合作' }}</p>
        <dl class="dist-terms">
          <div><dt>合作模式</dt><dd>分成发行</dd></div>
          <div><dt>创作者分成</dt><dd>平台实际结算的 70%</dd></div>
          <div><dt>发行服务费</dt><dd>30%，含上架、审核对接和结算归集</dd></div>
          <div><dt>结算周期</dt><dd>按月结算，次月入账</dd></div>
          <div><dt>开票</dt><dd>企业开 6% 增值税专用发票；个人代扣代缴</dd></div>
          <div><dt>提现</dt><dd>满 100 元，周一至周六开放</dd></div>
        </dl>
        <form class="dist-form" @submit.prevent="saveProfile">
          <label>
            主体
            <select v-model="profile.entity_type" class="input">
              <option value="personal">个人</option>
              <option value="company">企业</option>
            </select>
          </label>
          <label>
            联系人
            <input v-model="profile.contact_name" class="input" maxlength="40" />
          </label>
          <label>
            手机
            <input v-model="profile.phone" class="input" maxlength="20" />
          </label>
          <label>
            微信
            <input v-model="profile.wechat" class="input" maxlength="40" />
          </label>
          <label>
            邮箱
            <input v-model="profile.email" class="input" maxlength="80" />
          </label>
          <label v-if="profile.entity_type === 'company'">
            公司名称
            <input v-model="profile.company_name" class="input" maxlength="80" />
          </label>
          <button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? '保存中…' : '保存联系方式' }}</button>
          <p v-if="profileMsg" class="dim">{{ profileMsg }}</p>
        </form>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'

const { isAdmin } = useAuth()
const meta = ref(null)
const titles = ref([])
const wallet = ref({ available_cents: 0 })
const profile = reactive({
  partner_code: '',
  cooperation_status: '',
  entity_type: 'personal',
  contact_name: '',
  phone: '',
  wechat: '',
  email: '',
  company_name: '',
})
const region = ref('all')
const error = ref('')
const saving = ref(false)
const profileMsg = ref('')

const visibleGroups = computed(() => {
  const list = (meta.value?.platforms || []).filter((item) => region.value === 'all' || item.region === region.value)
  const map = new Map()
  for (const item of list) {
    if (!map.has(item.group)) map.set(item.group, [])
    map.get(item.group).push(item)
  }
  return [...map.entries()].map(([name, items]) => ({ name, items }))
})

function yuan(cents) {
  return (Number(cents || 0) / 100).toFixed(2)
}

function statusLabel(id) {
  return meta.value?.title_statuses?.find((item) => item.id === id)?.label || id
}

function liveCount(item) {
  return Object.values(item.platform_status || {}).filter((status) => status === 'live').length
}

async function saveProfile() {
  saving.value = true
  profileMsg.value = ''
  try {
    await distributionAPI.saveProfile({ ...profile })
    profileMsg.value = '已保存。信息不对可以随时改。'
  } catch (err) {
    profileMsg.value = err?.message || '保存失败'
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  try {
    const [metaRes, titleRes, walletRes, profileRes] = await Promise.all([
      distributionAPI.meta(),
      distributionAPI.titles(),
      distributionAPI.wallet(),
      distributionAPI.profile(),
    ])
    meta.value = metaRes
    titles.value = titleRes.items || []
    wallet.value = walletRes
    Object.assign(profile, profileRes)
  } catch (err) {
    error.value = err?.message || '全球发行加载失败'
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
  max-width: 1120px;
  margin: 0 auto;
  padding: 28px 20px 72px;
  color: var(--text-1);
}
.dist-kicker { margin: 0 0 8px; color: var(--accent-text); letter-spacing: 0.08em; font-size: 13px; }
.dist-hero { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; flex-wrap: wrap; }
.dist-hero > div:first-child { flex: 1 1 560px; min-width: 0; }
.dist-hero h1 { margin: 0; color: var(--text-0); font-size: 32px; font-weight: 650; }
.dist-lead { max-width: 760px; margin: 10px 0 0; color: var(--text-2); line-height: 1.65; }
.dist-hero-side { display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.dist-balance { margin: 0; color: var(--text-2); }
.dist-balance strong { color: var(--text-0); font-size: 22px; }
.dist-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.dist-error { color: #f87171; }
.dist-steps { display: flex; flex-wrap: wrap; gap: 8px; margin: 22px 0; padding: 0; list-style: none; }
.dist-steps li { padding: 8px 12px; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-2); color: var(--text-2); font-size: 13px; }
.dist-regions { display: grid; grid-template-columns: 1.2fr 1.2fr 0.8fr; gap: 12px; }
.dist-region { text-align: left; padding: 18px; border: 1px solid var(--border); border-radius: 16px; background: linear-gradient(160deg, color-mix(in srgb, var(--accent) 16%, var(--bg-2)), var(--bg-1)); color: inherit; cursor: pointer; }
.dist-region.overseas { background: linear-gradient(160deg, color-mix(in srgb, #818cf8 18%, var(--bg-2)), var(--bg-1)); }
.dist-region.quiet { background: var(--bg-2); }
.dist-region.active { border-color: var(--accent); }
.dist-region span { display: block; color: var(--text-2); }
.dist-region strong { display: block; margin: 6px 0; color: var(--text-0); font-size: 28px; }
.dist-region small { color: var(--text-2); }
.dist-wall { margin-top: 18px; display: grid; gap: 14px; }
.dist-group h2 { margin: 0 0 8px; font-size: 14px; color: var(--text-2); font-weight: 600; }
.dist-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.dist-chip { padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--bg-2); font-size: 13px; }
.dist-split { margin-top: 22px; display: grid; grid-template-columns: 1.3fr 0.9fr; gap: 16px; }
.dist-card { padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { margin: 0; font-size: 16px; color: var(--text-0); }
.dist-card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.dist-table small { display: block; color: var(--text-2); }
.dist-tag { padding: 2px 8px; border-radius: 999px; background: var(--bg-2); }
.dist-tag[data-status="live"], .dist-tag[data-status="partial_live"] { color: #34d399; }
.dist-tag[data-status="rejected"] { color: #f87171; }
.dist-partner { margin: 8px 0 12px; color: var(--text-2); }
.dist-terms { display: grid; gap: 8px; margin: 0 0 16px; }
.dist-terms div { display: grid; grid-template-columns: 88px 1fr; gap: 8px; }
.dist-terms dt { color: var(--text-2); }
.dist-terms dd { margin: 0; }
.dist-form { display: grid; gap: 8px; }
.dist-form label { display: grid; gap: 4px; font-size: 13px; color: var(--text-2); }
@media (max-width: 860px) {
  .dist-hero, .dist-split, .dist-regions { display: grid; grid-template-columns: 1fr; }
  .dist-hero-side { align-items: flex-start; }
}
</style>
