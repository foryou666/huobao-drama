<template>
  <div class="oh-page">
    <NuxtLink to="/order-hall" class="oh-back">← 返回接单大厅</NuxtLink>
    <header class="oh-header">
      <h1>承制方入驻与评级</h1>
      <p>填团队资料、交一份入驻试稿，运营评级后就能报名同级及以下门槛的项目。评级会随交付记录调整。</p>
    </header>
    <p v-if="error" class="oh-error">{{ error }}</p>

    <section class="oh-status" :data-status="form.status">
      <div>
        <span>当前状态</span>
        <strong>{{ labelOf(meta?.producer_statuses, form.status) }}</strong>
      </div>
      <div>
        <span>评级</span>
        <strong class="lv">{{ form.level ? `${form.level} 级` : '未评级' }}</strong>
      </div>
      <p>{{ statusHint }}</p>
      <p v-if="form.review_note" class="oh-note">运营反馈：{{ form.review_note }}</p>
    </section>

    <section class="oh-levels">
      <article v-for="item in meta?.levels || []" :key="item.id" :class="{ active: item.id === form.level }">
        <strong>{{ item.label }}</strong>
        <p>{{ item.desc }}</p>
      </article>
    </section>

    <form class="oh-card" @submit.prevent="save">
      <h2>团队资料</h2>
      <div class="oh-grid">
        <label>团队名<input v-model="form.team_name" class="input" maxlength="40" placeholder="对外展示的工作室或团队名" /></label>
        <label>团队人数<input v-model.number="form.team_size" class="input" type="number" min="1" max="500" /></label>
        <label>联系人<input v-model="form.contact_name" class="input" maxlength="40" /></label>
        <label>手机<input v-model="form.phone" class="input" maxlength="20" /></label>
        <label>微信<input v-model="form.wechat" class="input" maxlength="40" /></label>
      </div>
      <div class="oh-field">
        <span>擅长题材</span>
        <div class="oh-chips">
          <button
            v-for="item in meta?.specialties || []"
            :key="item"
            type="button"
            :class="{ active: form.specialties.includes(item) }"
            @click="toggleSpecialty(item)"
          >{{ item }}</button>
        </div>
      </div>
      <label class="oh-field">团队介绍
        <textarea v-model="form.intro" class="input" rows="4" maxlength="2000" placeholder="做过的项目、日产能、常用模型与工具、角色一致性的做法" />
      </label>
      <div class="oh-field">
        <span>作品集（可选，最多 9 个）</span>
        <OrderHallFiles v-model="form.portfolio" kind="portfolio" add-label="添加作品视频 / 图片" />
      </div>
      <div class="oh-field">
        <span>入驻试稿（必填，至少一条成片视频）</span>
        <p class="dim">建议：30 秒以上连续镜头，同一角色出现在至少两个场景，附 2–3 张角色定妆图。</p>
        <OrderHallFiles v-model="form.trial_files" kind="trial" :readonly="form.status === 'pending'" add-label="上传入驻试稿" />
      </div>
      <div class="oh-actions">
        <button class="btn" type="submit" :disabled="busy">保存资料</button>
        <button
          v-if="form.status !== 'pending' && form.status !== 'suspended'"
          class="btn btn-primary"
          type="button"
          :disabled="busy"
          @click="applyRating"
        >{{ applyLabel }}</button>
      </div>
      <p v-if="msg" class="oh-msg">{{ msg }}</p>
    </form>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { orderHallAPI } from '~/composables/useApi'
import { labelOf } from '~/utils/order-hall'

const meta = ref(null)
const error = ref('')
const msg = ref('')
const busy = ref(false)
const form = reactive({
  team_name: '',
  contact_name: '',
  phone: '',
  wechat: '',
  team_size: 1,
  intro: '',
  specialties: [],
  portfolio: [],
  trial_files: [],
  status: 'draft',
  level: '',
  review_note: '',
})

