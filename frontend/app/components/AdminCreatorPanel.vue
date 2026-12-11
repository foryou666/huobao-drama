<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">创作者</h2>
      <p class="settings-desc">发放 30 秒体验券，选用创作者作品进入案例库，并查看分成。</p>
    </div>
    <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>

    <section class="setup-panel card">
      <div class="setup-title">分成</div>
      <label class="cr-admin-label">选用收益比例（%）
        <input v-model.number="sharePercent" type="number" min="0" max="80" />
      </label>
      <button type="button" class="btn btn-sm" :disabled="saving" @click="saveShare">保存比例</button>
    </section>

    <section class="setup-panel card">
      <div class="setup-title">体验券</div>
      <div class="cr-admin-grid">
        <label>券码<input v-model="coupon.code" maxlength="16" placeholder="空着则自动生成" /></label>
        <label>抵扣（元）<input v-model.number="coupon.yuan_off" type="number" min="1" /></label>
        <label>可用次数<input v-model.number="coupon.max_uses" type="number" min="1" /></label>
        <label>范围
          <select v-model="coupon.product">
            <option value="both">婚礼和企业</option>
            <option value="wedding">只限婚礼微电影</option>
            <option value="enterprise">只限企业微短剧</option>
          </select>
        </label>
        <label>备注<input v-model="coupon.note" maxlength="80" /></label>
      </div>
      <button type="button" class="btn btn-sm" :disabled="saving" @click="issue">发放</button>
      <div v-for="item in coupons" :key="item.id" class="cr-admin-row">
        <span>{{ item.code }} · 抵 {{ item.yuan_off }} 元 · {{ item.used_count }}/{{ item.max_uses }} · {{ item.product }}</span>
        <button v-if="!item.revoked_at" type="button" @click="revoke(item.id)">作废</button>
        <em v-else>已作废</em>
      </div>
    </section>

    <section class="setup-panel card">
      <div class="setup-title">案例选用</div>
      <article v-for="work in works" :key="work.id" class="cr-admin-work">
        <div>
          <strong>{{ work.title }}</strong>
          <small>{{ work.creator_name }} · {{ statusText(work.status) }}</small>
        </div>
        <div v-if="work.status === 'pending'" class="cr-admin-actions">
          <button type="button" @click="review(work.id, 'list')">选用进入案例库</button>
          <button type="button" @click="review(work.id, 'reject')">不选用</button>
        </div>
      </article>
      <p v-if="!works.length" class="dim">还没有创作者投稿。</p>
    </section>

    <section class="setup-panel card">
      <div class="setup-title">收益打款</div>
      <article v-for="item in revenues" :key="item.id" class="cr-admin-row">
        <span>创作者 {{ item.creator_user_id }} · {{ item.order_kind }} · {{ item.share_yuan }} 元 · {{ item.status }}</span>
        <button v-if="item.status === 'accrued'" type="button" @click="markPaid(item.id)">标记已打款</button>
      </article>
      <p v-if="!revenues.length" class="dim">还没有收益记录。</p>
    </section>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { api } from '~/composables/useApi'

const error = ref('')
const saving = ref(false)
const sharePercent = ref(30)
const coupons = ref([])
const works = ref([])
const revenues = ref([])
const coupon = reactive({ code: '', yuan_off: 49, max_uses: 1, product: 'both', note: '' })

function statusText(status) {
  if (status === 'listed') return '已进案例库'
  if (status === 'rejected') return '未选用'
  return '待选用'
}

async function load() {
  error.value = ''
  try {
    const [settings, couponRes, workRes, revenueRes] = await Promise.all([
      api.get('/admin/creators/settings'),
      api.get('/admin/creators/coupons'),
      api.get('/admin/creators/works'),
      api.get('/admin/creators/revenues'),
    ])
    sharePercent.value = settings?.share_percent ?? 30
    coupons.value = couponRes?.items || []
    works.value = workRes?.items || []
    revenues.value = revenueRes?.items || []
  } catch (err) {
    error.value = err?.message || '读取失败'
  }
}

async function saveShare() {
  saving.value = true
  try {
    const saved = await api.put('/admin/creators/settings', { share_percent: sharePercent.value })
    sharePercent.value = saved?.share_percent ?? sharePercent.value
    toast.success('分成已保存')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function issue() {
  saving.value = true
  try {
    const created = await api.post('/admin/creators/coupons', { ...coupon })
    toast.success(`已发放 ${created?.code || ''}`)
    coupon.code = ''
    await load()
  } catch (err) {
    toast.error(err?.message || '发放失败')
  } finally {
    saving.value = false
  }
}

async function revoke(id) {
  try {
    await api.post(`/admin/creators/coupons/${id}/revoke`, {})
    await load()
  } catch (err) {
    toast.error(err?.message || '作废失败')
  }
}

async function markPaid(id) {
  try {
    await api.post(`/admin/creators/revenues/${id}/paid`, {})
    await load()
  } catch (err) {
    toast.error(err?.message || '标记失败')
  }
}

async function review(id, action) {
  try {
    await api.post(`/admin/creators/works/${id}/review`, { action })
    toast.success(action === 'list' ? '已进入案例库' : '已驳回')
    await load()
  } catch (err) {
    toast.error(err?.message || '处理失败')
  }
}

onMounted(load)
</script>

<style scoped>
.cr-admin-label, .cr-admin-grid label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
.cr-admin-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 12px 0; }
.cr-admin-grid input, .cr-admin-grid select, .cr-admin-label input { padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-input); color: var(--text-0); }
.cr-admin-row, .cr-admin-work { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid var(--border); }
.cr-admin-work strong { display: block; }
.cr-admin-work small { color: var(--text-3); }
.cr-admin-actions { display: flex; gap: 8px; }
.cr-admin-row button, .cr-admin-actions button { border: 1px solid var(--border); background: transparent; color: var(--text-0); border-radius: 8px; padding: 6px 10px; cursor: pointer; }
</style>
