<template>
  <div class="oh-page">
    <NuxtLink to="/order-hall/admin" class="oh-back">← 返回运营台</NuxtLink>
    <header class="oh-header">
      <div>
        <h1>{{ isNew ? '发布新项目' : form.title || '项目' }}</h1>
        <p v-if="project">{{ project.code }} · {{ labelOf(meta?.project_statuses, project.status) }}<template v-if="awardedName"> · 中标：{{ awardedName }}</template></p>
      </div>
      <NuxtLink v-if="project && project.status !== 'draft'" :to="`/order-hall/${project.id}`" class="btn">看承制方视角</NuxtLink>
    </header>
    <p v-if="error" class="oh-error">{{ error }}</p>

    <form class="oh-card" @submit.prevent>
      <fieldset :disabled="locked">
        <h2>基本信息</h2>
        <p v-if="locked" class="dim">项目已开始制作，基本信息和价格已锁定。</p>
        <div class="oh-grid">
          <label class="span2">项目名<input v-model="form.title" class="input" maxlength="40" /></label>
          <label>分类
            <select v-model="form.category" class="input">
              <option v-for="item in meta?.categories || []" :key="item.id" :value="item.id">{{ item.label }}</option>
            </select>
          </label>
          <label class="span3">一句话简介<input v-model="form.subtitle" class="input" maxlength="60" placeholder="例如：都市情感竖屏短剧全流程制作" /></label>
          <label class="span3">标签（逗号分隔，最多 6 个）<input v-model="form.tagsText" class="input" placeholder="都市情感, 角色一致性, 末帧链" /></label>
          <label class="span3">项目说明<textarea v-model="form.synopsis" class="input" rows="5" maxlength="4000" placeholder="故事梗概、风格参考、交付标准、剪辑和字幕要求" /></label>
          <label class="span3">剧本来源<input v-model="form.script_source" class="input" maxlength="200" placeholder="例如：平台独家储备剧本 / IP库《xxx》改编" /></label>
          <label class="span3">试稿要求<textarea v-model="form.trial_requirements" class="input" rows="3" maxlength="2000" placeholder="例如：30 秒连续镜头成片 + 3 张关键帧，角色、服装、场景保持统一" /></label>
        </div>
        <div class="oh-field">
          <span>项目资料（剧本、人设、参考图，报名后可见）</span>
          <OrderHallFiles
            v-model="form.attachments"
            kind="attachment"
            :max="12"
            :readonly="locked"
            accept=".pdf,.doc,.docx,.txt,.md,.xlsx,.zip,image/*,video/*"
            add-label="上传项目资料"
          />
        </div>

        <h2>交付规模</h2>
        <div class="oh-grid">
          <label>集数<input v-model.number="form.total_episodes" class="input" type="number" min="1" max="300" /></label>
          <label>单集时长（秒）<input v-model.number="form.episode_seconds" class="input" type="number" min="5" max="3600" /></label>
          <label>画面比例
            <select v-model="form.aspect_ratio" class="input">
              <option v-for="item in meta?.aspect_ratios || []" :key="item.id" :value="item.id">{{ item.label }}</option>
            </select>
          </label>
          <label>项目周期（天）<input v-model.number="form.cycle_days" class="input" type="number" min="1" max="365" /></label>
        </div>

        <h2>合作方式与价格</h2>
        <div class="oh-modes">
          <button
            v-for="item in meta?.modes || []"
            :key="item.id"
            type="button"
            :class="{ active: form.mode === item.id }"
            @click="form.mode = item.id"
          >
            <strong>{{ item.label }}</strong>
            <small>{{ item.desc }}</small>
          </button>
        </div>
        <div class="oh-grid">
          <template v-if="form.mode === 'guarantee'">
            <label>定价单位
              <select v-model="form.price_unit" class="input">
                <option v-for="item in meta?.price_units || []" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label>保底单价（元）<input v-model="form.unit_price_yuan" class="input" inputmode="decimal" placeholder="例如 800" /></label>
          </template>
          <label v-else-if="form.mode === 'per_episode'">每集结算价（元）<input v-model="form.unit_price_yuan" class="input" inputmode="decimal" /></label>
          <label v-else-if="form.mode === 'one_off'">一次性总价（元）<input v-model="form.total_price_yuan" class="input" inputmode="decimal" /></label>
          <template v-else-if="form.mode === 'share'">
            <label>分成口径
              <select v-model="form.share_basis" class="input">
                <option v-for="item in meta?.share_bases || []" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label>承制方分成比例（%）<input v-model="form.share_percent" class="input" inputmode="decimal" placeholder="例如 30" /></label>
          </template>
          <p class="oh-estimate span2">{{ estimateText }}</p>
        </div>

        <h2>报名规则</h2>
        <div class="oh-grid">
          <label>评级门槛
            <select v-model="form.min_level" class="input">
              <option v-for="item in meta?.levels || []" :key="item.id" :value="item.id">{{ item.label }}</option>
            </select>
          </label>
          <label>报名名额<input v-model.number="form.max_applicants" class="input" type="number" min="1" max="500" /></label>
          <label>报名截止<input v-model="form.apply_deadline" class="input" type="date" /></label>
          <div class="oh-flags">
            <label><input v-model="form.urgent" type="checkbox" /> 急招</label>
            <label><input v-model="form.featured" type="checkbox" /> 精选</label>
          </div>
        </div>
      </fieldset>

      <div class="oh-actions">
        <template v-if="isNew">
          <button type="button" class="btn" :disabled="busy" @click="create(false)">保存草稿</button>
          <button type="button" class="btn btn-primary" :disabled="busy" @click="create(true)">保存并发布</button>
        </template>
        <template v-else-if="project">
          <button v-if="!locked" type="button" class="btn" :disabled="busy" @click="update">保存修改</button>
          <button v-if="project.status === 'draft'" type="button" class="btn btn-primary" :disabled="busy" @click="setStatus('open', true)">保存并发布</button>
          <button v-if="project.status === 'open'" type="button" class="btn" :disabled="busy" @click="setStatus('reviewing')">停止报名，进入评审</button>
          <button v-if="project.status === 'reviewing'" type="button" class="btn" :disabled="busy" @click="setStatus('open')">重新开放报名</button>
          <button v-if="project.status !== 'closed'" type="button" class="btn btn-ghost" :disabled="busy" @click="setStatus('closed')">关闭项目</button>
        </template>
      </div>
      <p v-if="msg" class="oh-msg">{{ msg }}</p>
    </form>

    <template v-if="project">
      <section class="oh-card">
        <div class="oh-card-head">
          <h2>报名与项目试稿（{{ applications.length }}）</h2>
          <span class="dim">按评分排序，选一家定为中标；其余自动标记为未入选。</span>
        </div>
        <p v-if="!applications.length" class="dim">还没有团队报名。</p>
        <article v-for="item in sortedApplications" :key="item.id" class="oh-app" :data-status="item.status">
          <div class="oh-app-head">
            <div>
              <strong>{{ item.producer_name }}</strong>
              <span class="oh-lv">{{ item.producer_level ? `${item.producer_level} 级` : '无评级' }}</span>
              <small>报名 {{ formatTime(item.created_at) }} · 试稿 {{ formatTime(item.submitted_at) }}</small>
            </div>
            <span class="oh-pill" :data-status="item.status">{{ labelOf(meta?.application_statuses, item.status) }}</span>
          </div>
          <p v-if="item.pitch" class="oh-text">报名说明：{{ item.pitch }}</p>
          <OrderHallFiles v-if="item.trial_files.length" :model-value="item.trial_files" kind="trial" readonly />
          <p v-else class="dim">还没交试稿。</p>
          <p v-if="item.trial_note" class="oh-text">试稿说明：{{ item.trial_note }}</p>
          <div v-if="item.status !== 'withdrawn'" class="oh-review">
            <input v-model="item.score" class="input" type="number" min="0" max="100" placeholder="评分 0–100" />
            <input v-model="item.review_note" class="input" maxlength="1000" placeholder="评审反馈，团队可见" />
            <button type="button" class="btn" :disabled="busy" @click="reviewApp(item)">保存评分</button>
            <button v-if="['applied', 'submitted'].includes(item.status)" type="button" class="btn btn-ghost" :disabled="busy" @click="reviewApp(item, 'reject')">淘汰</button>
            <button
              v-if="item.status === 'submitted' && ['open', 'reviewing'].includes(project.status)"
              type="button"
              class="btn btn-primary"
              :disabled="busy"
              @click="award(item)"
            >定为中标</button>
          </div>
        </article>
      </section>

      <section v-if="project.awarded_user_id" class="oh-card">
        <div class="oh-card-head">
          <h2>分集验收</h2>
          <span class="dim">已验收 {{ progress.accepted }}/{{ progress.total }} · 待验收 {{ progress.pending }} · 交付截止 {{ formatDate(project.due_at) }}</span>
        </div>
        <p v-if="!deliveries.length" class="dim">中标团队还没交付。</p>
        <table v-else class="oh-table">
          <thead><tr><th>集</th><th>成片</th><th>时长</th><th>版本</th><th>状态</th><th>提交时间</th><th></th></tr></thead>
          <tbody>
            <tr v-for="item in deliveries" :key="item.id">
              <td>第 {{ item.episode_number }} 集</td>
              <td><a :href="item.video_url" target="_blank" rel="noopener">播放</a></td>
              <td>{{ item.duration_sec ? durationLabel(item.duration_sec) : '—' }}</td>
              <td>v{{ item.revision }}</td>
              <td>
                <span class="oh-pill" :data-status="item.status">{{ labelOf(meta?.delivery_statuses, item.status) }}</span>
                <small v-if="item.reject_reason" class="warn">{{ item.reject_reason }}</small>
              </td>
              <td>{{ formatTime(item.submitted_at) }}</td>
              <td>
                <template v-if="item.status === 'submitted' && project.status === 'in_production'">
                  <button type="button" class="oh-link" :disabled="busy" @click="reviewDelivery(item, 'accepted')">通过</button>
                  <button type="button" class="oh-link" :disabled="busy" @click="reviewDelivery(item, 'rejected')">返修</button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="project.awarded_user_id" class="oh-card">
        <div class="oh-card-head">
          <h2>结算</h2>
          <span class="dim">合计 ¥{{ yuan(settledTotal) }} · 记入团队钱包，可在提现页申请</span>
        </div>
        <p class="dim">{{ autoSettleHint }}</p>
        <form v-if="project.mode === 'share'" class="oh-settle" @submit.prevent="addShare">
          <input v-model="share.month" class="input" type="month" required />
          <input v-model="share.base_yuan" class="input" inputmode="decimal" :placeholder="project.share_basis === 'revenue' ? '当月项目流水（元）' : '当月项目利润（元）'" required />
          <input v-model="share.note" class="input" maxlength="200" placeholder="备注，可选" />
          <button class="btn btn-primary" type="submit" :disabled="busy">按 {{ sharePercent(project.share_bps) }} 入账</button>
        </form>
        <form class="oh-settle" @submit.prevent="addAdjust">
          <select v-model="adjust.kind" class="input">
            <option value="bonus">奖励</option>
            <option value="deduction">扣款</option>
          </select>
          <input v-model="adjust.amount_yuan" class="input" inputmode="decimal" placeholder="金额（元）" required />
          <input v-model="adjust.note" class="input" maxlength="200" placeholder="原因（必填，团队可见）" required />
          <button class="btn" type="submit" :disabled="busy">入账</button>
        </form>
        <table v-if="settlements.length" class="oh-table">
          <thead><tr><th>时间</th><th>类型</th><th>口径</th><th>金额</th><th>说明</th><th></th></tr></thead>
          <tbody>
            <tr v-for="item in settlements" :key="item.id" :class="{ void: item.status === 'void' }">
              <td>{{ formatTime(item.created_at) }}</td>
              <td>{{ labelOf(meta?.settlement_kinds, item.kind) }}{{ item.month ? ` · ${item.month}` : '' }}{{ item.episode_number ? ` · 第${item.episode_number}集` : '' }}</td>
              <td>{{ item.base_cents ? `¥${yuan(item.base_cents)}` : '—' }}</td>
              <td :class="{ neg: item.amount_cents < 0 }">¥{{ yuan(item.amount_cents) }}</td>
              <td>{{ item.note }}</td>
              <td><button v-if="item.status === 'confirmed'" type="button" class="oh-link" :disabled="busy" @click="voidSettlement(item)">作废</button><span v-else class="dim">已作废</span></td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { orderHallAPI } from '~/composables/useApi'
