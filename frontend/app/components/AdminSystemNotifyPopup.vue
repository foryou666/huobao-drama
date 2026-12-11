<template>
  <Teleport to="body">
    <div v-if="visibleStack.length" class="admin-sys-notify-stack" aria-live="polite">
      <div
        v-for="item in visibleStack"
        :key="item.id"
        class="admin-sys-notify-card"
        :class="`level-${item.level || 'info'}`"
      >
        <div class="admin-sys-notify-head">
          <strong>{{ item.title }}</strong>
          <button type="button" class="admin-sys-notify-close" @click="dismiss(item)">×</button>
        </div>
        <pre class="admin-sys-notify-body">{{ item.body }}</pre>
        <div class="admin-sys-notify-actions">
          <button type="button" class="btn btn-sm" @click="dismiss(item)">知道了</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { adminNotifyAPI } from '~/composables/useApi'

const { user, isAdmin } = useAuth()

const popupEnabled = ref(true)
const stack = ref([])
const seenIds = ref(new Set())
let timer = null
let polling = false

const visibleStack = computed(() => stack.value.slice(0, 3))

async function poll() {
  if (!isAdmin.value || !user.value?.id || polling) return
  polling = true
  try {
    const res = await adminNotifyAPI.inbox({ unread: true, limit: 10 })
    popupEnabled.value = res?.popup_enabled !== false
    if (!popupEnabled.value) {
      stack.value = []
      return
    }
    const items = Array.isArray(res?.items) ? res.items : []
    const fresh = []
    for (const item of items) {
      const id = Number(item.id)
      if (!id || seenIds.value.has(id)) continue
      seenIds.value.add(id)
      fresh.push(item)
    }
    if (fresh.length) {
      // 新的放上面
      stack.value = [...fresh, ...stack.value].slice(0, 5)
    }
  } catch {
    /* 静默：未登录/网络抖动不打扰 */
  } finally {
    polling = false
  }
}

async function dismiss(item) {
  const id = Number(item?.id)
  stack.value = stack.value.filter(row => Number(row.id) !== id)
  if (!id) return
  try {
    await adminNotifyAPI.markRead({ ids: [id] })
  } catch {
    /* ignore */
  }
}

function start() {
  stop()
  if (!isAdmin.value) return
  void poll()
  timer = setInterval(() => { void poll() }, 30_000)
}

function stop() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

watch(isAdmin, (v) => {
  if (v) start()
  else {
    stop()
    stack.value = []
  }
})

onMounted(() => {
  if (isAdmin.value) start()
})

onBeforeUnmount(stop)
</script>

<style scoped>
.admin-sys-notify-stack {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 12000;
  display: flex;
  flex-direction: column-reverse;
  gap: 10px;
  width: min(360px, calc(100vw - 24px));
  pointer-events: none;
}
.admin-sys-notify-card {
  pointer-events: auto;
  border-radius: 12px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(15, 18, 24, 0.94);
  color: #e8edf7;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
  padding: 12px 14px;
  backdrop-filter: blur(8px);
}
.admin-sys-notify-card.level-warning {
  border-color: rgba(245, 158, 11, 0.55);
}
.admin-sys-notify-card.level-critical {
  border-color: rgba(239, 68, 68, 0.6);
}
.admin-sys-notify-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.admin-sys-notify-close {
  border: 0;
  background: transparent;
  color: #94a3b8;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}
.admin-sys-notify-body {
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  color: #cbd5e1;
  max-height: 160px;
  overflow: auto;
}
.admin-sys-notify-actions {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
}
</style>
