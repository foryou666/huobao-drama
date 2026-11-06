<script setup>
/** /infinite-canvas 软路由误入时：整页硬跳静态 hash 入口（不再绕 go-canvas，缩短跳转链） */
import { INFINITE_CANVAS_ENTRY, openInfiniteCanvasHard } from '~/utils/open-infinite-canvas.js'

useHead({ title: '正在打开无限画布…' })

if (import.meta.client) {
  const key = '__ic_bounce_ts'
  let recent = false
  try {
    const prev = Number(sessionStorage.getItem(key) || 0)
    recent = Date.now() - prev < 3000
    sessionStorage.setItem(key, String(Date.now()))
  } catch {
    /* ignore */
  }
  if (!recent) {
    window.location.replace(INFINITE_CANVAS_ENTRY)
  }
}
</script>

<template>
  <div class="ic-bounce">
    <p>正在打开无限画布…</p>
    <p>
      <a :href="INFINITE_CANVAS_ENTRY" @click.prevent="openInfiniteCanvasHard()">
        如果没有自动跳转，请点这里
      </a>
    </p>
  </div>
</template>

<style scoped>
.ic-bounce {
  min-height: 40vh;
  display: grid;
  place-content: center;
  gap: 12px;
  text-align: center;
  color: var(--text-secondary, #888);
  font-size: 14px;
}
</style>
