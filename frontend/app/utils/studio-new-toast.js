import { ref } from 'vue'

const visible = ref(false)
const message = ref('')
const kind = ref('success')

let hideTimer = null

function clearHideTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}

function showStudioNewToast(text, type = 'success', duration = 3600) {
  clearHideTimer()
  message.value = String(text || '')
  kind.value = type === 'error' || type === 'warning' ? type : 'success'
  visible.value = true
  hideTimer = setTimeout(() => {
    visible.value = false
    hideTimer = null
  }, Math.max(1800, Number(duration) || 3600))
}

export function studioNewToastSuccess(text, duration) {
  showStudioNewToast(text, 'success', duration)
}

export function studioNewToastError(text, duration) {
  showStudioNewToast(text, 'error', duration ?? 4800)
}

export function studioNewToastWarning(text, duration) {
  showStudioNewToast(text, 'warning', duration)
}

export function dismissStudioNewToast() {
  clearHideTimer()
  visible.value = false
}

export function useStudioNewToastState() {
  return { visible, message, kind }
}
