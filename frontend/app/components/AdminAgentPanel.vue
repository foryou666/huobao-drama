<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">代理合作</h2>
      <p class="settings-desc">一次预存，婚礼微电影和企业微短剧同时按这一档结算。实付百分比 65 就是 6.5 折，50 就是 5 折。预存金额同时变成积分。</p>
    </div>
    <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
    <section v-if="tiers.length" class="setup-panel card">
      <div class="ag-admin-row ag-admin-head"><span>名称</span><span>预存（元）</span><span>实付百分比</span></div>
      <div v-for="tier in tiers" :key="tier.id" class="ag-admin-row">
        <input v-model="tier.label" maxlength="20" />
        <input v-model.number="tier.deposit_yuan" type="number" min="100" />
        <input v-model.number="tier.pay_percent" type="number" min="40" max="100" />
      </div>
      <button type="button" class="btn btn-sm" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存档位' }}</button>
    </section>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { api } from '~/composables/useApi'

const tiers = ref([])
const error = ref('')
const saving = ref(false)

async function load() {
  try {
    const res = await api.get('/admin/agents')
    tiers.value = res?.tiers || []
  } catch (err) {
    error.value = err?.message || '读取失败'
  }
}

async function save() {
  saving.value = true
  try {
    const res = await api.put('/admin/agents', { tiers: tiers.value })
    tiers.value = res?.tiers || tiers.value
    toast.success('代理档位已保存')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.ag-admin-row { display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 8px; margin-top: 8px; }
.ag-admin-head { color: var(--text-3); font-size: 12px; }
.ag-admin-row input { width: 100%; padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-input); color: var(--text-0); }
.btn { margin-top: 12px; }
</style>
