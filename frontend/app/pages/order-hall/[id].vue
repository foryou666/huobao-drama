<template>
  <div class="oh-page">
    <NuxtLink to="/order-hall" class="oh-back">← 返回接单大厅</NuxtLink>
    <p v-if="error" class="oh-error">{{ error }}</p>

    <template v-if="project">
      <header class="oh-head" :data-category="project.category">
        <div class="oh-head-badges">
          <span class="oh-cat">{{ labelOf(meta?.categories, project.category) }}</span>
          <span v-if="project.urgent" class="oh-flag">急招</span>
          <span v-if="project.featured" class="oh-flag">精选</span>
          <span class="oh-status">{{ labelOf(meta?.project_statuses, project.status) }}</span>
          <span class="oh-code">{{ project.code }}</span>
        </div>
        <h1>{{ project.title }}</h1>
        <p class="oh-sub">{{ project.subtitle }}</p>
        <div class="oh-tags"><span v-for="tag in project.tags" :key="tag">{{ tag }}</span></div>
      </header>

      <ol class="oh-steps">
        <li v-for="(step, index) in steps" :key="step" :class="{ done: index < stepIndex, current: index === stepIndex }">
          <b>{{ index + 1 }}</b>{{ step }}
        </li>
      </ol>

      <section class="oh-stats">
        <article><span>{{ headline(project).label }}</span><strong class="money">{{ headline(project).value }}</strong></article>
        <article><span>交付规模</span><strong>{{ scaleLabel(project) }}</strong></article>
        <article><span>项目周期</span><strong>{{ project.cycle_days }} 天</strong></article>
        <article><span>画面比例</span><strong>{{ project.aspect_ratio }}</strong></article>
        <article><span>评级门槛</span><strong>{{ project.min_level }} 级及以上</strong></article>
        <article><span>报名</span><strong>{{ project.applicant_count }} / {{ project.max_applicants }}</strong></article>
        <article><span>截止</span><strong>{{ project.apply_deadline || '长期' }}</strong></article>
      </section>

      <div class="oh-layout">
        <div class="oh-main">
          <section class="oh-card">
            <h2>合作方式 · {{ labelOf(meta?.modes, project.mode) }}</h2>
            <p class="oh-price">{{ priceLine(project) }}</p>
            <p class="dim">{{ modeDesc }}</p>
          </section>

          <section class="oh-card">
            <h2>项目说明</h2>
            <p class="oh-text">{{ project.synopsis || '运营还没有补充项目说明。' }}</p>
            <p v-if="project.script_source" class="dim">剧本来源：{{ project.script_source }}</p>
          </section>

          <section class="oh-card">
            <h2>试稿交付要求</h2>
            <p class="oh-text">{{ project.trial_requirements || '按项目说明制作一段连续镜头试稿，角色、服装、场景保持一致。' }}</p>
            <ul class="oh-rules">
              <li>每个项目单独试稿，评审后从试稿团队中选定一家中标</li>
              <li>只能提交本团队原创、可授权的作品</li>
              <li>中标后按集交付，运营逐集验收</li>
            </ul>
          </section>

          <section class="oh-card">
            <h2>项目资料</h2>
            <OrderHallFiles v-if="project.attachments.length" :model-value="project.attachments" kind="attachment" readonly />
            <p v-else-if="project.attachments_locked" class="dim">剧本和设定资料报名后可见。</p>
            <p v-else class="dim">本项目没有附加资料。</p>
          </section>

          <section v-if="data.awarded_to_me" class="oh-card">
            <div class="oh-card-head">
              <h2>分集交付</h2>
              <span class="dim">交付截止 {{ formatDate(project.due_at) }}</span>
            </div>
            <div class="oh-progress">
              <div class="oh-progress-bar"><i :style="{ width: `${(data.progress.accepted / data.progress.total) * 100}%` }" /></div>
              <span>已验收 {{ data.progress.accepted }} / {{ data.progress.total }} 集 · 待验收 {{ data.progress.pending }} · 需返修 {{ data.progress.rejected }}</span>
            </div>
            <table class="oh-table">
              <thead><tr><th>集</th><th>状态</th><th>成片</th><th>说明</th><th></th></tr></thead>
              <tbody>
                <tr v-for="slot in episodeSlots" :key="slot.number">
                  <td>第 {{ slot.number }} 集</td>
                  <td>
                    <span class="oh-pill" :data-status="slot.delivery?.status || 'empty'">
                      {{ slot.delivery ? labelOf(meta?.delivery_statuses, slot.delivery.status) : '未交付' }}
                    </span>
                    <small v-if="slot.delivery?.revision > 1">第 {{ slot.delivery.revision }} 版</small>
                  </td>
                  <td>
                    <a v-if="slot.delivery" :href="slot.delivery.video_url" target="_blank" rel="noopener">查看</a>
                    <span v-else class="dim">—</span>
                  </td>
                  <td class="oh-reason">{{ slot.delivery?.reject_reason || '' }}</td>
                  <td>
                    <label v-if="project.status === 'in_production' && slot.delivery?.status !== 'accepted'" class="oh-upload">
                      <input type="file" accept="video/*" :disabled="uploadingNo === slot.number" @change="deliver(slot.number, $event)" />
                      {{ uploadingNo === slot.number ? `上传中 ${uploadPct}%` : slot.delivery ? '重新上传' : '上传成片' }}
                    </label>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          <section v-if="data.awarded_to_me" class="oh-card">
            <div class="oh-card-head">
              <h2>本项目结算</h2>
              <NuxtLink to="/distribution/withdraw" class="oh-link">去提现</NuxtLink>
            </div>
            <p v-if="!data.settlements.length" class="dim">{{ settlementHint }}</p>
            <table v-else class="oh-table">
              <thead><tr><th>时间</th><th>类型</th><th>金额</th><th>说明</th></tr></thead>
              <tbody>
                <tr v-for="item in data.settlements" :key="item.id" :class="{ void: item.status === 'void' }">
                  <td>{{ formatTime(item.created_at) }}</td>
                  <td>{{ labelOf(meta?.settlement_kinds, item.kind) }}{{ item.month ? ` · ${item.month}` : '' }}</td>
                  <td :class="{ neg: item.amount_cents < 0 }">¥{{ yuan(item.amount_cents) }}</td>
                  <td>{{ item.status === 'void' ? '已作废' : item.note }}</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>

        <aside class="oh-side">
          <section class="oh-card oh-action">
            <template v-if="application && application.status === 'awarded'">
              <h2>恭喜中标</h2>
              <p class="dim">按左侧分集列表逐集上传成片，运营验收后自动结算。</p>
            </template>

            <template v-else-if="application && application.status === 'not_selected'">
              <h2>本次未入选</h2>
              <p class="dim">{{ application.review_note || '感谢试稿，期待下次合作。' }}</p>
            </template>

            <template v-else-if="application && ['applied', 'submitted'].includes(application.status)">
              <h2>{{ application.status === 'applied' ? '提交项目试稿' : '试稿已提交' }}</h2>
              <p v-if="project.status !== 'open'" class="dim">报名已停止，试稿评审中。结果会显示在这里。</p>
              <template v-else>
                <p class="dim">至少一条成片视频，可附关键帧和定妆图。截止前可以反复替换。</p>
                <OrderHallFiles v-model="trialFiles" kind="trial" add-label="上传试稿视频 / 图片" />
                <textarea v-model="trialNote" class="input" rows="3" maxlength="1000" placeholder="试稿说明：用了哪些镜头、角色怎么锁定的（可选）" />
                <button class="btn btn-primary" type="button" :disabled="busy" @click="submitTrial">
                  {{ application.status === 'applied' ? '提交试稿' : '更新试稿' }}
                </button>
                <button class="btn btn-ghost" type="button" :disabled="busy" @click="withdraw">撤回报名</button>
              </template>
              <p v-if="application.score != null" class="oh-score">试稿评分 {{ application.score }}</p>
              <p v-if="application.review_note" class="dim">运营反馈：{{ application.review_note }}</p>
            </template>

            <template v-else-if="project.status === 'open'">
              <h2>报名这个项目</h2>
              <template v-if="data.eligible">
                <p class="dim">报名后可看剧本资料，再按要求提交试稿。</p>
                <textarea v-model="pitch" class="input" rows="4" maxlength="1000" placeholder="简单说说团队优势、类似作品、可投入的人手和排期（可选）" />
                <button class="btn btn-primary" type="button" :disabled="busy || project.deadline_passed" @click="apply">
                  {{ project.deadline_passed ? '报名已截止' : '报名并开始试稿' }}
                </button>
              </template>
              <template v-else>
                <p class="oh-warn">{{ data.ineligible_reason }}</p>
                <NuxtLink to="/order-hall/producer" class="btn btn-primary">去入驻 / 申请评级</NuxtLink>
              </template>
            </template>

            <template v-else>
              <h2>{{ labelOf(meta?.project_statuses, project.status) }}</h2>
              <p class="dim">这个项目已停止报名。</p>
            </template>
            <p v-if="actionMsg" class="oh-msg">{{ actionMsg }}</p>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { orderHallAPI } from '~/composables/useApi'
