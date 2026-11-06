<template>
  <div class="ep-pick" ref="rootRef">
    <button
      type="button"
      class="ep-pick-trigger"
      :class="{ open: panelOpen, disabled: !visibleEpisodes.length }"
      :disabled="disabled || !visibleEpisodes.length"
      @click.stop="togglePanel"
    >
      <span class="ep-pick-label">{{ triggerLabel }}</span>
      <span class="ep-pick-caret" aria-hidden="true">▾</span>
    </button>

    <Teleport to="body">
      <div
        v-if="panelOpen"
        class="ep-pick-panel"
        :class="placement === 'bottom' ? 'is-bottom' : 'is-top'"
        :style="panelStyle"
        @click.stop
      >
        <div class="ep-pick-head">
          <span>选集</span>
          <span class="mono dim">{{ visibleEpisodes.length }} 集</span>
          <button type="button" class="ep-pick-close" @click="closePanel">关闭</button>
        </div>
        <button
          v-if="allowAll"
          type="button"
          class="ep-pick-all"
          :class="{ active: isAllSelected }"
          @click="pickAll"
        >
          查看全集
        </button>
        <div class="ep-pick-grid">
          <button
            v-for="ep in visibleEpisodes"
            :key="ep.id"
            type="button"
            class="ep-pick-cell"
            :class="{ active: !isAllSelected && Number(ep.episode_number) === Number(selectedNumber) }"
            @click="pickEpisode(ep)"
          >
            {{ ep.episode_number }}
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { episodeNumberTag, visibleProductionEpisodes } from '~/utils/episode-badge'

const props = defineProps({
  episodes: { type: Array, default: () => [] },
  /** 0 / null = 全集（仅 allowAll 时有效） */
  episodeNumber: { type: Number, default: null },
  disabled: { type: Boolean, default: false },
  placeholder: { type: String, default: '选集' },
  /** top：面板在按钮上方（底部 composer）；bottom：面板在按钮下方（页头筛选） */
  placement: { type: String, default: 'top' },
  /** 筛选栏：允许「查看全集」 */
  allowAll: { type: Boolean, default: false },
})

const emit = defineEmits(['update:episodeNumber', 'update:episodeId', 'change'])

const rootRef = ref(null)
const panelOpen = ref(false)
const panelStyle = ref({})

const visibleEpisodes = computed(() => visibleProductionEpisodes(props.episodes))

const isAllSelected = computed(() => {
  if (!props.allowAll) return false
  const n = Number(props.episodeNumber)
  return !Number.isFinite(n) || n <= 0
})

const triggerLabel = computed(() => {
  if (!visibleEpisodes.value.length) return props.placeholder
  if (isAllSelected.value) return '全集'
  const n = Number(props.episodeNumber)
  if (!Number.isFinite(n) || n <= 0) return props.placeholder || '未分集'
  return episodeNumberTag(n) || props.placeholder
})

const selectedNumber = computed(() => {
  const n = Number(props.episodeNumber)
  if (Number.isFinite(n) && n > 0) return Math.floor(n)
  return null
})

function closePanel() {
  panelOpen.value = false
}

function updatePanelPosition() {
  const el = rootRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const width = Math.min(420, Math.max(280, window.innerWidth - 24))
  let left = rect.left
  if (left + width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - width - 12)
  if (left < 12) left = 12

  if (props.placement === 'bottom') {
    panelStyle.value = {
      position: 'fixed',
      top: `${Math.round(rect.bottom + 8)}px`,
      left: `${Math.round(left)}px`,
      width: `${width}px`,
      maxHeight: `${Math.max(180, Math.min(420, window.innerHeight - rect.bottom - 20))}px`,
    }
  } else {
    panelStyle.value = {
      position: 'fixed',
      bottom: `${Math.round(window.innerHeight - rect.top + 8)}px`,
      left: `${Math.round(left)}px`,
      width: `${width}px`,
      maxHeight: `${Math.max(180, Math.min(420, rect.top - 20))}px`,
    }
  }
}