import { durationLabel, formatDate, formatTime, labelOf, sharePercent, yuan } from '~/utils/order-hall'

const route = useRoute()
const router = useRouter()
const isNew = computed(() => route.params.id === 'new')
const meta = ref(null)
const project = ref(null)
const applications = ref([])
const deliveries = ref([])
const settlements = ref([])
const progress = ref({ total: 0, accepted: 0, pending: 0 })
const awardedName = ref('')
const busy = ref(false)
const error = ref('')
const msg = ref('')

const form = reactive({
  title: '',
  subtitle: '',
  category: 'short_drama',
  tagsText: '',
  synopsis: '',
  script_source: '',
  trial_requirements: '',
  attachments: [],
  total_episodes: 60,
  episode_seconds: 90,
  aspect_ratio: '9:16',
  cycle_days: 28,
  mode: 'guarantee',
  price_unit: 'minute',
  unit_price_yuan: '',
  total_price_yuan: '',
  share_basis: 'profit',
  share_percent: '',
  min_level: 'C',
  max_applicants: 20,
  apply_deadline: '',
  urgent: false,
  featured: false,
})
const share = reactive({ month: '', base_yuan: '', note: '' })
const adjust = reactive({ kind: 'bonus', amount_yuan: '', note: '' })

const locked = computed(() => Boolean(project.value) && !['draft', 'open', 'reviewing'].includes(project.value.status))
const sortedApplications = computed(() => [...applications.value].sort((a, b) => (Number(b.score) || -1) - (Number(a.score) || -1)))
const settledTotal = computed(() => settlements.value.filter((item) => item.status === 'confirmed').reduce((sum, item) => sum + item.amount_cents, 0))

