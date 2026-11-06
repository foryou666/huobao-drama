<template>
  <div v-if="videoId" class="c8-erase" :class="{ compact }" @click.stop>
    <div class="c8-erase-actions">
      <template v-if="isCompleted">
        <button
          v-if="!hideDownload"
          type="button"
          class="btn btn-sm btn-primary"
          :disabled="downloading"
          @click="downloadErased"
        >
          {{ downloading ? '下载中…' : '下载去字幕' }}
        </button>
        <button
          type="button"
          class="btn btn-sm"
          :disabled="submitting"
          @click="onEraseClick"
        >
          {{ submitting ? '提交中…' : '再次去字幕' }}
        </button>
      </template>
      <div v-else class="c8-erase-tip-wrap">
        <button
          type="button"
          class="btn btn-sm c8-erase-btn"
          :class="{ 'is-busy': isActive, 'is-failed': job?.status === 'failed' }"
          :disabled="submitting"
          :title="tipText"
          @click="onEraseClick"
        >
          <span v-if="!compact" class="c8-erase-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M15.5 4.5l4 4M4 20l5.2-1.2a2 2 0 0 0 1-.5L19.5 9.5a2.1 2.1 0 0 0 0-3L17.5 4.5a2.1 2.1 0 0 0-3 0L5.7 13.8a2 2 0 0 0-.5 1L4 20z"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M17 3.5l.8-1.2M19.5 5.5l1.2-.4M20 8l1.1.6"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
              />
            </svg>
          </span>
          {{ submitting ? '提交中…' : eraseButtonLabel }}
        </button>
        <div v-if="!compact" class="c8-erase-tip" role="tooltip">{{ tipText }}</div>
      </div>
    </div>

    <div v-if="!compact && isActive" class="c8-erase-progress">
      <div class="c8-erase-progress-head">
        <span>{{ progressTitle }}</span>
        <span class="mono">{{ Math.max(0, Math.min(100, Number(job?.progress) || 0)) }}%</span>
      </div>
      <div v-if="job?.status !== 'queued'" class="c8-erase-progress-track">
        <div
          class="c8-erase-progress-bar"
          :style="{ width: `${Math.max(0, Math.min(100, Number(job?.progress) || 0))}%` }"
        />
      </div>
    </div>

    <p v-else-if="!compact && job?.status === 'failed'" class="c8-erase-error">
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

const FREE_WINDOW_MS = 24 * 60 * 60 * 1000
const TIP_TEXT = '24小时内可免费使用，请尽快擦除'
const ACTIVE = new Set(['queued', 'uploading', 'processing'])

const props = defineProps({
  videoId: { type: Number, required: true },
  /** 视频生成完成/创建时间，用于 24h 免费提示 */
  createdAt: { type: String, default: '' },
  initialJob: { type: Object, default: null },
  compact: { type: Boolean, default: false },
  /** 预览栏已统一下载入口时隐藏本组件下载按钮 */
  hideDownload: { type: Boolean, default: false },
})

const emit = defineEmits(['updated'])

const job = ref(props.initialJob || null)
const submitting = ref(false)
const downloading = ref(false)
let pollTimer = null

const tipText = computed(() => TIP_TEXT)

const withinFreeWindow = computed(() => {
  const raw = String(props.createdAt || '').trim()
  if (!raw) return true
  const ms = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T'))
  if (!Number.isFinite(ms)) return true
  return Date.now() - ms <= FREE_WINDOW_MS
})

const isActive = computed(() => ACTIVE.has(String(job.value?.status || '')))
const isCompleted = computed(() =>
  job.value?.status === 'completed' && !!(job.value?.output_video_url || job.value?.output_video_path),
)

const eraseButtonLabel = computed(() => {
  if (job.value?.status === 'failed') return '重试去字幕'
  if (isActive.value) return '去字幕中'
  return '去字幕'
})

const progressTitle = computed(() => {
  const st = job.value?.status
  if (st === 'queued') return '排队中'
  if (st === 'uploading') return '提交中'
  return '去字幕中'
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

function applyJob(next, { emitUpdate = false } = {}) {
  if (!next || sameJobSnapshot(job.value, next)) return
  job.value = next
  if (ACTIVE.has(String(next.status || ''))) startPoll()
  else stopPoll()
  if (emitUpdate) emit('updated', next)
}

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
      if (res.status === 'completed') toast.success(`视频 #${props.videoId} 去字幕完成`)
      else if (res.status === 'failed') toast.error(res.error_msg || '去字幕失败')
    }
  } catch {
    /* ignore transient poll errors */
  }
}

function startPoll() {
  if (pollTimer) return
  pollTimer = setInterval(() => {
    void refreshJob()
  }, 4000)
}

function stopPoll() {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = null
}

async function onEraseClick() {
  if (submitting.value) return
  if (isActive.value) {
    toast.info('去字幕进行中，请稍候')
    return
  }

  const warn = withinFreeWindow.value
    ? TIP_TEXT
    : '该视频可能已超过上游 24 小时免费窗口，仍将提交（本站不额外扣积分）。'
  if (!window.confirm(`确认对视频 #${props.videoId} 去字幕？\n\n${warn}`)) return

  submitting.value = true
  try {
    const res = await videoUpscaleAPI.subtitleEraseFromGeneration(props.videoId)
    const next = res?.item || res
    if (next) applyJob(next, { emitUpdate: true })
    if (res?.reused) {
      toast.info('已有进行中的去字幕任务，继续跟踪')
    } else {
      toast.success(TIP_TEXT)
    }
  } catch (err) {
    toast.error(err?.message || '提交去字幕失败')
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
    await downloadMediaFile(path, `video-${props.videoId}-subtitle-erase.mp4`, {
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
.c8-erase {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.c8-erase.compact {
  gap: 0;
}
.c8-erase-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.c8-erase.compact .c8-erase-actions {
  gap: 6px;
}
.c8-erase-tip-wrap {
  position: relative;
  display: inline-flex;
}
.c8-erase-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.c8-erase-btn.is-busy {
  opacity: 0.85;
}
.c8-erase-btn.is-failed {
  border-color: #dc2626;
  color: #b91c1c;
}
.c8-erase-icon {
  display: inline-flex;
  line-height: 0;
}
.c8-erase-tip {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 10px);
  transform: translateX(-50%);
  max-width: 240px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #3a3a3a;
  color: #f5f5f5;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
  z-index: 5;
}
.c8-erase-tip::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 100%;
  transform: translateX(-50%);
  border: 6px solid transparent;
  border-top-color: #3a3a3a;
}
.c8-erase-tip-wrap:hover .c8-erase-tip {
  opacity: 1;
}
.c8-erase-progress {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.c8-erase-progress-head {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted, #888);
}
.c8-erase-progress-track {
  height: 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  overflow: hidden;
}
.c8-erase-progress-bar {
  height: 100%;
  background: #2563eb;
  transition: width 0.3s ease;
}
.c8-erase-error {
  margin: 0;
  font-size: 12px;
  color: #b91c1c;
}
</style>
