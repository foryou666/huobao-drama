<template>
  <div v-if="videoId" class="rh-erase" :class="{ compact }" @click.stop>
    <div class="rh-erase-actions">
      <template v-if="isCompleted">
        <button
          v-if="!hideDownload"
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="downloading"
          @click="downloadErased"
        >
          {{ downloading ? '下载中…' : downloadLabel }}
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="submitting"
          @click="onEraseClick"
        >
          {{ submitting ? '提交中…' : retryLabel }}
        </button>
      </template>
      <button
        v-else
        type="button"
        class="btn btn-sm btn-primary rh-erase-btn"
        :class="{ 'is-busy': isActive, 'is-failed': job?.status === 'failed' }"
        :disabled="submitting || isActive"
        :title="tipText"
        @click="onEraseClick"
      >
        {{ submitting ? '提交中…' : eraseButtonLabel }}
      </button>
    </div>

    <div v-if="!compact && isActive" class="rh-erase-progress">
      <div class="rh-erase-progress-head">
        <span>{{ progressTitle }}</span>
        <span class="mono">{{ Math.max(0, Math.min(100, Number(job?.progress) || 0)) }}%</span>
      </div>
      <div v-if="job?.status !== 'queued'" class="rh-erase-progress-track">
        <div
          class="rh-erase-progress-bar"
          :style="{ width: `${Math.max(0, Math.min(100, Number(job?.progress) || 0))}%` }"
        />
      </div>
    </div>

    <p v-else-if="!compact && job?.status === 'failed'" class="rh-erase-error">
      {{ job.error_msg || '去字幕失败' }}
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { videoUpscaleAPI } from '~/composables/useApi'
import { mediaDisplayUrl } from '~/utils/media-url.js'
import { downloadMediaFile } from '~/utils/download-media.js'

const ACTIVE = new Set(['queued', 'uploading', 'processing'])

const props = defineProps({
  videoId: { type: Number, required: true },
  /** ltx = 原 LTX2.3；volc_pro = 火山精细版 */
  engine: { type: String, default: 'ltx' },
  initialJob: { type: Object, default: null },
  /** 卡片上更紧凑 */
  compact: { type: Boolean, default: false },
  /** 预览栏已统一下载入口时隐藏本组件下载按钮 */
  hideDownload: { type: Boolean, default: false },
})

const emit = defineEmits(['updated'])

const job = ref(props.initialJob || null)
const submitting = ref(false)
const downloading = ref(false)
let pollTimer = null

const engineKey = computed(() => (props.engine === 'volc_pro' ? 'volc_pro' : 'ltx'))
const engineLabel = computed(() => (engineKey.value === 'volc_pro' ? '火山去字幕' : 'LTX去字幕'))
const tipText = computed(() =>
  engineKey.value === 'volc_pro'
    ? '火山官方 AI MediaKit 精细版去字幕，按视频秒数扣积分（需 MEDIAKIT_API_KEY）'
    : 'RunningHub LTX2.3 去字幕，按视频秒数扣积分',
)

const isActive = computed(() => ACTIVE.has(String(job.value?.status || '')))
const isCompleted = computed(() =>
  job.value?.status === 'completed' && !!(job.value?.output_video_url || job.value?.output_video_path),
)

const eraseButtonLabel = computed(() => {
  if (job.value?.status === 'failed') return `重试${engineLabel.value}`
  if (isActive.value) return `${engineLabel.value}中`
  return engineLabel.value
})
const retryLabel = computed(() => `再次${engineLabel.value}`)
const downloadLabel = computed(() => `下载${engineLabel.value}`)

const progressTitle = computed(() => {
  const st = job.value?.status
  if (st === 'queued') return '排队中'
  if (st === 'uploading') return '提交中'
  return `${engineLabel.value}中`
})