const estimateText = computed(() => {
  const unit = Number(form.unit_price_yuan) || 0
  const minutes = (Number(form.total_episodes) || 0) * (Number(form.episode_seconds) || 0) / 60
  const fmt = (v) => v.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  if (form.mode === 'guarantee') {
    const total = form.price_unit === 'minute' ? unit * minutes : unit * (Number(form.total_episodes) || 0)
    return `预计项目额 ¥${fmt(total)}（共 ${fmt(minutes)} 分钟），全部验收后一次结清`
  }
  if (form.mode === 'per_episode') return `预计项目额 ¥${fmt(unit * (Number(form.total_episodes) || 0))}，每验收一集结一集`
  if (form.mode === 'one_off') return `一次性结清 ¥${fmt(Number(form.total_price_yuan) || 0)}`
  return `承制方拿 ${Number(form.share_percent) || 0}% 的${form.share_basis === 'revenue' ? '流水' : '利润'}，运营按月录入`
})

const autoSettleHint = computed(() => {
  const mode = project.value?.mode
  if (mode === 'per_episode') return '每验收通过一集，系统自动记一条单集结算。'
  if (mode === 'guarantee') return '全部分集验收通过后，系统自动记入保底结算。'
  if (mode === 'one_off') return '全部交付验收通过后，系统自动记入一次性结算。'
  return '分成项目：每月按实际利润或流水入账，系统按比例计算承制方收入。'
})