import {
  formatDate, formatTime, headline, labelOf, priceLine, readVideoDuration, scaleLabel, yuan,
} from '~/utils/order-hall'

const route = useRoute()
const projectId = computed(() => Number(route.params.id))
const meta = ref(null)
const data = ref({})
const error = ref('')
const actionMsg = ref('')
const busy = ref(false)
const pitch = ref('')
const trialFiles = ref([])
const trialNote = ref('')
const uploadingNo = ref(0)
const uploadPct = ref(0)

const project = computed(() => data.value.project || null)
const application = computed(() => data.value.application || null)
const steps = ['报名', '提交试稿', '评审定标', '分集交付', '验收结算']
const stepIndex = computed(() => {
  const app = application.value
  if (!app || app.status === 'withdrawn') return 0
  if (app.status === 'applied') return 1
  if (app.status === 'submitted' || app.status === 'not_selected') return 2
  if (project.value?.status === 'completed') return 4
  return 3
})
const modeDesc = computed(() => meta.value?.modes?.find((item) => item.id === project.value?.mode)?.desc || '')
const settlementHint = computed(() => {
  const mode = project.value?.mode
  if (mode === 'per_episode') return '每验收通过一集，这里会多一条结算。'
  if (mode === 'share') return '上线后运营按月录入利润或流水，分成会记在这里。'
  return '全部分集验收通过后，这里会出现一次性结算。'
})
const episodeSlots = computed(() => {
  const total = project.value?.total_episodes || 0
  const byNo = new Map((data.value.deliveries || []).map((item) => [item.episode_number, item]))
  return Array.from({ length: total }, (_, i) => ({ number: i + 1, delivery: byNo.get(i + 1) || null }))
})

