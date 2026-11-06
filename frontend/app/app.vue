<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <Toaster position="top-right" :duration="3000" :theme="theme" />
</template>

<script setup>
import { Toaster } from 'vue-sonner'

const { user } = useAuth()
const { theme, syncFromUser } = useColorTheme()

watch(user, (next) => syncFromUser(next), { immediate: true })
</script>

<style>
@import url('./assets/studio.css');
</style>
