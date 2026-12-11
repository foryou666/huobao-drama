<template>
  <div class="page reader-status">
    <p class="dim">正在打开试读…</p>
  </div>
</template>

<script setup>
/** 兼容旧链接：/ip-library/:id → 工场首页并自动打开试读 */
const route = useRoute()
const router = useRouter()

onMounted(() => {
  const id = route.params.id
  router.replace({ path: '/ip-library', query: { open: String(id || '') } })
})
</script>

<style scoped>
.reader-status {
  padding: 48px 20px;
  text-align: center;
}
</style>