async function load() {
  const res = await orderHallAPI.project(projectId.value)
  data.value = res
  const app = res.application
  trialFiles.value = app?.trial_files ? [...app.trial_files] : []
  trialNote.value = app?.trial_note || ''
}

async function run(task, okMsg) {
  busy.value = true
  actionMsg.value = ''
  try {
    await task()
    await load()
    actionMsg.value = okMsg
  } catch (err) {
    actionMsg.value = err?.message || '操作失败'
  } finally {
    busy.value = false
  }
}

function apply() {
  return run(() => orderHallAPI.apply(projectId.value, { pitch: pitch.value }), '报名成功，资料已解锁。下一步提交试稿。')
}

function submitTrial() {
  return run(
    () => orderHallAPI.submitTrial(projectId.value, { files: trialFiles.value, note: trialNote.value }),
    '试稿已提交，评审结果会显示在这里。',
  )
}

function withdraw() {
  if (!window.confirm('撤回后报名名额会释放，确定撤回？')) return
  return run(() => orderHallAPI.withdraw(projectId.value), '已撤回报名。')
}

async function deliver(number, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  uploadingNo.value = number
  uploadPct.value = 0
  actionMsg.value = ''
  try {
    const [saved, duration] = await Promise.all([
      orderHallAPI.upload(file, 'delivery', { onProgress: (p) => { uploadPct.value = p } }),
      readVideoDuration(file),
    ])
    await orderHallAPI.deliver(projectId.value, number, { video_path: saved.path, duration_sec: duration })
    await load()
    actionMsg.value = `第 ${number} 集已交付，等待验收。`
  } catch (err) {
    actionMsg.value = err?.message || '交付失败'
  } finally {
    uploadingNo.value = 0
  }
}