function centsToYuan(cents) {
  return cents ? String(cents / 100) : ''
}

function fillForm(p) {
  Object.assign(form, {
    title: p.title,
    subtitle: p.subtitle,
    category: p.category,
    tagsText: (p.tags || []).join(', '),
    synopsis: p.synopsis,
    script_source: p.script_source,
    trial_requirements: p.trial_requirements,
    attachments: [...(p.attachments || [])],
    total_episodes: p.total_episodes,
    episode_seconds: p.episode_seconds,
    aspect_ratio: p.aspect_ratio,
    cycle_days: p.cycle_days,
    mode: p.mode,
    price_unit: p.price_unit || 'minute',
    unit_price_yuan: centsToYuan(p.unit_price_cents),
    total_price_yuan: centsToYuan(p.total_price_cents),
    share_basis: p.share_basis || 'profit',
    share_percent: p.share_bps ? String(p.share_bps / 100) : '',
    min_level: p.min_level,
    max_applicants: p.max_applicants,
    apply_deadline: p.apply_deadline || '',
    urgent: p.urgent,
    featured: p.featured,
  })
}

function payload() {
  return {
    ...form,
    tags: form.tagsText.split(/[,，、\s]+/).map((item) => item.trim()).filter(Boolean),
    attachments: form.attachments.map((item) => ({ path: item.path, name: item.name })),
  }
}

