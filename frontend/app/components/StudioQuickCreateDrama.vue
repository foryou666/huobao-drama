<template>
  <div class="quick-create" :class="{ compact }">
    <p v-if="!compact" class="quick-create-title">还没有项目</p>
    <p v-if="!compact" class="quick-create-desc">起个名字即可开始生成视频（会自动创建第 1 集）</p>
    <div class="quick-create-row">
      <input
        v-model="title"
        class="input quick-create-input"
        type="text"
        maxlength="64"
        :placeholder="placeholder"
        :disabled="creating"
        @keydown.enter.prevent="submit"
      />
      <button
        type="button"
        class="btn btn-primary"
        :disabled="creating || !title.trim()"
        @click="submit"
      >
        {{ creating ? '创建中…' : buttonLabel }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { dramaAPI } from '~/composables/useApi'

const props = defineProps({
  compact: { type: Boolean, default: false },
  placeholder: { type: String, default: '例如：我的第一条短片' },
  buttonLabel: { type: String, default: '创建并开始' },
  defaultTitle: { type: String, default: '' },
})

const emit = defineEmits(['created'])

const title = ref(props.defaultTitle || '')
const creating = ref(false)

watch(() => props.defaultTitle, (v) => {
  if (v && !title.value) title.value = v
})

async function submit() {
  const name = title.value.trim()
  if (!name || creating.value) return
  creating.value = true
  try {
    const d = await dramaAPI.create({
      title: name,
      total_episodes: 1,
      director_style: 'hongguo_director',
    })
    toast.success(`已创建项目「${d.title || name}」`)
    emit('created', d)
    title.value = ''
  } catch (e) {
    toast.error(e?.message || '创建项目失败')
  } finally {
    creating.value = false
  }
}
</script>

<style scoped>
.quick-create {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-2);
}
.quick-create.compact {
  padding: 0;
  border: 0;
  background: transparent;
  gap: 8px;
}
.quick-create-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-1);
}
.quick-create-desc {
  margin: 0;
  font-size: 12px;
  color: var(--text-3);
  line-height: 1.45;
}
.quick-create-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.quick-create-input {
  flex: 1;
  min-width: 0;
}
</style>
