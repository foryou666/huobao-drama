<template>
  <div class="dist-access">
    <div v-if="ready && !isAdmin" class="dist-locked">
      <p>暂无权限，请联系对接商务开通。</p>
    </div>
    <NuxtPage v-else-if="ready && isAdmin" />
  </div>
</template>

<script setup>
import { useAuth } from '~/composables/useAuth'

const { ready, isAdmin } = useAuth()
</script>

<style scoped>
.dist-access {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  max-height: 100% !important;
  width: 100%;
  display: flex !important;
  flex-direction: column !important;
  overflow: hidden !important;
}
.dist-locked {
  margin: auto;
  padding: 48px 24px;
  color: var(--text-1);
  font-size: 16px;
  line-height: 1.6;
  text-align: center;
}
.dist-locked p { margin: 0; }
</style>
