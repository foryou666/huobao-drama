<template>
  <div
    ref="rootRef"
    class="studio-status-dropdown"
    :class="{ open }"
  >
    <button
      type="button"
      class="studio-tab studio-status-trigger active"
      :class="{ open }"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="toggle"
    >
      {{ current.label }}
      <span class="mono">{{ countFor(current.id) }}</span>
      <svg class="studio-status-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </button>
    <div v-if="open" class="studio-status-menu" role="menu">
      <button
        v-for="tab in menuTabs"
        :key="tab.id"
        type="button"
        class="studio-status-item"
        :class="{ active: status === tab.id }"
        role="menuitem"
        @click="pick(tab.id)"
      >
        {{ tab.label }}
        <span class="mono">{{ countFor(tab.id) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'

const props = defineProps({
  status: { type: String, default: 'all' },
  countFor: { type: Function, default: () => 0 },
})

const emit = defineEmits(['change'])

const STATUS_TABS = [
  { id: 'all', label: '全部' },
  { id: 'completed', label: '已完成' },
  { id: 'processing', label: '生成中' },
  { id: 'failed', label: '失败' },
]

const open = ref(false)
const rootRef = ref(null)

const current = computed(() =>
  STATUS_TABS.find((tab) => tab.id === props.status) || STATUS_TABS[0],
)

const menuTabs = computed(() =>
  props.status === 'all'
    ? STATUS_TABS.filter((tab) => tab.id !== 'all')
    : STATUS_TABS,
)

function toggle() {
  open.value = !open.value
}

function pick(id) {
  open.value = false
  if (props.status === id) return
  emit('change', id)
}

function onPointerDown(event) {
  if (!open.value) return
  if (rootRef.value?.contains(event.target)) return
  open.value = false
}

function onKeydown(event) {
  if (event.key === 'Escape') open.value = false
}

watch(open, (isOpen) => {
  if (isOpen) {
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('keydown', onKeydown)
  }
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.studio-status-dropdown {
  position: relative;
  flex-shrink: 0;
}
.studio-status-trigger {
  gap: 5px;
}
.studio-status-chevron {
  opacity: 0.55;
  transition: transform 0.18s var(--ease-out);
}
.studio-status-dropdown.open .studio-status-chevron {
  transform: rotate(180deg);
}
.studio-status-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 40;
  min-width: 148px;
  padding: 6px;
  border-radius: calc(var(--radius) + 2px);
  border: 1px solid var(--border);
  background: var(--bg-1);
  box-shadow: var(--shadow-card, 0 8px 24px rgba(0, 0, 0, 0.18));
}
.studio-status-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: var(--radius);
  background: transparent;
  color: var(--text-1);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}
.studio-status-item:hover {
  background: var(--bg-hover);
  color: var(--text-0);
}
.studio-status-item.active {
  background: var(--accent-bg);
  color: var(--accent-text);
}
.studio-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
}
.studio-tab.active {
  border-color: var(--accent);
  background: var(--accent-bg);
  color: var(--accent-text);
}
</style>