const statusHint = computed(() => {
  if (form.status === 'pending') return '评级申请处理中，入驻试稿暂时锁定。结果出来前不影响已有评级接单。'
  if (form.status === 'rated') return '可以报名项目了。交付记录好，可以再交新试稿申请升级。'
  if (form.status === 'rejected') return form.level ? '本次升级未通过，原评级保持不变。' : '入驻试稿未通过，按反馈修改后可重新申请。'
  if (form.status === 'suspended') return '已暂停接单，如有疑问请联系运营。'
  return '还没申请评级。资料和入驻试稿都准备好后，点“提交评级申请”。'
})
const applyLabel = computed(() => (form.level ? '申请重新评级 / 升级' : '提交评级申请'))

function toggleSpecialty(item) {
  const index = form.specialties.indexOf(item)
  if (index >= 0) form.specialties.splice(index, 1)
  else form.specialties.push(item)
}

function fill(data) {
  Object.assign(form, data)
  form.specialties = [...(data.specialties || [])]
  form.portfolio = [...(data.portfolio || [])]
  form.trial_files = [...(data.trial_files || [])]
}

async function save() {
  busy.value = true
  msg.value = ''
  try {
    fill(await orderHallAPI.saveProducer({ ...form }))
    msg.value = '资料已保存。'
  } catch (err) {
    msg.value = err?.message || '保存失败'
  } finally {
    busy.value = false
  }
}

async function applyRating() {
  busy.value = true
  msg.value = ''
  try {
    fill(await orderHallAPI.saveProducer({ ...form }))
    fill(await orderHallAPI.applyRating())
    msg.value = '评级申请已提交，运营评审后会在这里给出等级和反馈。'
  } catch (err) {
    msg.value = err?.message || '提交失败'
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  try {
    const [metaRes, producer] = await Promise.all([orderHallAPI.meta(), orderHallAPI.producer()])
    meta.value = metaRes
    fill(producer)
  } catch (err) {
    error.value = err?.message || '入驻资料加载失败'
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
  max-width: 960px;
  margin: 0 auto;
  padding: 20px 20px 80px;
  color: var(--text-1);
  --oh-accent: #f97316;
}
.oh-back { color: var(--accent-text); font-size: 13px; }
.oh-header h1 { margin: 12px 0 6px; color: var(--text-0); }
.oh-header p, .dim { margin: 0; color: var(--text-2); }
.oh-error { color: #f87171; }
.oh-status { display: flex; flex-wrap: wrap; gap: 12px 28px; align-items: center; margin: 18px 0; padding: 16px; border: 1px solid var(--border); border-radius: 14px; background: var(--bg-1); }
.oh-status[data-status="rated"] { border-color: color-mix(in srgb, #34d399 50%, var(--border)); }
.oh-status[data-status="pending"] { border-color: color-mix(in srgb, #fbbf24 50%, var(--border)); }
.oh-status span { display: block; color: var(--text-2); font-size: 12px; }
.oh-status strong { color: var(--text-0); font-size: 18px; }
.oh-status .lv { color: var(--oh-accent); }
.oh-status p { flex: 1 1 100%; margin: 0; color: var(--text-2); font-size: 13px; }
.oh-status .oh-note { color: var(--text-1); }
.oh-levels { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
.oh-levels article { padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-1); }
.oh-levels article.active { border-color: var(--oh-accent); }
.oh-levels strong { color: var(--text-0); font-size: 14px; }
.oh-levels p { margin: 6px 0 0; color: var(--text-2); font-size: 12px; line-height: 1.6; }
.oh-card { display: grid; gap: 14px; padding: 18px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.oh-card h2 { margin: 0; color: var(--text-0); font-size: 16px; }
.oh-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.oh-card label, .oh-field { display: grid; gap: 6px; color: var(--text-2); font-size: 13px; }
.oh-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.oh-chips button { padding: 5px 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--bg-2); color: var(--text-1); cursor: pointer; font-size: 12px; }
.oh-chips button.active { border-color: var(--oh-accent); background: color-mix(in srgb, var(--oh-accent) 20%, var(--bg-2)); color: var(--text-0); }
.oh-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.oh-msg { margin: 0; color: var(--accent-text); font-size: 13px; }
@media (max-width: 760px) {
  .oh-grid, .oh-levels { grid-template-columns: 1fr; }
}
</style>
