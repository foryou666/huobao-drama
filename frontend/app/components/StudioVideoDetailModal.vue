<template>
  <Teleport to="body">
    <div
      v-if="open && item"
      class="studio-detail-overlay"
      @mousedown="onOverlayMouseDown"
      @click="onOverlayClick"
    >
      <div
        class="studio-detail-dialog card"
        role="dialog"
        aria-modal="true"
        :aria-label="titleText"
        @click.stop
      >
        <header class="studio-detail-head">
          <div class="studio-detail-head-copy">
            <h3 class="studio-detail-title">{{ titleText }}</h3>
            <p v-if="metaText" class="dim studio-detail-meta">{{ metaText }}</p>
          </div>
          <button type="button" class="btn btn-sm" @click="emit('close')">关闭</button>
        </header>

        <div class="studio-detail-body">
          <div class="studio-detail-media-col">
            <div class="studio-detail-media-block">
              <div class="studio-detail-media-label">原片</div>
              <div class="studio-detail-media is-fluid">
                <video
                  v-if="originalSrc"
                  :key="`orig-${item.id}`"
                  :src="originalSrc"
                  controls
                  autoplay
                  playsinline
                  class="studio-detail-player"
                />
                <div v-else class="studio-detail-empty">
                  {{ item.error_msg || emptyStatusLabel || '暂无成片' }}
                </div>
              </div>
            </div>

            <div v-if="eraseSrc" class="studio-detail-media-block">
              <div class="studio-detail-media-label is-erase">{{ eraseLabel || '去字幕' }}</div>
              <div class="studio-detail-media is-fluid">
                <video
                  :key="`erase-${item.id}-${eraseSrc}`"
                  :src="eraseSrc"
                  controls
                  playsinline
                  class="studio-detail-player"
                />
              </div>
            </div>

            <div v-if="upscaleSrc" class="studio-detail-media-block">
              <div class="studio-detail-media-label is-upscale">高清</div>
              <div class="studio-detail-media is-fluid">
                <video
                  :key="`upscale-${item.id}-${upscaleSrc}`"
                  :src="upscaleSrc"
                  controls
                  playsinline
                  class="studio-detail-player"
                />
              </div>
            </div>

            <div v-if="item.prompt" class="studio-detail-prompt-wrap">
              <div class="studio-detail-prompt-head">
                <span class="studio-detail-prompt-title">提示词</span>
                <button type="button" class="btn btn-sm" @click="emit('copy-prompt')">复制</button>
              </div>
              <pre class="studio-detail-prompt">{{ item.prompt }}</pre>
            </div>
          </div>

          <aside class="studio-detail-side">
            <div v-if="item.reference_images?.length" class="studio-detail-refs">
              <img
                v-for="(ref, idx) in item.reference_images"
                :key="(ref.path || ref.display_url || '') + idx"
                :src="displayUrl(ref.display_url || ref.path)"
                alt=""
              />
            </div>

            <div class="studio-detail-actions">
              <button
                v-if="originalSrc"
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="downloading"
                @click="emit('download')"
              >
                {{ downloading ? '下载中…' : '下载原片' }}
              </button>
              <button type="button" class="btn btn-sm" @click="emit('reuse')">复用到输入框</button>
              <button type="button" class="btn btn-sm" @click="emit('copy-prompt')">复制提示词</button>
              <NuxtLink
                v-if="episodeHref"
                :to="episodeHref"
                class="btn btn-sm"
                @click="emit('close')"
              >
                打开分镜工作台
              </NuxtLink>
            </div>

            <StudioChannel2Upscale
              v-if="originalSrc && !processing"
              class="studio-detail-upscale"
              :video-id="item.id"
              :duration-sec="item.duration"
              :source-url="sourceUrl"
              :initial-job="upscaleJob || null"
              action-name="跑高清"
              @updated="(job) => emit('upscale-updated', job)"
            />

            <div v-if="originalSrc && !processing" class="studio-detail-erase-pair">
              <StudioRunningHubSubtitleErase
                :video-id="item.id"
                engine="ltx"
                :initial-job="eraseJobLtx || null"
                @updated="(job) => emit('erase-updated', job, 'ltx')"
              />
              <StudioRunningHubSubtitleErase
                :video-id="item.id"
                engine="volc_pro"
                :initial-job="eraseJobVolc || null"
                @updated="(job) => emit('erase-updated', job, 'volc_pro')"
              />
            </div>
          </aside>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useOverlayDismiss } from '~/composables/useOverlayDismiss'