function sameJobSnapshot(a, b) {
  if (!a && !b) return true
  if (!a || !b) return false
  return (
    a.id === b.id
    && a.status === b.status
    && Number(a.progress || 0) === Number(b.progress || 0)
    && (a.output_video_url || '') === (b.output_video_url || '')
    && (a.output_video_path || '') === (b.output_video_path || '')
    && (a.error_msg || '') === (b.error_msg || '')
  )
}

function notifyUpdated(next) {
  if (!next) return
  emit('updated', { ...next, _engine: engineKey.value })
}

function applyJob(next, { emitUpdate = false } = {}) {
  if (!next || sameJobSnapshot(job.value, next)) return
  job.value = next
  if (ACTIVE.has(String(next.status || ''))) startPoll()
  else stopPoll()
  if (emitUpdate) notifyUpdated(next)
}

// 只从父级灌入状态，禁止再 emit 回去（否则列表页会和父 map 互相刷卡死）
watch(() => props.initialJob, (v) => {
  if (v) applyJob(v, { emitUpdate: false })
})

async function refreshJob() {
  if (!job.value?.id) return
  try {
    const res = await videoUpscaleAPI.get(job.value.id)
    if (!res) return
    const prev = String(job.value?.status || '')
    applyJob(res, { emitUpdate: true })
    if (ACTIVE.has(prev) && !ACTIVE.has(String(res.status || ''))) {
      if (res.status === 'completed') toast.success(`视频 #${props.videoId} ${engineLabel.value}完成`)
      else if (res.status === 'failed') toast.error(res.error_msg || `${engineLabel.value}失败`)
    }
  } catch {
    /* ignore */
  }
}

function startPoll() {
  if (pollTimer) return
  pollTimer = setInterval(() => { void refreshJob() }, 4000)
}

function stopPoll() {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = null
}

async function onEraseClick() {
  if (submitting.value) return
  if (isActive.value) {
    toast.info(`${engineLabel.value}进行中，请稍候`)
    return
  }
  if (!window.confirm(`确认对视频 #${props.videoId} 使用「${engineLabel.value}」？\n\n${tipText.value}`)) return

  submitting.value = true
  try {
    const res = await videoUpscaleAPI.subtitleEraseFromGeneration(props.videoId, engineKey.value)
    const next = res?.item || res
    if (next) applyJob(next, { emitUpdate: true })
    if (res?.reused) toast.info(`已有进行中的${engineLabel.value}任务，继续跟踪`)
    else toast.success(`已提交${engineLabel.value}`)
  } catch (err) {
    toast.error(err?.message || `提交${engineLabel.value}失败`)
  } finally {
    submitting.value = false
  }
}

async function downloadErased() {
  if (downloading.value) return
  const path = job.value?.output_video_path || job.value?.output_video_url || ''
  if (!path) {
    toast.error('暂无可下载文件')
    return
  }
  downloading.value = true
  try {
    const suffix = engineKey.value === 'volc_pro' ? 'volc-erase' : 'ltx-erase'
    await downloadMediaFile(path, `video-${props.videoId}-${suffix}.mp4`, {
      playUrl: mediaDisplayUrl(path) || '',
    })
    toast.success('开始下载去字幕视频')
  } catch (err) {
    toast.error(err?.message || '下载失败')
  } finally {
    downloading.value = false
  }
}

onMounted(() => {
  if (isActive.value) startPoll()
})

onUnmounted(() => {
  stopPoll()
})
</script>

<style scoped>
.rh-erase {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rh-erase.compact {
  gap: 4px;
}
.rh-erase-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}
.rh-erase-btn.is-busy {
  opacity: 0.85;
}
.rh-erase-btn.is-failed {
  border-color: #dc2626;
  color: #b91c1c;
}
.rh-erase-progress {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rh-erase-progress-head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted, #888);
}
.rh-erase-progress-track {
  height: 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  overflow: hidden;
}
.rh-erase-progress-bar {
  height: 100%;
  background: #2563eb;
  transition: width 0.3s ease;
}
.rh-erase-error {
  margin: 0;
  font-size: 12px;
  color: #b91c1c;
}
</style>
