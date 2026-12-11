<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="ch10-countdown-banner" aria-live="polite">
      <div class="ch10-countdown-copy">
        <p class="ch10-countdown-kicker">通道10 · 星火社区</p>
        <h2 class="ch10-countdown-title">到期倒计时</h2>
        <p class="ch10-countdown-deadline">到期时间：2026年12月16日</p>
      </div>
      <div class="ch10-countdown-digits">
        <template v-if="ch10Countdown.expired">
          <span class="ch10-countdown-expired">已到期</span>
        </template>
        <template v-else>
          <div class="ch10-countdown-block">
            <strong>{{ ch10Countdown.days }}</strong>
            <span>天</span>
          </div>
          <div class="ch10-countdown-sep">:</div>
          <div class="ch10-countdown-block">
            <strong>{{ ch10Countdown.hours }}</strong>
            <span>小时</span>
          </div>
        </template>
      </div>
      <p class="ch10-countdown-remain">
        <template v-if="ch10Countdown.expired">请尽快续期或切换备用通道</template>
        <template v-else>还差 {{ ch10Countdown.days }} 天 {{ ch10Countdown.hours }} 小时</template>
      </p>
    </div>

    <div class="settings-head">
      <h2 class="settings-title">生成视频(新)</h2>
      <p class="settings-desc">
        控制用户在「生成视频(新)」页提交任务时使用的上游通道。用户端不可自行切换；默认通道4。
        历史列表展示各通道视频（不含通道12），并可按来源通道筛选。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">上游切换</div>
          <div class="setup-title">当前生成上游</div>
          <div class="setup-desc">
            切换后立即对所有用户生效。可选通道 2 / 4 / 5 / 10。
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" :disabled="loading" @click="loadOptions">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>

      <p v-if="error" class="aistarslab-remote-error">{{ error }}</p>
      <p v-else-if="loading && !channels.length" class="dim setup-desc">加载中…</p>

      <div v-if="channels.length" class="studio-upstream-list">
        <label
          v-for="ch in channels"
          :key="ch.id"
          class="studio-upstream-row"
          :class="{ active: ch.id === selectedId }"
        >
          <input
            v-model="selectedId"
            type="radio"
            name="studio-upstream"
            :value="ch.id"
            :disabled="saving"
          >
          <div class="studio-upstream-copy">
            <strong>{{ ch.label }}</strong>
            <span class="dim mono">{{ ch.provider }} · {{ ch.mode }}</span>
          </div>
          <span v-if="ch.active" class="tag">当前启用</span>
        </label>
      </div>

      <div class="studio-upstream-actions">
        <button
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="saving || !selectedId || selectedId === activeId"
          @click="save"
        >
          {{ saving ? '保存中…' : '保存并启用' }}
        </button>
        <span v-if="activeLabel" class="dim">当前：{{ activeLabel }}</span>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { videoAPI } from '~/composables/useApi'

const loading = ref(false)
const saving = ref(false)
const error = ref('')
const channels = ref([])
const selectedId = ref('10')
const activeId = ref('10')

/** 通道10合约到期：2026-12-16 当天结束（上海时区；原 11-16 延期 +30 天） */
const CH10_EXPIRES_AT = new Date('2026-12-16T23:59:59+08:00')
const ch10NowMs = ref(Date.now())
let ch10CountdownTimer = null
const ch10Countdown = computed(() => {
  const ms = CH10_EXPIRES_AT.getTime() - ch10NowMs.value
  if (ms <= 0) return { expired: true, days: 0, hours: 0 }
  const totalHours = Math.floor(ms / 3_600_000)
  return {
    expired: false,
    days: Math.floor(totalHours / 24),
    hours: totalHours % 24,
  }
})

const activeLabel = computed(() =>
  channels.value.find(item => item.id === activeId.value)?.label || '',
)