async function load() {
  const res = await orderHallAPI.adminProject(Number(route.params.id))
  project.value = res.project
  applications.value = (res.applications || []).map((item) => ({ ...item, score: item.score ?? '' }))
  deliveries.value = res.deliveries || []
  settlements.value = res.settlements || []
  progress.value = res.progress || progress.value
  awardedName.value = res.awarded_name || ''
  fillForm(res.project)
}

async function run(task, okMsg) {
  busy.value = true
  msg.value = ''
  try {
    const result = await task()
    if (!isNew.value) await load()
    msg.value = typeof okMsg === 'function' ? okMsg(result) : okMsg
  } catch (err) {
    msg.value = err?.message || '操作失败'
  } finally {
    busy.value = false
  }
}

function create(publish) {
  return run(async () => {
    const saved = await orderHallAPI.adminCreateProject({ ...payload(), publish })
    await router.replace(`/order-hall/admin/${saved.id}`)
  }, publish ? '已发布，承制方现在能在大厅看到。' : '草稿已保存。')
}

function update() {
  return run(() => orderHallAPI.adminUpdateProject(project.value.id, payload()), '已保存。')
}

function setStatus(status, saveFirst = false) {
  if (status === 'closed' && !window.confirm('关闭后项目从大厅下架，未定标的报名全部标记为未入选。确定关闭？')) return
  return run(async () => {
    if (saveFirst) await orderHallAPI.adminUpdateProject(project.value.id, payload())
    await orderHallAPI.adminSetProjectStatus(project.value.id, status)
  }, `项目状态：${labelOf(meta.value?.project_statuses, status)}`)
}

function reviewApp(item, action) {
  return run(() => orderHallAPI.adminReviewApplication(item.id, {
    score: item.score === '' ? null : Number(item.score),
    review_note: item.review_note,
    action,
  }), action === 'reject' ? `已淘汰 ${item.producer_name}` : '评分已保存')
}

function award(item) {
  if (!window.confirm(`确定选 ${item.producer_name} 中标？其余报名会标记为未入选，项目进入制作期。`)) return
  return run(() => orderHallAPI.adminAward(item.id, { review_note: item.review_note }), `${item.producer_name} 已中标，项目进入制作期`)
}

function reviewDelivery(item, status) {
  let reason = ''
  if (status === 'rejected') {
    reason = window.prompt(`第 ${item.episode_number} 集要改什么？团队会看到`) || ''
    if (!reason.trim()) return
  }
  return run(() => orderHallAPI.adminReviewDelivery(item.id, { status, reject_reason: reason }),
    status === 'accepted' ? `第 ${item.episode_number} 集验收通过` : `第 ${item.episode_number} 集已退回返修`)
}

function addShare() {
  return run(async () => {
    const res = await orderHallAPI.adminAddSettlement(project.value.id, { kind: 'share', ...share })
    share.base_yuan = ''
    share.note = ''
    return res
  }, (res) => `分成已入账 ¥${yuan(res.amount_cents)}`)
}

function addAdjust() {
  return run(async () => {
    await orderHallAPI.adminAddSettlement(project.value.id, { ...adjust })
    adjust.amount_yuan = ''
    adjust.note = ''
  }, adjust.kind === 'bonus' ? '奖励已入账' : '扣款已入账')
}

function voidSettlement(item) {
  if (!window.confirm('作废后这笔金额会从团队可提现余额里扣回。确定作废？')) return
  return run(() => orderHallAPI.adminVoidSettlement(item.id), '已作废')
}

