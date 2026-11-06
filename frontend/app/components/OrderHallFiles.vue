<template>
  <div class="ohf">
    <ul v-if="modelValue.length" class="ohf-list">
      <li v-for="(item, index) in modelValue" :key="item.path" class="ohf-item">
        <video v-if="item.kind === 'video'" :src="item.url" class="ohf-thumb" preload="metadata" muted />
        <img v-else-if="item.kind === 'image'" :src="item.url" class="ohf-thumb" alt="" />
        <span v-else class="ohf-thumb ohf-doc">文档</span>
        <a :href="item.url" target="_blank" rel="noopener" class="ohf-name">{{ item.name || item.path.split('/').pop() }}</a>
        <button v-if="!readonly" type="button" class="ohf-remove" @click="remove(index)">移除</button>
      </li>
    </ul>
    <p v-else-if="readonly" class="ohf-empty">没有文件</p>
    <label v-if="!readonly && modelValue.length < max" class="ohf-add" :class="{ busy: uploading }">
      <input type="file" :accept="accept" multiple :disabled="uploading" @change="onPick" />
      <span>{{ uploading ? `上传中 ${progress}%` : addLabel }}</span>
    </label>
    <p v-if="error" class="ohf-error">{{ error }}</p>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { orderHallAPI } from '~/composables/useApi'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  kind: { type: String, required: true },
  accept: { type: String, default: 'video/*,image/*' },
  max: { type: Number, default: 9 },
  readonly: { type: Boolean, default: false },
  addLabel: { type: String, default: '添加文件' },
})
const emit = defineEmits(['update:modelValue'])

const uploading = ref(false)
const progress = ref(0)
const error = ref('')

function remove(index) {
  const next = [...props.modelValue]
  next.splice(index, 1)
  emit('update:modelValue', next)
}

async function onPick(event) {
  const files = [...(event.target.files || [])].slice(0, props.max - props.modelValue.length)
  event.target.value = ''
  if (!files.length) return
  uploading.value = true
  error.value = ''
  const next = [...props.modelValue]
  try {
    for (const file of files) {
      progress.value = 0
      const saved = await orderHallAPI.upload(file, props.kind, { onProgress: (p) => { progress.value = p } })
      next.push({ path: saved.path, url: saved.url, name: saved.name, kind: saved.kind })
      emit('update:modelValue', [...next])
    }
  } catch (err) {
    error.value = err?.message || '上传失败'
  } finally {
    uploading.value = false
  }
}
</script>

<style scoped>
.ohf { display: grid; gap: 8px; }
.ohf-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.ohf-item { display: flex; align-items: center; gap: 10px; padding: 6px; border: 1px solid var(--border); border-radius: 10px; background: var(--bg-2); }
.ohf-thumb { width: 64px; height: 40px; object-fit: cover; border-radius: 6px; background: #000; flex: none; }
.ohf-doc { display: grid; place-items: center; font-size: 12px; color: var(--text-2); background: var(--bg-1); }
.ohf-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-1); font-size: 13px; }
.ohf-remove { border: 0; background: transparent; color: var(--text-2); cursor: pointer; font-size: 12px; }
.ohf-add { position: relative; display: inline-flex; align-items: center; justify-content: center; padding: 8px 14px; border: 1px dashed var(--border); border-radius: 10px; color: var(--accent-text); cursor: pointer; font-size: 13px; width: fit-content; }
.ohf-add.busy { opacity: 0.7; cursor: progress; }
.ohf-add input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.ohf-empty { margin: 0; color: var(--text-2); font-size: 13px; }
.ohf-error { margin: 0; color: #f87171; font-size: 13px; }
</style>
