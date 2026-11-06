<script setup>
import { INFINITE_CANVAS_ENTRY, openInfiniteCanvasHard } from '~/utils/open-infinite-canvas.js'

useHead({ title: '正在打开无限画布…' })

if (import.meta.client) {
  window.location.replace(INFINITE_CANVAS_ENTRY)
}
</script>

<template>
  <div class="go-ic">
    <p>正在打开无限画布…</p>
    <p>
      <a :href="INFINITE_CANVAS_ENTRY" @click.prevent="openInfiniteCanvasHard()">
        如果没有自动跳转，请点这里
      </a>
    </p>
  </div>
</template>

<style scoped>
.go-ic {
  min-height: 40vh;
  display: grid;
  place-content: center;
  gap: 12px;
  text-align: center;
  color: var(--text-secondary, #888);
  font-size: 14px;
}
.go-ic a {
  color: var(--accent, #e8a05c);
}
</style>