onMounted(async () => {
  try {
    meta.value = await orderHallAPI.meta()
    if (!isNew.value) await load()
  } catch (err) {
    error.value = err?.message || '项目加载失败'
  }
})
</script>

<style scoped>
/* layout .content 限高且 overflow:hidden，页面根节点必须自己滚 */
.oh-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 20px 20px 80px;
  color: var(--text-1);
  --oh-accent: #f97316;
}
.oh-back { color: var(--accent-text); font-size: 13px; }
.oh-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.oh-header h1 { margin: 12px 0 6px; color: var(--text-0); }
.oh-header p, .dim { margin: 0; color: var(--text-2); }
.oh-error { color: #f87171; }
.oh-msg { margin: 8px 0 0; color: var(--accent-text); font-size: 13px; }
.oh-card { margin-top: 14px; padding: 18px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.oh-card h2 { margin: 18px 0 10px; color: var(--text-0); font-size: 16px; }
.oh-card h2:first-child, .oh-card-head h2 { margin-top: 0; }
.oh-card-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.oh-card-head h2 { margin-bottom: 0; }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
.oh-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.oh-grid label, .oh-field { display: grid; gap: 6px; color: var(--text-2); font-size: 13px; }
.oh-field { margin-top: 12px; }
.span2 { grid-column: span 2; }
.span3 { grid-column: span 3; }
.oh-modes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
.oh-modes button { text-align: left; padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-2); color: inherit; cursor: pointer; }
.oh-modes button.active { border-color: var(--oh-accent); background: color-mix(in srgb, var(--oh-accent) 14%, var(--bg-2)); }
.oh-modes strong { display: block; color: var(--text-0); }
.oh-modes small { color: var(--text-2); font-size: 12px; line-height: 1.5; }
.oh-estimate { align-self: end; margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--bg-2); color: var(--oh-accent); font-weight: 600; font-size: 13px; }
.oh-flags { display: flex; gap: 16px; align-items: end; padding-bottom: 8px; }
.oh-flags label { display: flex; gap: 6px; align-items: center; }
.oh-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border); }
.oh-app { display: grid; gap: 10px; padding: 14px 0; border-top: 1px solid var(--border); }
.oh-app[data-status="withdrawn"], .oh-app[data-status="not_selected"] { opacity: 0.6; }
.oh-app[data-status="awarded"] { padding: 14px; border: 1px solid #34d399; border-radius: 12px; }
.oh-app-head { display: flex; justify-content: space-between; gap: 12px; }
.oh-app-head strong { color: var(--text-0); }
.oh-app-head small { display: block; color: var(--text-2); font-size: 12px; }
.oh-lv { margin-left: 8px; color: var(--oh-accent); font-weight: 600; font-size: 13px; }
.oh-text { margin: 0; white-space: pre-wrap; font-size: 13px; }
.oh-review { display: grid; grid-template-columns: 120px minmax(0, 1fr) auto auto auto; gap: 8px; align-items: center; }
.oh-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
.oh-table th, .oh-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.oh-table small { display: block; margin-top: 2px; }
.oh-table small.warn, .oh-table .neg { color: #f87171; }
.oh-table tr.void td { opacity: 0.5; }
.oh-pill { padding: 2px 8px; border-radius: 999px; background: var(--bg-2); font-size: 12px; white-space: nowrap; }
.oh-pill[data-status="accepted"], .oh-pill[data-status="awarded"] { color: #34d399; }
.oh-pill[data-status="submitted"] { color: #fbbf24; }
.oh-pill[data-status="rejected"] { color: #f87171; }
.oh-link { border: 0; background: transparent; color: var(--accent-text); cursor: pointer; margin-right: 8px; padding: 0; }
.oh-settle { display: grid; grid-template-columns: 160px 1fr 1.4fr auto; gap: 8px; margin-top: 10px; }
@media (max-width: 860px) {
  .oh-grid, .oh-modes, .oh-review, .oh-settle { grid-template-columns: 1fr; }
  .span2, .span3 { grid-column: auto; }
}
</style>
