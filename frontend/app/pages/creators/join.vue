<template>
  <CreatorShell title="创作者入驻" lead="身份信息用于核验和打款，页面上不展示完整证件号。">
    <form class="cr-card" @submit.prevent="submit">
      <label>真实姓名<input v-model="form.real_name" required maxlength="32" /></label>
      <label>身份证号<input v-model="form.id_number" required maxlength="18" /></label>
      <label>手机号<input v-model="form.phone" required maxlength="11" /></label>
      <label>微信<input v-model="form.wechat" maxlength="40" /></label>
      <label>收款人<input v-model="form.payout_name" required maxlength="32" /></label>
      <label>收款账号<input v-model="form.payout_account" required maxlength="64" placeholder="支付宝或银行卡" /></label>
      <label>简介<input v-model="form.bio" maxlength="200" placeholder="你主要做什么片子" /></label>
      <section class="cr-agreement">
        <h2>授权协议</h2>
        <p v-for="(line, index) in agreementLines" :key="index">{{ line }}</p>
        <label class="cr-check"><input v-model="form.agreed" type="checkbox" /> 我已阅读并同意以上授权协议</label>
      </section>
      <p v-if="error" class="cr-error">{{ error }}</p>
      <button class="cr-btn" type="submit" :disabled="saving">{{ saving ? '提交中…' : '提交入驻' }}</button>
    </form>
  </CreatorShell>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '~/composables/useApi'
import CreatorShell from '~/components/CreatorShell.vue'

const form = reactive({
  real_name: '',
  id_number: '',
  phone: '',
  wechat: '',
  payout_name: '',
  payout_account: '',
  bio: '',
  agreed: false,
})
const agreement = ref('我确认提交的作品是使用本站生成的成片。一次入驻同时合作婚礼微电影和企业微短剧。作品进入案例库后，两个产品的用户都可以选用。我按平台公布的比例获得收益。')
const error = ref('')
const saving = ref(false)
const agreementLines = computed(() => agreement.value.split('\n').filter(Boolean))

onMounted(async () => {
  try {
    const meta = await api.get('/creators/meta')
    if (meta?.agreement) agreement.value = meta.agreement
    const me = await api.get('/creators/me')
    if (me?.profile?.status === 'active') {
      await navigateTo('/creators/home')
    }
  } catch { /* 未入驻 */ }
})

async function submit() {
  error.value = ''
  saving.value = true
  try {
    await api.post('/creators/join', { ...form, agreed: form.agreed })
    await navigateTo('/creators/success')
  } catch (err) {
    error.value = err?.message || '提交失败'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.cr-card { display: grid; gap: 12px; padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.cr-card label { display: grid; gap: 6px; color: var(--text-2); font-size: 13px; }
.cr-card input { padding: 10px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-input, transparent); color: var(--text-0); }
.cr-agreement { padding-top: 8px; color: var(--text-2); line-height: 1.6; }
.cr-agreement h2 { margin: 0 0 8px; color: var(--text-0); font-size: 16px; }
.cr-check { display: flex; gap: 8px; align-items: center; color: var(--text-0); }
.cr-error { color: #f87171; margin: 0; }
.cr-btn { justify-self: start; padding: 10px 18px; border: 0; border-radius: 999px; background: var(--text-0); color: var(--bg-base); cursor: pointer; }
</style>
