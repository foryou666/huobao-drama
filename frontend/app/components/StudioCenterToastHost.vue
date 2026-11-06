<template>
  <Teleport to="body">
    <Transition name="studio-center-toast">
      <div
        v-if="visible"
        class="studio-center-toast-layer"
        role="status"
        aria-live="polite"
        @click="dismissStudioNewToast"
      >
        <div
          class="studio-center-toast card"
          :class="`is-${kind}`"
          @click.stop
        >
          <span class="studio-center-toast-icon" aria-hidden="true">{{ iconForKind }}</span>
          <p class="studio-center-toast-message">{{ message }}</p>
          <button
            type="button"
            class="studio-center-toast-close"
            aria-label="关闭"
            @click="dismissStudioNewToast"
          >
            ×
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed } from 'vue'
import { dismissStudioNewToast, useStudioNewToastState } from '~/utils/studio-new-toast.js'

const { visible, message, kind } = useStudioNewToastState()

const iconForKind = computed(() => {
  if (kind.value === 'error') return '!'
  if (kind.value === 'warning') return '…'
  return '✓'
})
</script>

<style scoped>
.studio-center-toast-layer {
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  pointer-events: none;
}

.studio-center-toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: min(440px, calc(100vw - 32px));
  padding: 16px 18px;
  border-radius: 16px;
  border: 1px solid transparent;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(10px);
}

.studio-center-toast.is-success {
  background: linear-gradient(180deg, rgba(34, 197, 94, 0.16) 0%, rgba(22, 163, 74, 0.1) 100%);
  border-color: rgba(74, 222, 128, 0.45);
}

.studio-center-toast.is-error {
  background: linear-gradient(180deg, rgba(251, 113, 133, 0.18) 0%, rgba(244, 63, 94, 0.1) 100%);
  border-color: rgba(251, 113, 133, 0.42);
}

.studio-center-toast.is-warning {
  background: linear-gradient(180deg, rgba(251, 191, 36, 0.18) 0%, rgba(245, 158, 11, 0.1) 100%);
  border-color: rgba(251, 191, 36, 0.42);
}

.studio-center-toast-icon {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
}

.is-success .studio-center-toast-icon {
  color: #166534;
  background: rgba(134, 239, 172, 0.55);
}

.is-error .studio-center-toast-icon {
  color: #9f1239;
  background: rgba(254, 205, 211, 0.72);
}

.is-warning .studio-center-toast-icon {
  color: #92400e;
  background: rgba(253, 230, 138, 0.72);
}

.studio-center-toast-message {
  flex: 1;
  margin: 2px 0 0;
  font-size: 15px;
  line-height: 1.55;
  color: var(--text-0);
  word-break: break-word;
}

.studio-center-toast-close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.06);
  color: var(--text-1);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.studio-center-toast-close:hover {
  background: rgba(15, 23, 42, 0.12);
}

.studio-center-toast-enter-active,
.studio-center-toast-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.studio-center-toast-enter-from,
.studio-center-toast-leave-to {
  opacity: 0;
}

.studio-center-toast-enter-from .studio-center-toast,
.studio-center-toast-leave-to .studio-center-toast {
  transform: translateY(10px) scale(0.96);
}

.studio-center-toast-enter-active .studio-center-toast,
.studio-center-toast-leave-active .studio-center-toast {
  transition: transform 0.22s ease;
}
</style>
