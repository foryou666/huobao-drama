<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="studio-prompt-overwrite-overlay"
      @mousedown="onOverlayMouseDown"
      @click="onOverlayClick"
    >
      <div
        class="studio-prompt-overwrite-dialog card"
        role="dialog"
        aria-labelledby="studio-prompt-overwrite-title"
        aria-describedby="studio-prompt-overwrite-desc"
      >
        <h3 id="studio-prompt-overwrite-title" class="studio-prompt-overwrite-title">
          {{ title }}
        </h3>
        <p id="studio-prompt-overwrite-desc" class="dim studio-prompt-overwrite-desc">
          {{ description }}
        </p>
        <div class="studio-prompt-overwrite-actions">
          <button type="button" class="btn" @click="emitCancel">{{ cancelLabel }}</button>
          <button type="button" class="btn btn-primary" @click="emitConfirm">{{ confirmLabel }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { useOverlayDismiss } from '~/composables/useOverlayDismiss'

defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '是否覆盖输入框中的已有提示词？' },
  description: {
    type: String,
    default: '确定后将填入该视频的提示词与参考素材；选择「不覆盖」则仅切换上方大视频预览。',
  },
  cancelLabel: { type: String, default: '不覆盖' },
  confirmLabel: { type: String, default: '确定' },
})

const emit = defineEmits(['confirm', 'cancel'])

function emitConfirm() {
  emit('confirm')
}

function emitCancel() {
  emit('cancel')
}

const { onOverlayMouseDown, onOverlayClick } = useOverlayDismiss(emitCancel)
</script>

<style scoped>
.studio-prompt-overwrite-overlay {
  position: fixed;
  inset: 0;
  z-index: 12400;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
  background: rgba(15, 23, 42, 0.42);
}

.studio-prompt-overwrite-dialog {
  width: min(420px, 100%);
  padding: 22px 24px 20px;
  box-shadow: var(--shadow-elevated);
}

.studio-prompt-overwrite-title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--text-0);
  line-height: 1.45;
}

.studio-prompt-overwrite-desc {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.55;
}

.studio-prompt-overwrite-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
</style>