async function togglePanel() {
  if (props.disabled || !visibleEpisodes.value.length) return
  if (panelOpen.value) {
    closePanel()
    return
  }
  panelOpen.value = true
  await nextTick()
  updatePanelPosition()
}

function pickAll() {
  emit('update:episodeNumber', null)
  emit('update:episodeId', null)
  emit('change', { episode_number: null, episode_id: null })
  closePanel()
}

function pickEpisode(ep) {
  const num = Number(ep?.episode_number ?? ep?.episodeNumber)
  const id = Number(ep?.id)
  if (!Number.isFinite(num) || num <= 0 || num >= 900) return
  emit('update:episodeNumber', Math.floor(num))
  if (Number.isFinite(id) && id > 0) emit('update:episodeId', id)
  emit('change', { episode_number: Math.floor(num), episode_id: id })
  closePanel()
}

function onDocClick(e) {
  if (!panelOpen.value) return
  const root = rootRef.value
  if (root && root.contains(e.target)) return
  const panel = e.target?.closest?.('.ep-pick-panel')
  if (panel) return
  closePanel()
}

function onReposition() {
  if (!panelOpen.value) return
  updatePanelPosition()
}

watch(() => props.episodes, (list) => {
  if (!list?.length) closePanel()
})

onMounted(() => {
  document.addEventListener('click', onDocClick)
  window.addEventListener('resize', onReposition)
  window.addEventListener('scroll', onReposition, true)
})

onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  window.removeEventListener('resize', onReposition)
  window.removeEventListener('scroll', onReposition, true)
})
</script>

<style scoped>
.ep-pick {
  position: relative;
  display: inline-flex;
  min-width: 0;
}

.ep-pick-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 96px;
  max-width: 160px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  font-size: 12px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.ep-pick-trigger:hover:not(:disabled) {
  border-color: var(--accent);
}

.ep-pick-trigger.open {
  border-color: var(--accent);
  background: rgba(76, 125, 255, 0.1);
}

.ep-pick-trigger.disabled,
.ep-pick-trigger:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ep-pick-label {
  flex: 1;
  min-width: 0;
  text-align: left;
  white-space: nowrap;
}

.ep-pick-caret {
  font-size: 10px;
  opacity: 0.7;
  transition: transform 0.15s;
}

.ep-pick-trigger.open .ep-pick-caret {
  transform: rotate(180deg);
}
</style>

<style>
/* Teleported panel — unscoped so body children get styles */
.ep-pick-panel {
  z-index: 12000;
  padding: 10px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: hidden;
  box-sizing: border-box;
}

.ep-pick-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-1);
  flex-shrink: 0;
}

.ep-pick-head .mono {
  font-weight: 400;
  color: var(--text-3);
}

.ep-pick-close {
  margin-left: auto;
  border: 0;
  background: none;
  color: var(--accent);
  font-size: 12px;
  cursor: pointer;
}

.ep-pick-all {
  flex-shrink: 0;
  width: 100%;
  min-height: 34px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ep-pick-all:hover {
  border-color: var(--accent);
  color: var(--accent-text);
}

.ep-pick-all.active {
  border-color: var(--accent);
  background: rgba(76, 125, 255, 0.18);
  color: var(--accent-text);
}

.ep-pick-grid {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 6px;
  overflow: auto;
  min-height: 0;
  flex: 1 1 auto;
  padding: 2px;
}

.ep-pick-cell {
  min-height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.12s, background 0.12s, color 0.12s;
}

.ep-pick-cell:hover {
  border-color: var(--accent);
  color: var(--accent-text);
}

.ep-pick-cell.active {
  border-color: var(--accent);
  background: rgba(76, 125, 255, 0.18);
  color: var(--accent-text);
}

@media (max-width: 520px) {
  .ep-pick-grid {
    grid-template-columns: repeat(8, minmax(0, 1fr));
  }
}
</style>