async function loadOptions() {
  loading.value = true
  error.value = ''
  try {
    const res = await videoAPI.studioOptions()
    channels.value = Array.isArray(res?.channels) ? res.channels : []
    activeId.value = String(res?.upstream_channel || '4')
    selectedId.value = activeId.value
  } catch (e) {
    error.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  if (!selectedId.value || saving.value) return
  saving.value = true
  try {
    const res = await videoAPI.setStudioUpstream(selectedId.value)
    channels.value = Array.isArray(res?.channels) ? res.channels : channels.value
    activeId.value = String(res?.upstream_channel || selectedId.value)
    selectedId.value = activeId.value
    toast.success(`已切换为${res?.upstream_label || activeLabel.value}`)
  } catch (e) {
    toast.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  ch10CountdownTimer = setInterval(() => { ch10NowMs.value = Date.now() }, 60_000)
  void loadOptions()
})
onBeforeUnmount(() => {
  if (ch10CountdownTimer) clearInterval(ch10CountdownTimer)
})
</script>

<style scoped>
.ch10-countdown-banner {
  margin: 0 0 28px;
  padding: 22px 28px;
  border-radius: 20px;
  border: 1px solid rgba(212, 120, 48, 0.35);
  background:
    radial-gradient(120% 140% at 100% 0%, rgba(255, 170, 70, 0.28), transparent 55%),
    linear-gradient(135deg, rgba(36, 22, 10, 0.96), rgba(72, 36, 12, 0.92));
  color: #fff7eb;
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) auto;
  grid-template-areas:
    "copy digits"
    "remain remain";
  gap: 12px 28px;
  align-items: center;
  box-shadow: 0 14px 36px rgba(40, 18, 4, 0.28);
}
.ch10-countdown-copy { grid-area: copy; min-width: 0; }
.ch10-countdown-kicker {
  margin: 0 0 4px;
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(255, 220, 170, 0.78);
  font-weight: 700;
}
.ch10-countdown-title {
  margin: 0;
  font-size: clamp(28px, 3.2vw, 42px);
  line-height: 1.1;
  font-weight: 800;
  letter-spacing: -0.02em;
}
.ch10-countdown-deadline {
  margin: 8px 0 0;
  font-size: 15px;
  color: rgba(255, 232, 200, 0.88);
}
.ch10-countdown-digits {
  grid-area: digits;
  display: flex;
  align-items: center;
  gap: 10px;
}
.ch10-countdown-block {
  min-width: 96px;
  padding: 14px 16px 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 220, 170, 0.28);
  text-align: center;
}
.ch10-countdown-block strong {
  display: block;
  font-size: clamp(36px, 5vw, 56px);
  line-height: 1;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
  color: #fff;
}
.ch10-countdown-block span {
  display: block;
  margin-top: 8px;
  font-size: 13px;
  font-weight: 700;
  color: rgba(255, 220, 170, 0.82);
}
.ch10-countdown-sep {
  font-size: 36px;
  font-weight: 700;
  color: rgba(255, 220, 170, 0.55);
  padding-bottom: 18px;
}
.ch10-countdown-expired {
  font-size: clamp(28px, 4vw, 44px);
  font-weight: 800;
  color: #ffb4a0;
}
.ch10-countdown-remain {
  grid-area: remain;
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: rgba(255, 236, 210, 0.95);
}

.studio-upstream-list {
  display: grid;
  gap: 8px;
  margin-top: 8px;
}

.studio-upstream-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-1);
  cursor: pointer;
}

.studio-upstream-row.active {
  border-color: var(--accent);
  background: rgba(76, 125, 255, 0.08);
}

.studio-upstream-row input {
  margin: 0;
}

.studio-upstream-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}

.studio-upstream-copy strong {
  font-size: 14px;
}

.studio-upstream-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
}

@media (max-width: 720px) {
  .ch10-countdown-banner {
    padding: 18px 16px;
    grid-template-columns: 1fr;
    grid-template-areas:
      "copy"
      "digits"
      "remain";
    gap: 14px;
  }
  .ch10-countdown-digits {
    justify-content: flex-start;
  }
  .ch10-countdown-block {
    min-width: 84px;
  }
}
</style>