onMounted(async () => {
  try {
    const [metaRes] = await Promise.all([orderHallAPI.meta(), load()])
    meta.value = metaRes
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
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px 20px 80px;
  color: var(--text-1);
  --oh-accent: #f97316;
}
.oh-back, .oh-link { color: var(--accent-text); font-size: 13px; }
.oh-error, .oh-warn { color: #f87171; }
.dim { color: var(--text-2); }
.oh-head { margin-top: 14px; padding: 22px; border: 1px solid var(--border); border-radius: 18px; background: radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--oh-accent) 22%, transparent), transparent 55%), var(--bg-1); }
.oh-head[data-category="comic_drama"] { --oh-accent: #fbbf24; }
.oh-head[data-category="brand"] { --oh-accent: #34d399; }
.oh-head-badges { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-size: 12px; }
.oh-cat { padding: 3px 8px; border-radius: 6px; background: var(--oh-accent); color: #fff; font-weight: 600; }
.oh-flag, .oh-status { padding: 3px 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg-2); }
.oh-code { color: var(--text-2); }
.oh-head h1 { margin: 12px 0 4px; color: var(--text-0); font-size: 30px; }
.oh-sub { margin: 0; color: var(--text-2); }
.oh-tags { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.oh-tags span { padding: 2px 8px; border: 1px solid var(--border); border-radius: 6px; font-size: 12px; color: var(--text-2); }
.oh-steps { display: flex; gap: 8px; flex-wrap: wrap; margin: 16px 0; padding: 0; list-style: none; }
.oh-steps li { display: flex; gap: 6px; align-items: center; padding: 6px 12px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-2); font-size: 13px; }
.oh-steps b { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--bg-2); font-size: 11px; }
.oh-steps li.done { color: var(--text-1); }
.oh-steps li.done b { background: #34d399; color: #062; }
.oh-steps li.current { border-color: var(--oh-accent); color: var(--text-0); }
.oh-steps li.current b { background: var(--oh-accent); color: #fff; }
.oh-stats { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.oh-stats article { padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-1); }
.oh-stats span { display: block; color: var(--text-2); font-size: 12px; }
.oh-stats strong { color: var(--text-0); font-size: 15px; }
.oh-stats .money { color: var(--oh-accent); font-size: 18px; }
.oh-layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 16px; margin-top: 16px; align-items: start; }
.oh-main { display: grid; gap: 14px; }
.oh-card { padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.oh-card h2 { margin: 0 0 10px; color: var(--text-0); font-size: 16px; }
.oh-card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.oh-card-head h2 { margin: 0; }
.oh-price { margin: 0 0 6px; color: var(--text-0); font-size: 15px; font-weight: 600; }
.oh-text { margin: 0; white-space: pre-wrap; line-height: 1.7; }
.oh-rules { margin: 10px 0 0; padding-left: 18px; color: var(--text-2); font-size: 13px; line-height: 1.8; }
.oh-side { position: sticky; top: 0; }
.oh-action { display: grid; gap: 10px; }
.oh-action h2 { margin: 0; }
.oh-action p { margin: 0; }
.oh-score { color: var(--oh-accent); font-weight: 600; }
.oh-msg { color: var(--accent-text); font-size: 13px; }
.oh-progress { display: grid; gap: 6px; margin-bottom: 10px; font-size: 13px; color: var(--text-2); }
.oh-progress-bar { height: 6px; border-radius: 6px; background: var(--bg-2); overflow: hidden; }
.oh-progress-bar i { display: block; height: 100%; background: #34d399; }
.oh-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.oh-table th, .oh-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: middle; }
.oh-table small { display: block; color: var(--text-2); }
.oh-table tr.void td { opacity: 0.5; text-decoration: line-through; }
.oh-table .neg { color: #f87171; }
.oh-reason { color: #f87171; max-width: 220px; }
.oh-pill { padding: 2px 8px; border-radius: 999px; background: var(--bg-2); font-size: 12px; }
.oh-pill[data-status="accepted"] { color: #34d399; }
.oh-pill[data-status="rejected"] { color: #f87171; }
.oh-pill[data-status="submitted"] { color: #fbbf24; }
.oh-upload { position: relative; display: inline-block; padding: 4px 10px; border: 1px solid var(--border); border-radius: 8px; color: var(--accent-text); cursor: pointer; white-space: nowrap; }
.oh-upload input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
@media (max-width: 980px) {
  .oh-layout { grid-template-columns: 1fr; }
  .oh-side { position: static; order: -1; }
  .oh-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
