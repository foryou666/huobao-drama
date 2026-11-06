<template>
  <Teleport to="body">
    <div
      v-if="open && src"
      class="studio-video-player-overlay"
      @mousedown="onOverlayMouseDown"
      @click="onOverlayClick"
    >
      <div
        class="studio-video-player-dialog card"
        role="dialog"
        aria-modal="true"
        :aria-label="title || '视频播放'"
        @click.stop
      >
        <header class="studio-video-player-head">
          <span class="studio-video-player-title">{{ title || '视频播放' }}</span>
          <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">关闭</button>
        </header>
        <div class="studio-video-player-body">
          <video
            :key="src"
            class="studio-video-player-el"
            :src="src"
            controls
            autoplay
            playsinline
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { onMounted, onUnmounted, watch } from 'vue'
import { useOverlayDismiss } from '~/composables/useOverlayDismiss'

const props = defineProps({
  open: { type: Boolean, default: false },
  src: { type: String, default: '' },
  title: { type: String, default: '' },
})

const emit = defineEmits(['close'])

function close() {
  emit('close')
}

const { onOverlayMouseDown, onOverlayClick } = useOverlayDismiss(close)

function onKeydown(event) {
  if (event.key === 'Escape' && props.open) close()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

watch(
  () => props.open,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  },
)

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<style scoped>
.studio-video-player-overlay {
  position: fixed;
  inset: 0;
  z-index: 12100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px 16px;
  background: rgba(0, 0, 0, 0.78);
}

.studio-video-player-dialog {
  width: min(960px, 100%);
  max-height: 92vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.studio-video-player-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}

.studio-video-player-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-0);
}

.studio-video-player-body {
  padding: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #05070c;
}

.studio-video-player-el {
  width: 100%;
  max-height: 78vh;
  border-radius: 8px;
  background: #000;
}
</style>