import { mediaDisplayUrl } from '~/utils/media-url.js'
import StudioChannel2Upscale from '~/components/StudioChannel2Upscale.vue'
import StudioRunningHubSubtitleErase from '~/components/StudioRunningHubSubtitleErase.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  item: { type: Object, default: null },
  /** 原片可播地址（已做 displayUrl 亦可） */
  originalSrc: { type: String, default: '' },
  /** 传给高清组件的源路径（一般未包装） */
  sourceUrl: { type: String, default: '' },
  eraseSrc: { type: String, default: '' },
  eraseLabel: { type: String, default: '' },
  upscaleSrc: { type: String, default: '' },
  ratioClass: { type: String, default: 'ratio-portrait' },
  metaText: { type: String, default: '' },
  emptyStatusLabel: { type: String, default: '' },
  episodeHref: { type: String, default: '' },
  downloading: { type: Boolean, default: false },
  processing: { type: Boolean, default: false },
  upscaleJob: { type: Object, default: null },
  eraseJobLtx: { type: Object, default: null },
  eraseJobVolc: { type: Object, default: null },
})

const emit = defineEmits([
  'close',
  'download',
  'reuse',
  'copy-prompt',
  'upscale-updated',
  'erase-updated',
])

const titleText = computed(() => (props.item?.id != null ? `#${props.item.id}` : '视频详情'))

function displayUrl(raw) {
  return mediaDisplayUrl(raw)
}

function close() {
  emit('close')
}

const { onOverlayMouseDown, onOverlayClick } = useOverlayDismiss(close)

function onKeydown(event) {
  if (event.key === 'Escape' && props.open) close()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

watch(
  () => props.open,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  },
)

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<style scoped>
.studio-detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 12100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.78);
}

.studio-detail-dialog {
  width: min(1120px, 100%);
  max-height: 92vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--bg-1);
}

.studio-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.studio-detail-title {
  margin: 0 0 4px;
  font-size: 16px;
}

.studio-detail-meta {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
}

.studio-detail-body {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr);
  gap: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.studio-detail-media-col {
  min-height: 0;
  overflow: auto;
  padding: 14px 16px;
  background: #05070c;
  display: grid;
  gap: 12px;
  align-content: start;
}

.studio-detail-media-block {
  display: grid;
  gap: 6px;
}

.studio-detail-media-label {
  font-size: 12px;
  font-weight: 650;
  color: rgba(255, 255, 255, 0.72);
}

.studio-detail-media-label.is-erase {
  color: #7dd3fc;
}

.studio-detail-media-label.is-upscale {
  color: #93c5fd;
}

.studio-detail-media {
  position: relative;
  border-radius: 14px;
  background: #000;
  margin: 0 auto;
  overflow: hidden;
  width: 100%;
}

.studio-detail-media.is-fluid {
  aspect-ratio: auto;
  width: fit-content;
  max-width: 100%;
  margin-left: 0;
}

.studio-detail-media.ratio-portrait {
  max-width: min(100%, 360px);
}

.studio-detail-media.ratio-landscape,
.studio-detail-media.ratio-square {
  max-width: 100%;
}

.studio-detail-player {
  width: auto;
  max-width: 100%;
  display: block;
  max-height: min(70vh, 640px);
  height: auto;
  object-fit: contain;
  background: #000;
  vertical-align: top;
  color-scheme: dark;
}

.studio-detail-prompt-wrap {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.studio-detail-prompt-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.studio-detail-prompt-title {
  font-size: 12px;
  font-weight: 650;
  color: rgba(255, 255, 255, 0.72);
}

.studio-detail-prompt {
  margin: 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.92);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: min(28vh, 260px);
  overflow: auto;
}

.studio-detail-empty {
  min-height: 220px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: rgba(255, 255, 255, 0.55);
  text-align: center;
}

.studio-detail-side {
  min-height: 0;
  overflow: auto;
  padding: 14px 16px;
  border-left: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--bg-1);
}

.studio-detail-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.studio-detail-refs img {
  width: 52px;
  height: 52px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.studio-detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.studio-detail-upscale,
.studio-detail-erase-pair {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

@media (max-width: 860px) {
  .studio-detail-body {
    grid-template-columns: 1fr;
  }

  .studio-detail-side {
    border-left: none;
    border-top: 1px solid var(--border);
  }

  .studio-detail-player {
    max-height: min(48vh, 480px);
  }
}
</style>
