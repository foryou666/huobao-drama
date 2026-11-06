<template>
  <label
    class="studio-all-channels"
    :class="{ active: modelValue }"
    title="勾选后按当前项目/分集，从全部视频通道汇总查找"
  >
    <input
      type="checkbox"
      :checked="modelValue"
      @change="$emit('update:modelValue', $event.target.checked)"
    >
    <span>所有通道</span>
  </label>
</template>

<script setup>
defineProps({
  modelValue: { type: Boolean, default: false },
})
defineEmits(['update:modelValue'])
</script>

<style scoped>
.studio-all-channels {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  flex-shrink: 0;
}

.studio-all-channels input {
  width: 14px;
  height: 14px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}

.studio-all-channels.active {
  border-color: var(--accent);
  background: rgba(76, 125, 255, 0.1);
  color: var(--accent-text);
}
</style>
