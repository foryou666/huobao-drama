<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">版本与更新</h2>
      <p class="settings-desc">
        当前前端版本与构建时间。点击下方按钮可查看完整更新记录。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">Frontend</div>
          <div class="setup-title">v{{ version }}</div>
          <div class="setup-desc">
            <template v-if="buildTime">构建于 {{ buildTime }}</template>
            <template v-else>开发构建（无构建时间戳）</template>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" @click="showChangelog = true">
          查看更新记录
        </button>
      </div>
    </section>

    <ChangelogModal
      :open="showChangelog"
      :current-version="version"
      :build-time="buildTime || undefined"
      @close="showChangelog = false"
    />
  </div>
</template>

<script setup>
import ChangelogModal from '~/components/ChangelogModal.vue'

const config = useRuntimeConfig()
const showChangelog = ref(false)

const version = computed(() => String(config.public.appVersion || '0.0.0'))
const buildTime = computed(() => {
  const raw = String(config.public.buildTime || '').trim()
  return raw && raw !== 'dev' ? raw : ''
})
</script>
