<template>
  <DistributionDesk>
    <div class="dist-page">
      <header class="dist-head">
        <h1>账户信息</h1>
        <p>达人编号 {{ profile.partner_code || '—' }} · {{ profile.cooperation_status || '正常合作' }}</p>
      </header>
      <p v-if="error" class="dist-error">{{ error }}</p>
      <form class="dist-card" @submit.prevent="save">
        <label>主体
          <select v-model="profile.entity_type" class="input">
            <option value="personal">个人</option>
            <option value="company">企业</option>
          </select>
        </label>
        <label>联系人<input v-model="profile.contact_name" class="input" maxlength="40" /></label>
        <label>手机<input v-model="profile.phone" class="input" maxlength="20" /></label>
        <label>微信<input v-model="profile.wechat" class="input" maxlength="40" /></label>
        <label>邮箱<input v-model="profile.email" class="input" maxlength="80" /></label>
        <label v-if="profile.entity_type === 'company'">公司名称<input v-model="profile.company_name" class="input" maxlength="80" /></label>
        <button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? '保存中…' : '保存' }}</button>
        <p v-if="message" class="dim">{{ message }}</p>
      </form>
    </div>
  </DistributionDesk>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { distributionAPI } from '~/composables/useApi'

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
const error = ref('')
const message = ref('')
const saving = ref(false)

async function save() {
  saving.value = true
  message.value = ''
  try {
    await distributionAPI.saveProfile({ ...profile })
    message.value = '已保存。'
  } catch (err) {
    message.value = err?.message || '保存失败'
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  try {
    Object.assign(profile, await distributionAPI.profile())
  } catch (err) {
    error.value = err?.message || '账户信息加载失败'
  }
})
</script>

<style scoped>
.dist-page { max-width: 640px; padding: 28px 20px 72px; color: var(--text-1); }
.dist-head h1 { margin: 0 0 8px; color: var(--text-0); }
.dist-head p, .dim { color: var(--text-2); }
.dist-error { color: #f87171; }
.dist-card { display: grid; gap: 8px; margin-top: 16px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card label { display: grid; gap: 4px; color: var(--text-2); font-size: 13px; }
</style>
