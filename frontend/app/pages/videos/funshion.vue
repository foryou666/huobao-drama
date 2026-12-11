<template>
  <div class="studio-page">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">通道8</h1>
        <StudioGuideButton
          title="通道8 使用说明"
          :text="`通道8：2.0 Fast / 2.0 参考 9图 3音 3视频、时长 4–15 秒；S 2.5 Plus 参考 30图 10视频 10音频（合计≤50）、时长 4–30 秒，只开放 480p，72 积分/秒。`"
        />
      </div>
      <div class="studio-header-actions">
        <div class="studio-scope-toggle">
          <button
            type="button"
            class="studio-scope-btn"
            :class="{ active: viewScope === 'mine' }"
            @click="setViewScope('mine')"
          >
            只看本人
          </button>
          <button
            type="button"
            class="studio-scope-btn"
            :class="{ active: viewScope === 'all' }"
            @click="setViewScope('all')"
          >
            查看全部
          </button>
        </div>
        <select
          v-if="selectableTeamMembers.length"
          v-model.number="filterMemberUserId"
          class="studio-filter-select studio-member-select"
          :class="{ active: viewScope === 'member' }"
          title="查看团队成员"
          @change="onMemberFilterChange"
        >
          <option :value="null">指定成员</option>
          <option
            v-for="m in selectableTeamMembers"
            :key="m.user_id"
            :value="m.user_id"
          >
            {{ m.display_name || m.username }}
          </option>
        </select>
        <select
          v-if="isAdmin && funshionSessions.length > 1"
          v-model="selectedFunshionSessionId"
          class="studio-filter-select"
          title="管理员可指定 Session；选「全部」则自动分配"
        >
          <option value="">全部（自动分配）</option>
          <option v-for="s in funshionSessions" :key="s.id" :value="s.id">
            {{ funshionSessionOptionLabel(s) }}
          </option>
        </select>
        <select v-model="filterDramaId" class="studio-filter-select" @focus="ensureDramasLoaded" @change="onFilterDramaChange">
          <option value="">全部项目</option>
          <option v-for="d in dramas" :key="d.id" :value="String(d.id)">{{ d.title }}</option>
        </select>
        <StudioEpisodePicker
          v-if="filterDramaId"
          allow-all
          :episodes="filterEpisodes"
          :episode-number="filterEpisodeNumber"
          placement="bottom"
          placeholder="选集"
          @change="onFilterEpisodeChange"
          @update:episode-number="filterEpisodeNumber = $event"
          @update:episode-id="filterEpisodeId = $event"
        />
        <StudioAllChannelsToggle
          v-if="filterDramaId"
          v-model="filterAllChannels"
          @update:model-value="onFilterAllChannelsChange"
        />
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
    </header>

    <div class="studio-tabs">
      <button
        v-for="tab in statusTabs"
        :key="tab.id"
        type="button"
        class="studio-tab"
        :class="{ active: filterStatus === tab.id }"
        @click="setStatus(tab.id)"
      >
        {{ tab.label }}
        <span class="mono">{{ statsForTab(tab.id) }}</span>
      </button>
    </div>

    <div ref="feedRef" class="studio-feed">
      <div v-if="loading && !items.length" class="studio-grid studio-grid-skeleton">
        <article v-for="n in 8" :key="`sk-${n}`" class="studio-card studio-card-skeleton">
          <div class="studio-card-media ratio-portrait studio-skeleton-block" />
          <div class="studio-card-body">
            <div class="studio-skeleton-line studio-skeleton-line-wide" />
            <div class="studio-skeleton-line studio-skeleton-line-narrow" />
          </div>
        </article>
      </div>
      <div v-else-if="!items.length" class="studio-empty card">
        <p>还没有视频，在底部输入描述并点击「通道8」</p>
      </div>

      <div v-else class="studio-grid">
        <article
          v-for="item in items"
          :key="item.id"
          class="studio-card"
          @click="openDetail(item)"
        >
          <div class="studio-card-media-wrap">
            <StudioVideoCardMedia
              :poster-src="videoPosterDisplayUrl(item)"
              :playable="!!playableUrl(item)"
              :processing="isProcessing(item)"
              :ratio-class="cardRatioClass(item)"
              :status-label="statusLabel(item.status)"
              :status-class="statusTagClass(item.status)"
              :processing-label="statusLabel(item.status)"
              :fallback-label="statusLabel(item.status)"
              :error-msg="item.error_msg"
              :ref-count="item.reference_images?.length || 0"
              @download="downloadItem(item)"
            />
            <div
              v-if="isEraseDone(item) || isUpscaleDone(item)"
              class="studio-card-ribbons"
            >
              <span
                v-if="isEraseDone(item)"
                class="studio-card-erase-ribbon"
                aria-label="已去字幕"
              >已去字幕</span>
              <span
                v-if="isUpscaleDone(item)"
                class="studio-card-upscale-ribbon"
                aria-label="已超分"
              >已超分</span>
            </div>
          </div>

          <div class="studio-card-body">
            <p class="studio-card-prompt">{{ previewPrompt(item.prompt) }}</p>
            <div class="studio-card-meta">
              <span class="mono dim">#{{ item.id }}</span>
              <span v-if="item.model" class="tag tag-accent">{{ modelLabel(item.model) }}</span>
              <span v-if="item.is_manual" class="tag">手动</span>
              <span v-if="item.drama_title" class="dim">{{ item.drama_title }}</span>
              <span v-if="filterAllChannels" class="tag tag-channel">{{ studioChannelLabel(item.provider) }}</span>
              <span v-if="item.episode_number" class="tag">第{{ item.episode_number }}集</span>
              <span
                v-if="upscaleStatusLabel(item)"
                class="studio-upscale-chip"
                :class="upscaleStatusClass(item)"
              >{{ upscaleStatusLabel(item) }}</span>
              <button
                v-if="playableUrl(item)"
                type="button"
                class="studio-card-download-link"
                @click.stop="downloadItem(item)"
              >
                下载
              </button>
              <button
                v-if="isFailed(item)"
                type="button"
                class="studio-card-retry-link"
                @click.stop="retryItem(item)"
              >
                重新生成
              </button>
            </div>
            <div
              v-if="playableUrl(item) && !isProcessing(item)"
              class="studio-card-erase-row"
              @click.stop
            >
              <StudioChannel8SubtitleErase
                :video-id="item.id"
                compact
                :created-at="item.completed_at || item.created_at"
                :initial-job="eraseJobsFreeByVideoId[item.id] || null"
                @updated="(job) => onEraseUpdated(job, 'free')"
              />
              <StudioRunningHubSubtitleErase
                :video-id="item.id"
                engine="volc_pro"
                compact
                :initial-job="eraseJobsVolcByVideoId[item.id] || null"
                @updated="(job) => onEraseUpdated(job, 'volc_pro')"
              />
            </div>
            <button
              v-if="playableUrl(item) && !isProcessing(item)"
              type="button"
              class="studio-card-upscale-btn"
              :class="upscaleStatusClass(item)"
              @click.stop="openDetail(item)"
            >
              {{ upscaleCardButtonLabel(item) }}
            </button>
          </div>
        </article>
      </div>

      <div v-if="pagination.has_more" class="studio-more">
        <button type="button" class="btn" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? '加载中…' : '加载更多' }}
        </button>
      </div>

      <div class="studio-feed-spacer" />
    </div>

    <div class="studio-composer-wrap">
      <VideoStudioComposer
        ref="composerRef"
        funshion-mode
        :generating="generating"
        :dramas="dramas"
        :default-drama-id="filterDramaId"
        :funshion-models="displayModels"
        :fixed-model="selectedModel"
        :funshion-resolutions="funshionResolutions"
        :funshion-default-resolution="funshionDefaultResolution"
        :ref-limits-override="selectedRefLimits"
        :credit-cost-flat="selectedCreditCostFlat"
        :credit-cost-per-second="selectedCreditCostPerSecond"
        drama-preference-scope="video-funshion"
        require-episode
        @update:fixed-model="selectedModel = $event"
        @generate="onGenerate"
      />
    </div>

    <div v-if="detailItem" class="studio-detail-overlay" @click.self="detailItem = null">
      <div class="studio-detail card">
        <div class="studio-detail-head">
          <div>
            <h3>视频详情 #{{ detailItem.id }}</h3>
            <p class="dim">{{ formatTime(detailItem.created_at) }} · {{ modelLabel(detailItem.model) }}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" @click="detailItem = null">关闭</button>
        </div>

        <div class="studio-detail-body">
          <div class="studio-detail-media" :class="cardRatioClass(detailItem)">
            <video
              v-if="detailProcessedPlayUrl || playableUrl(detailItem)"
              :src="detailProcessedPlayUrl || displayUrl(playableUrl(detailItem))"
              controls
              playsinline
              autoplay
              class="studio-detail-player"
            />
            <div v-else class="studio-detail-empty">
              {{ detailItem.error_msg || statusLabel(detailItem.status) }}
            </div>
            <div
              v-if="detailProcessedLabel"
              class="studio-detail-media-label"
              :class="detailErasePlayUrl ? 'is-erase' : 'is-upscale'"
            >{{ detailProcessedLabel }}</div>
          </div>

          <div class="studio-detail-side">
            <div v-if="detailItem.reference_images?.length" class="studio-detail-refs">
              <img
                v-for="(ref, idx) in detailItem.reference_images"
                :key="ref.path + idx"
                :src="displayUrl(ref.display_url || ref.path)"
                alt=""
              />
            </div>
            <StudioChannel2Upscale
              v-if="playableUrl(detailItem) && !isProcessing(detailItem)"
              :video-id="detailItem.id"
              :duration-sec="detailItem.duration"
              :source-url="playableUrl(detailItem)"
              :initial-job="upscaleJobsByVideoId[detailItem.id] || null"
              @updated="onUpscaleUpdated"
            />
            <div
              v-if="playableUrl(detailItem) && !isProcessing(detailItem)"
              class="studio-detail-erase-pair"
            >
              <StudioChannel8SubtitleErase
                :video-id="detailItem.id"
                :created-at="detailItem.completed_at || detailItem.created_at"
                :initial-job="eraseJobsFreeByVideoId[detailItem.id] || null"
                @updated="(job) => onEraseUpdated(job, 'free')"
              />
              <StudioRunningHubSubtitleErase
                :video-id="detailItem.id"
                engine="volc_pro"
                :initial-job="eraseJobsVolcByVideoId[detailItem.id] || null"
                @updated="(job) => onEraseUpdated(job, 'volc_pro')"
              />
            </div>
            <pre class="studio-detail-prompt">{{ detailItem.prompt || '—' }}</pre>
            <div class="studio-detail-actions">
              <button
                v-if="playableUrl(detailItem)"
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="detailDownloading"
                @click="downloadDetail"
              >
                {{ detailDownloading ? '下载中…' : '下载视频' }}
              </button>
              <button type="button" class="btn btn-sm" @click="reuseDetail">复用到输入框</button>
              <button
                v-if="isFailed(detailItem)"
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="generating"
                @click="retryItem(detailItem)"
              >
                {{ generating ? '提交中…' : '重新生成' }}
              </button>
              <button type="button" class="btn btn-sm" @click="copyPrompt(detailItem.prompt)">复制提示词</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { copyText } from '~/utils/copy-text.js'
import { videoAPI, videoUpscaleAPI } from '~/composables/useApi'
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import StudioChannel2Upscale from '~/components/StudioChannel2Upscale.vue'
import StudioChannel8SubtitleErase from '~/components/StudioChannel8SubtitleErase.vue'
import StudioRunningHubSubtitleErase from '~/components/StudioRunningHubSubtitleErase.vue'
import { mediaDisplayUrl, videoPosterDisplayUrl, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { formatRefLimitsHint, VIDEO_CHANNEL_REF_LIMITS } from '~/constants/video-channels.js'
import {
  buildVideoLedgerCacheKey,
  restoreVideoLedgerCache,
  persistVideoLedgerCache,
  loadVideoDramasLite,
  loadDramaEpisodesLite,
  finalizeVideoLedgerItems,
} from '~/utils/video-studio-page.js'
import {
  setLastStudioEpisodeNumber,
} from '~/utils/studio-episode-preference.js'
import { studioChannelLabel } from '~/utils/studio-channel-label.js'
import StudioEpisodePicker from '~/components/StudioEpisodePicker.vue'
import StudioAllChannelsToggle from '~/components/StudioAllChannelsToggle.vue'

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-funshion-v1'

const FUNSHION_MODEL_IDS = [
  'funshion-video-seedance-2.0-fast',
  'funshion-video-seedance-2.0',
  'funshion-video-seedance-2.5',
  'funshion-video-seedance-2.5-puhui',
]

const DEFAULT_FUNSHION_MODEL = 'funshion-video-seedance-2.0-fast'

const FUNSHION_REF_LIMITS = VIDEO_CHANNEL_REF_LIMITS['/videos/funshion']
const FUNSHION_SEEDANCE_25_REF_LIMITS = { images: 30, audios: 10, videos: 10, max_total: 50 }

function isFunshionSeedance25(modelId) {
  return String(modelId || '').includes('seedance-2.5')
}

function refLimitsForModel(modelId) {
  if (isFunshionSeedance25(modelId)) return FUNSHION_SEEDANCE_25_REF_LIMITS
  return FUNSHION_REF_LIMITS
}

const selectedRefLimits = computed(() => {
  const model = displayModels.value.find(item => item.id === selectedModel.value)
  const fromApi = model?.ref_limits
  if (fromApi && Number.isFinite(Number(fromApi.images))) {
    return {
      images: Number(fromApi.images),
      audios: Number(fromApi.audios ?? 3),
      videos: Number(fromApi.videos ?? 3),
      max_total: fromApi.max_total ?? fromApi.maxTotal ?? null,
    }
  }
  return refLimitsForModel(selectedModel.value)
})

const refLimitsHint = computed(() => formatRefLimitsHint(selectedRefLimits.value))

const FUNSHION_RESOLUTION_MULTIPLIER = {
  'funshion-video-seedance-2.0-fast': { '480p': 1, '720p': 49 / 23 },
  'funshion-video-seedance-2.0': { '480p': 1, '720p': 61 / 28, '1080p': (61 / 28) * 2 },
  'funshion-video-seedance-2.5': { '480p': 1, '720p': 92 / 43 },
  'funshion-video-seedance-2.5-puhui': { '480p': 1 },
}

function buildFunshionCreditCosts(modelId, base480, resolutions) {
  const table = FUNSHION_RESOLUTION_MULTIPLIER[modelId] || { '480p': 1, '720p': 49 / 23 }
  const maxSec = String(modelId || '').includes('seedance-2.5') ? 30 : 15
  const matrix = {}
  for (const res of resolutions) {
    const rate = Math.max(1, Math.round(Number(base480) * (table[res] || 1)))
    const byDuration = {}
    for (let sec = 4; sec <= maxSec; sec++) byDuration[sec] = rate * sec
    matrix[res] = byDuration
  }
  return matrix
}

const DEFAULT_FUNSHION_MODELS = [
  { id: 'funshion-video-seedance-2.0-fast', label: 'S 2.0 Fast', billing_unit: 'duration_resolution', credit_cost_per_second: 60, credit_cost_flat: null, duration_min: 4, duration_max: 15, duration_default: 5, resolutions: ['480p', '720p'], credit_costs: buildFunshionCreditCosts('funshion-video-seedance-2.0-fast', 60, ['480p', '720p']), ref_limits: { images: 9, audios: 3, videos: 3 } },
  { id: 'funshion-video-seedance-2.0', label: 'S 2.0', billing_unit: 'duration_resolution', credit_cost_per_second: 80, credit_cost_flat: null, duration_min: 4, duration_max: 15, duration_default: 5, resolutions: ['480p', '720p', '1080p'], credit_costs: buildFunshionCreditCosts('funshion-video-seedance-2.0', 80, ['480p', '720p', '1080p']), ref_limits: { images: 9, audios: 3, videos: 3 } },
  { id: 'funshion-video-seedance-2.5-puhui', label: 'S 2.5 Plus', billing_unit: 'duration_resolution', credit_cost_per_second: 72, credit_cost_flat: null, duration_min: 4, duration_max: 30, duration_default: 5, resolutions: ['480p'], credit_costs: buildFunshionCreditCosts('funshion-video-seedance-2.5-puhui', 72, ['480p']), ref_limits: { images: 30, audios: 10, videos: 10, max_total: 50 } },
]

const route = useRoute()
const { isAdmin, user } = useAuth()
const { activeTeamMembers, loadActiveTeamMembers } = useTeam()

const loading = ref(false)
const loadingMore = ref(false)
const generating = ref(false)
const funshionModels = ref([])
const funshionSessions = ref([])
const selectedFunshionSessionId = ref('')
const funshionResolutions = ref(['480p', '720p'])
const funshionDefaultResolution = ref('480p')
const keyConfigured = ref(false)
const keyValid = ref(false)
const selectedModel = ref(DEFAULT_FUNSHION_MODEL)
const items = ref([])
const dramas = ref([])
const stats = ref({ total: 0, completed: 0, processing: 0, failed: 0 })
const pagination = ref({ limit: 30, offset: 0, total: 0, has_more: false })
const filterDramaId = ref(String(route.query.drama_id || ''))
const filterEpisodes = ref([])
const filterEpisodeNumber = ref(null)
const filterEpisodeId = ref(null)
const filterAllChannels = ref(false)
const filterStatus = ref('all')
const viewScope = ref('mine')
const filterMemberUserId = ref(null)
const detailItem = ref(null)
const detailDownloading = ref(false)
const upscaleJobsByVideoId = ref({})
const eraseJobsFreeByVideoId = ref({})
const eraseJobsVolcByVideoId = ref({})
const composerRef = ref(null)
const feedRef = ref(null)
let pollTimer = null

function videoLedgerCacheKey() {
  return buildVideoLedgerCacheKey(VIDEO_LEDGER_CACHE_PREFIX, [
    viewScope.value,
    filterMemberUserId.value || 'all',
    filterDramaId.value || 'all',
    filterEpisodeId.value || 'all',
    filterAllChannels.value ? 'allch' : 'local',
    filterStatus.value,
  ])
}

function ensureDramasLoaded() {
  if (!dramas.value.length) void loadVideoDramasLite(dramas)
}

const statusTabs = [
  { id: 'all', label: '全部' },
  { id: 'completed', label: '已完成' },
  { id: 'processing', label: '生成中' },
  { id: 'failed', label: '失败' },
]

const hasActiveTasks = computed(() =>
  items.value.some(item => item.status === 'processing' || item.status === 'pending'),
)

const displayModels = computed(() =>
  funshionModels.value.length ? funshionModels.value : DEFAULT_FUNSHION_MODELS,
)

const serviceAvailable = computed(() => keyConfigured.value && keyValid.value)

const selectableTeamMembers = computed(() => {
  const selfId = user.value?.id
  return activeTeamMembers.value.filter(m => m.user_id !== selfId)
})

function funshionSessionOptionLabel(session) {
  const label = session?.label || '未命名'
  const masked = session?.api_key_masked || session?.cookie_masked || ''
  const status = session?.valid ? '' : '（无效）'
  const active = session?.is_active ? ' · 默认' : ''
  return `${label} ${masked}${status}${active}`.trim()
}

const selectedCreditCostFlat = computed(() => null)

const selectedCreditCostPerSecond = computed(() => null)

function modelLabel(modelId) {
  const fromApi = displayModels.value.find(item => item.id === modelId)?.label || ''
  if (fromApi) return fromApi
  const id = String(modelId || '')
  if (id === 'funshion-video-seedance-2.5-puhui') return 'S 2.5 Plus'
  if (id === 'funshion-video-seedance-2.5') return 'S 2.5'
  if (/^funshion-video-/i.test(id)) {
    const legacy = id.replace(/^funshion-video-/i, '').replace(/-/g, ' ').trim()
    if (legacy && !/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(legacy) && !/doubao_/i.test(legacy)) return legacy
  }
  return 'S 2.0 Fast'
}

function statsForTab(id) {
  if (id === 'all') return stats.value.total
  if (id === 'completed') return stats.value.completed
  if (id === 'processing') return stats.value.processing
  if (id === 'failed') return stats.value.failed
  return 0
}

function normalizeItem(row) {
  return {
    id: row.id,
    storyboard_id: row.storyboard_id,
    drama_id: row.drama_id,
    provider: row.provider,
    model: row.model,
    prompt: row.prompt || '',
    status: row.status || 'pending',
    error_msg: sanitizeUserFacingProviderError(row.error_msg || row.errorMsg || ''),
    duration: row.duration,
    aspect_ratio: row.aspect_ratio || row.aspectRatio || '9:16',
    reference_mode: row.reference_mode || row.referenceMode || '',
    reference_images: row.reference_images || [],
    reference_videos: row.reference_videos || [],
    reference_audios: row.reference_audios || [],
    is_manual: !!row.is_manual,
    created_at: row.created_at || row.createdAt || '',
    display_video_url: row.display_video_url || '',
    display_poster_url: row.display_poster_url || '',
    poster_path: row.poster_path || row.posterPath || '',
    video_url: row.video_url || row.videoUrl || '',
    local_path: row.local_path || row.localPath || '',
    drama_title: row.drama_title || '',
    episode_id: row.episode_id || null,
    episode_number: row.episode_number || null,
  }
}

function playableUrl(item) {
  return pickPlayableMediaSource(item)
}

function displayUrl(raw) {
  return mediaDisplayUrl(raw)
}

function isProcessing(item) {
  return item.status === 'processing' || item.status === 'pending'
}

function isFailed(item) {
  return item.status === 'failed'
}

function buildPayloadFromItem(item) {
  const refs = (item?.reference_images || []).map((ref, idx) => ({
    type: 'image',
    url: ref.path,
    label: ref.label || `参考图${idx + 1}`,
  })).filter(ref => ref.url)

  const payload = {
    prompt: item?.prompt || '',
    duration: Number(item?.duration || 15),
    aspect_ratio: item?.aspect_ratio || item?.aspectRatio || '9:16',
    drama_id: item?.drama_id ? Number(item.drama_id) : undefined,
  }

  if (refs.length) {
    payload.content_refs = refs
    payload.reference_mode = 'multiple'
    payload.reference_image_urls = refs.map(ref => ref.url)
  }

  return payload
}

async function retryItem(item) {
  if (!item || generating.value) return
  const model = String(item?.model || '').trim()
  if (model && funshionModels.value.some(m => m.id === model)) {
    selectedModel.value = model
  }
  await composerRef.value?.loadFromItem(item)
  detailItem.value = null
  await nextTick()
  await onGenerate(buildPayloadFromItem(item))
}

function statusLabel(status) {
  if (status === 'completed') return '已完成'
  if (status === 'processing') return '生成中'
  if (status === 'failed') return '失败'
  if (status === 'pending') return '排队中'
  return status || '未知'
}

function statusTagClass(status) {
  if (status === 'completed') return 'tag-success'
  if (status === 'processing' || status === 'pending') return 'tag-accent'
  if (status === 'failed') return 'tag-danger'
  return ''
}

function cardRatioClass(item) {
  const ratio = item?.aspect_ratio || '9:16'
  if (ratio === '16:9' || ratio === '3:2') return 'ratio-landscape'
  if (ratio === '1:1') return 'ratio-square'
  return 'ratio-portrait'
}

function previewPrompt(text) {
  const value = String(text || '').trim()
  if (!value) return '无提示词'
  return value.length > 120 ? `${value.slice(0, 120)}…` : value
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('zh-CN', { hour12: false })
}

function openDetail(item) {
  detailItem.value = item
}

function onUpscaleUpdated(job) {
  const vid = Number(job?.video_generation_id)
  if (!Number.isFinite(vid) || vid <= 0) return
  upscaleJobsByVideoId.value = { ...upscaleJobsByVideoId.value, [vid]: job }
}

function eraseJobUnchanged(prev, next) {
  if (!prev && !next) return true
  if (!prev || !next) return false
  return (
    prev.id === next.id
    && prev.status === next.status
    && Number(prev.progress || 0) === Number(next.progress || 0)
    && (prev.output_video_url || '') === (next.output_video_url || '')
    && (prev.output_video_path || '') === (next.output_video_path || '')
    && (prev.error_msg || '') === (next.error_msg || '')
  )
}

function onEraseUpdated(job, engine = 'free') {
  const vid = Number(job?.video_generation_id)
  if (!Number.isFinite(vid) || vid <= 0) return
  if (engine === 'volc_pro') {
    if (eraseJobUnchanged(eraseJobsVolcByVideoId.value[vid], job)) return
    eraseJobsVolcByVideoId.value = { ...eraseJobsVolcByVideoId.value, [vid]: job }
  } else {
    if (eraseJobUnchanged(eraseJobsFreeByVideoId.value[vid], job)) return
    eraseJobsFreeByVideoId.value = { ...eraseJobsFreeByVideoId.value, [vid]: job }
  }
}

function eraseJobFor(item, engine = 'free') {
  const map = engine === 'volc_pro' ? eraseJobsVolcByVideoId.value : eraseJobsFreeByVideoId.value
  return map[item?.id] || null
}

function isEraseDone(item) {
  const free = eraseJobFor(item, 'free')
  const volc = eraseJobFor(item, 'volc_pro')
  return !!(
    (free && free.status === 'completed' && (free.output_video_url || free.output_video_path))
    || (volc && volc.status === 'completed' && (volc.output_video_url || volc.output_video_path))
  )
}

function upscaleJobFor(item) {
  return upscaleJobsByVideoId.value[item?.id] || null
}

function isUpscaleDone(item) {
  const job = upscaleJobFor(item)
  return !!(job && job.status === 'completed' && job.output_video_url)
}

function upscaleStatusLabel(item) {
  const job = upscaleJobFor(item)
  if (!job) return ''
  if (job.status === 'completed' && job.output_video_url) return '已超分'
  if (job.status === 'failed') return '超分失败'
  if (job.status === 'queued') {
    const ahead = Math.max(0, Number(job.queue_ahead) || 0)
    return ahead > 0 ? `排队中·前${ahead}` : '排队中'
  }
  if (job.status === 'uploading' || job.status === 'processing') return '超分中'
  return ''
}

function upscaleCardButtonLabel(item) {
  const job = upscaleJobFor(item)
  const label = upscaleStatusLabel(item)
  if (label === '已超分') return '查看超分'
  if (job?.status === 'queued') return label || '排队中'
  if (job?.status === 'uploading' || job?.status === 'processing') return '超分中…'
  if (label === '超分失败') return '重新超分'
  return '超分2K'
}

function upscaleStatusClass(item) {
  const job = upscaleJobFor(item)
  if (!job) return ''
  if (job.status === 'completed') return 'is-done'
  if (job.status === 'failed') return 'is-failed'
  if (job.status === 'queued' || job.status === 'uploading' || job.status === 'processing') return 'is-busy'
  return ''
}

const detailUpscalePlayUrl = computed(() => {
  const job = detailItem.value ? upscaleJobFor(detailItem.value) : null
  if (!job || job.status !== 'completed' || !job.output_video_url) return ''
  return displayUrl(job.output_video_url) || job.output_video_url
})

const detailErasePlayUrl = computed(() => {
  if (!detailItem.value) return ''
  const volc = eraseJobFor(detailItem.value, 'volc_pro')
  const free = eraseJobFor(detailItem.value, 'free')
  const job = (
    (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path) && volc)
    || (free?.status === 'completed' && (free.output_video_url || free.output_video_path) && free)
    || null
  )
  if (!job) return ''
  const path = job.output_video_url || job.output_video_path
  return displayUrl(path) || path
})

const detailProcessedPlayUrl = computed(() => detailErasePlayUrl.value || detailUpscalePlayUrl.value)

const detailProcessedLabel = computed(() => {
  if (detailErasePlayUrl.value) {
    const volc = eraseJobFor(detailItem.value, 'volc_pro')
    if (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path)) return '去字幕·火山'
    return '去字幕'
  }
  if (detailUpscalePlayUrl.value) return '超分 2K'
  return ''
})

async function hydrateUpscaleJobs(list) {
  const ids = (list || [])
    .filter(item => playableUrl(item) && !isProcessing(item))
    .map(item => item.id)
    .filter(id => Number.isFinite(id) && id > 0)
  if (!ids.length) return
  try {
    const res = await videoUpscaleAPI.forGenerations(ids)
    const map = res?.items || {}
    const next = { ...upscaleJobsByVideoId.value }
    for (const [key, job] of Object.entries(map)) {
      const id = Number(key)
      if (Number.isFinite(id) && job) next[id] = job
    }
    upscaleJobsByVideoId.value = next
  } catch {
    /* ignore */
  }
}

async function hydrateEraseJobs(list) {
  const ids = (list || [])
    .filter(item => playableUrl(item) && !isProcessing(item))
    .map(item => item.id)
    .filter(id => Number.isFinite(id) && id > 0)
  if (!ids.length) return
  try {
    // engine=ltx 同时覆盖 RunningHub LTX 与通道8橙星免费去字幕 instance
    const [freeRes, volcRes] = await Promise.all([
      videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'ltx'),
      videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'volc_pro'),
    ])
    const nextFree = { ...eraseJobsFreeByVideoId.value }
    const nextVolc = { ...eraseJobsVolcByVideoId.value }
    let freeChanged = false
    let volcChanged = false
    for (const [key, job] of Object.entries(freeRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextFree[id], job)) continue
      nextFree[id] = job
      freeChanged = true
    }
    for (const [key, job] of Object.entries(volcRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextVolc[id], job)) continue
      nextVolc[id] = job
      volcChanged = true
    }
    if (freeChanged) eraseJobsFreeByVideoId.value = nextFree
    if (volcChanged) eraseJobsVolcByVideoId.value = nextVolc
  } catch {
    /* ignore */
  }
}

async function reuseDetail() {
  if (!detailItem.value) return
  if (detailItem.value.model && FUNSHION_MODEL_IDS.includes(detailItem.value.model)) {
    selectedModel.value = detailItem.value.model
  }
  await composerRef.value?.loadFromItem(detailItem.value)
  detailItem.value = null
  nextTick(() => {
    feedRef.value?.scrollTo({ top: feedRef.value.scrollHeight, behavior: 'smooth' })
  })
  toast.success('已填入输入框，可修改后重新生成')
}

async function copyPrompt(text) {
  const ok = await copyText(text)
  if (ok) toast.success('已复制提示词')
  else toast.error('复制失败')
}

function videoDownloadName(item) {
  return buildVideoDownloadFilename({
    id: item?.id,
    dramaTitle: item?.drama_title,
    title: modelLabel(item?.model),
  })
}

async function downloadItem(item) {
  if (!playableUrl(item)) return
  try {
    await downloadMediaFile(null, videoDownloadName(item), { item, videoGenerationId: item.id })
    toast.success('开始下载')
  } catch (e) {
    toast.error(e?.message || '下载失败')
  }
}

async function downloadDetail() {
  if (!detailItem.value || detailDownloading.value) return
  detailDownloading.value = true
  try {
    await downloadItem(detailItem.value)
  } finally {
    detailDownloading.value = false
  }
}

function buildQuery(offset = 0, limit = pagination.value.limit) {
  const q = {
    drama_id: filterDramaId.value ? Number(filterDramaId.value) : undefined,
    episode_id: filterDramaId.value && filterEpisodeId.value ? Number(filterEpisodeId.value) : undefined,
    status: filterStatus.value === 'all' ? undefined : filterStatus.value,
    limit,
    offset,
    mine_only: viewScope.value === 'mine',
    user_id: viewScope.value === 'member' && filterMemberUserId.value
      ? filterMemberUserId.value
      : undefined,
  }
  if (!filterAllChannels.value) {
    q.provider = 'funshion_web'
    q.models = FUNSHION_MODEL_IDS.join(',')
  }
  return q
}

async function syncFilterEpisodesFromDrama() {
  if (!filterDramaId.value) {
    filterEpisodes.value = []
    filterEpisodeId.value = null
    filterEpisodeNumber.value = null
    return
  }
  filterEpisodes.value = await loadDramaEpisodesLite(filterDramaId.value)
  filterEpisodeNumber.value = null
  filterEpisodeId.value = null
  setLastStudioEpisodeNumber('video-funshion-filter', filterDramaId.value, null)
}

async function onFilterDramaChange() {
  if (!filterDramaId.value) filterAllChannels.value = false
  try {
    await syncFilterEpisodesFromDrama()
  } catch {
    toast.error('加载分集失败')
  }
  await reload()
}

function onFilterEpisodeChange({ episode_number, episode_id }) {
  filterEpisodeNumber.value = episode_number
  filterEpisodeId.value = episode_id
  if (filterDramaId.value) {
    setLastStudioEpisodeNumber('video-funshion-filter', filterDramaId.value, episode_number)
  }
  reload()
}

function onFilterAllChannelsChange() {
  reload()
}

function setViewScope(scope) {
  if (viewScope.value === scope) return
  viewScope.value = scope
  if (scope !== 'member') {
    filterMemberUserId.value = null
  }
  reload()
}

function onMemberFilterChange() {
  if (filterMemberUserId.value) {
    viewScope.value = 'member'
    reload()
    return
  }
  if (viewScope.value === 'member') {
    setViewScope('mine')
  }
}

async function loadLedger({ append = false, offset = 0, refreshVisible = false } = {}) {
  const pageLimit = refreshVisible
    ? Math.min(Math.max(items.value.length, pagination.value.limit), 100)
    : pagination.value.limit
  const pageOffset = refreshVisible ? 0 : offset
  const res = await videoAPI.ledger(buildQuery(pageOffset, pageLimit))
  const nextItems = (res?.items || []).map(normalizeItem)
  items.value = append ? [...items.value, ...nextItems] : nextItems
  stats.value = res?.stats || stats.value
  pagination.value = res?.pagination || pagination.value

  finalizeVideoLedgerItems(nextItems)
  void hydrateUpscaleJobs(append ? items.value : nextItems)
  void hydrateEraseJobs(append ? items.value : nextItems)
  if (!append) {
    persistVideoLedgerCache(videoLedgerCacheKey(), {
      items: items.value,
      stats: stats.value,
      pagination: pagination.value,
    })
  }
}

async function refreshLedger() {
  if (!items.value.length) {
    await loadLedger({ offset: 0 })
    return
  }
  await loadLedger({ refreshVisible: true })
}

async function reload() {
  if (!items.value.length) loading.value = true
  try {
    await loadLedger({ offset: 0 })
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!pagination.value.has_more || loadingMore.value) return
  loadingMore.value = true
  try {
    const nextOffset = pagination.value.offset + pagination.value.limit
    await loadLedger({ append: true, offset: nextOffset })
  } finally {
    loadingMore.value = false
  }
}

function setStatus(status) {
  filterStatus.value = status
  reload()
}

async function loadFunshionOptions() {
  try {
    const res = await videoAPI.funshionOptions()
    funshionModels.value = (res?.models || []).map(item => ({
      ...item,
      billing_unit: item.billing_unit || 'duration_resolution',
      credit_cost_flat: item.billing_unit === 'duration_resolution' ? null : (item.credit_cost_flat ?? null),
      credit_costs: item.credit_costs || buildFunshionCreditCosts(
        item.id,
        item.credit_cost_per_second_480p || item.credit_cost_per_second || 60,
        item.resolutions || ['480p', '720p'],
      ),
    }))
    funshionSessions.value = res?.sessions || []
    keyConfigured.value = !!res?.session_configured || funshionSessions.value.length > 0
    keyValid.value = !!res?.session_valid || funshionSessions.value.some(item => item.valid)
    if (selectedFunshionSessionId.value && !funshionSessions.value.some(item => item.id === selectedFunshionSessionId.value)) {
      selectedFunshionSessionId.value = ''
    }
    if (!isAdmin.value) selectedFunshionSessionId.value = ''
    if (funshionModels.value.length && !funshionModels.value.some(item => item.id === selectedModel.value)) {
      const preferred = funshionModels.value.find(item => item.id === DEFAULT_FUNSHION_MODEL)
      selectedModel.value = preferred?.id || funshionModels.value[0].id
    }
    applyFunshionResolutionsForModel(selectedModel.value, res)
  } catch {
    funshionModels.value = []
    funshionSessions.value = []
    keyConfigured.value = false
    keyValid.value = false
    selectedFunshionSessionId.value = ''
  }
}

function applyFunshionResolutionsForModel(modelId, optionsRes) {
  const model = funshionModels.value.find(item => item.id === modelId)
  const byModel = optionsRes?.resolutions_by_model?.[modelId]
    || model?.resolutions
  const isFull = String(modelId || '').includes('seedance-2.0')
    && !String(modelId || '').includes('fast')
    && !String(modelId || '').includes('2.5')
  const fallback = isFull ? ['480p', '720p', '1080p'] : ['480p', '720p']
  const list = Array.isArray(byModel) && byModel.length
    ? byModel.map(item => String(item))
    : (Array.isArray(optionsRes?.resolutions) && optionsRes.resolutions.length
      ? optionsRes.resolutions.map(item => String(item))
      : fallback)
  funshionResolutions.value = list
  const preferred = String(model?.default_resolution || optionsRes?.default_resolution || '480p')
  funshionDefaultResolution.value = list.includes(preferred) ? preferred : (list[0] || '480p')
}

watch(selectedModel, (modelId) => {
  if (!modelId) return
  applyFunshionResolutionsForModel(modelId)
})

async function onGenerate(payload) {
  if (generating.value) {
    toast.warning('正在提交中，请稍候')
    return
  }
  if (!selectedModel.value) {
    toast.error('请选择模型')
    return
  }
  if (!serviceAvailable.value) await loadFunshionOptions()
  if (!serviceAvailable.value) {
    toast.error(keyConfigured.value
      ? '通道8 视频服务暂时不可用，请稍后再试或联系管理员'
      : '通道8 视频服务尚未启用，请联系管理员')
    return
  }
  generating.value = true
  try {
    const generation = await videoAPI.generate({
      ...payload,
      funshion: true,
      provider: 'funshion_web',
      model: selectedModel.value,
      funshion_session_id: isAdmin.value ? (selectedFunshionSessionId.value || undefined) : undefined,
    })
    toast.success('通道8 任务已提交')
    filterStatus.value = 'all'
    await reload()
    void pollGeneration(generation?.id)
  } catch (err) {
    toast.error(formatVideoGenerationError(err?.message || '生成失败'))
    await reload()
  } finally {
    generating.value = false
  }
}

async function pollGeneration(generationId) {
  if (!generationId) return
  for (let i = 0; i < 120; i++) {
    await sleep(5000)
    try {
      const res = await videoAPI.get(generationId)
      await refreshLedger()
      if (res?.status === 'completed') {
        toast.success('视频生成完成')
        return
      }
      if (res?.status === 'failed') {
        filterStatus.value = 'failed'
        await reload()
        toast.error(formatVideoGenerationError(res?.error_msg || res?.errorMsg || '视频生成失败，可在上方列表重新生成'))
        return
      }
    } catch {
      // ignore transient poll errors
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function startPolling() {
  stopPolling()
  pollTimer = setInterval(async () => {
    if (!hasActiveTasks.value || loadingMore.value) return
    try {
      await refreshLedger()
    } catch {
      // ignore
    }
  }, 5000)
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

onMounted(() => {
  // 通道8 全员开放；不再按权限跳转走
  const cached = restoreVideoLedgerCache(videoLedgerCacheKey())
  if (cached?.items?.length) {
    items.value = cached.items.map(normalizeItem)
    stats.value = cached.stats || stats.value
    pagination.value = cached.pagination || pagination.value
    finalizeVideoLedgerItems(items.value)
  } else {
    loading.value = true
  }
  void Promise.all([
    loadFunshionOptions(),
    loadActiveTeamMembers(),
    loadVideoDramasLite(dramas),
    filterDramaId.value ? syncFilterEpisodesFromDrama() : Promise.resolve(),
  ])
  void loadLedger({ offset: 0 }).finally(() => {
    loading.value = false
    startPolling()
  })
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style scoped>
.studio-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background:
    radial-gradient(circle at top right, rgba(76, 125, 255, 0.1), transparent 42%),
    radial-gradient(circle at top left, rgba(36, 180, 126, 0.08), transparent 35%),
    var(--bg-base);
}

.studio-composer-wrap {
  flex-shrink: 0;
  position: relative;
  z-index: 20;
}

.studio-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 24px 10px;
  flex-shrink: 0;
  flex-wrap: nowrap;
}

.studio-header-copy {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-shrink: 0;
}

.studio-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  white-space: nowrap;
}

.studio-header-actions {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: nowrap;
  justify-content: flex-end;
  min-width: 0;
  flex: 1;
}

.studio-header-actions .studio-filter-select {
  min-width: 0;
  max-width: 160px;
}

.studio-scope-toggle {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
}

.studio-scope-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.studio-scope-btn.active {
  background: var(--accent-bg);
  color: var(--accent-text);
}

.studio-member-select.active {
  border-color: var(--accent);
  color: var(--accent-text);
}

.studio-filter-select {
  min-width: 110px;
  max-width: 160px;
  padding: 5px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-1);
  font-size: 12px;
  text-overflow: ellipsis;
}

.studio-tabs {
  display: flex;
  gap: 8px;
  padding: 0 24px 12px;
  flex-shrink: 0;
}

.studio-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
}

.studio-tab.active {
  border-color: var(--accent);
  background: var(--accent-bg);
  color: var(--accent-text);
}

.studio-feed {
  flex: 1;
  overflow: auto;
  min-height: 0;
  padding: 0 24px;
}

.studio-feed-spacer {
  height: 180px;
}

.studio-empty {
  padding: 64px 24px;
  text-align: center;
  color: var(--text-3);
}

.studio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 14px;
}

.studio-card {
  border-radius: 16px;
  overflow: hidden;
  background: var(--bg-1);
  border: 1px solid var(--border);
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.studio-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
}

.studio-card-media {
  position: relative;
  background: #000;
  overflow: hidden;
}

.ratio-portrait { aspect-ratio: 2 / 3; }
.ratio-landscape { aspect-ratio: 3 / 2; }
.ratio-square { aspect-ratio: 1 / 1; }

.studio-card-media video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.studio-card-loading,
.studio-card-fallback {
  width: 100%;
  height: 100%;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
  text-align: center;
  color: var(--text-3);
  font-size: 12px;
}

.studio-spinner {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, 0.15);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}

@keyframes spin { to { transform: rotate(360deg); } }

.studio-card-error {
  margin: 0;
  font-size: 11px;
  color: #ef5350;
  line-height: 1.4;
}

.studio-card-ref-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
}

.studio-card-status {
  position: absolute;
  top: 8px;
  right: 8px;
}

.studio-card-download {
  position: absolute;
  bottom: 8px;
  right: 8px;
  z-index: 2;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 999px;
  background: rgba(15, 20, 28, 0.72);
  color: #fff;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.studio-card-body {
  padding: 10px 12px 12px;
}

.studio-card-prompt {
  margin: 0 0 8px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-1);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.studio-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  font-size: 11px;
}

.studio-card-download-link,
.studio-card-retry-link {
  margin-left: auto;
  padding: 0;
  border: none;
  background: none;
  font-size: 11px;
  cursor: pointer;
}

.studio-card-download-link {
  color: var(--accent);
}

.studio-card-retry-link {
  color: var(--danger, #e5484d);
}

.studio-more {
  display: flex;
  justify-content: center;
  margin: 20px 0;
}

.studio-detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(0, 0, 0, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.studio-detail {
  width: min(960px, 100%);
  max-height: 90vh;
  overflow: auto;
  padding: 16px;
}

.studio-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.studio-detail-head h3 {
  margin: 0 0 4px;
  font-size: 18px;
}

.studio-detail-body {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 16px;
}

.studio-detail-media {
  border-radius: 14px;
  overflow: hidden;
  background: #000;
}

.studio-detail-player {
  width: 100%;
  display: block;
}

.studio-detail-empty {
  min-height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: var(--text-3);
  text-align: center;
}

.studio-detail-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.studio-detail-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.studio-detail-refs img {
  width: 56px;
  height: 56px;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid var(--border);
}

.studio-detail-prompt {
  margin: 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 320px;
  overflow: auto;
}

.studio-detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.studio-card {
  position: relative;
}

.studio-card-media-wrap {
  position: relative;
}

.studio-card-ribbons {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.studio-card-erase-ribbon,
.studio-card-upscale-ribbon {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 10px;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

.studio-card-erase-ribbon {
  background: linear-gradient(90deg, #0ea5e9 0%, #2563eb 50%, #4f46e5 100%);
  box-shadow: 0 -6px 18px rgba(37, 99, 235, 0.35);
}

.studio-card-erase-ribbon::before {
  content: '✓';
  font-size: 12px;
}

.studio-card-upscale-ribbon {
  background: linear-gradient(90deg, #ff6a00 0%, #ee0935 50%, #c4008c 100%);
  box-shadow: 0 -6px 18px rgba(238, 9, 53, 0.35);
}

.studio-card-upscale-ribbon::before {
  content: '★';
  font-size: 12px;
}

.studio-card-erase-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.studio-detail-erase-pair {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.studio-upscale-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.4;
}

.studio-upscale-chip.is-done {
  color: #ffb070;
  background: rgba(255, 138, 61, 0.16);
}

.studio-upscale-chip.is-busy {
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.16);
}

.studio-upscale-chip.is-failed {
  color: #fca5a5;
  background: rgba(239, 68, 68, 0.14);
}

.studio-card-upscale-btn {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 7px 10px;
  border: 1px solid rgba(255, 138, 61, 0.45);
  border-radius: 8px;
  background: rgba(255, 138, 61, 0.12);
  color: #ff9a4d;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.studio-card-upscale-btn.is-done {
  border-color: rgba(255, 138, 61, 0.55);
  background: linear-gradient(135deg, rgba(255, 106, 0, 0.28), rgba(238, 9, 53, 0.18));
  color: #ffb070;
}

.studio-card-upscale-btn.is-busy {
  border-color: rgba(59, 130, 246, 0.45);
  background: rgba(59, 130, 246, 0.14);
  color: #93c5fd;
}

.studio-card-upscale-btn.is-failed {
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.12);
  color: #fca5a5;
}

.studio-detail-media {
  position: relative;
}

.studio-detail-media-label {
  position: absolute;
  left: 10px;
  top: 10px;
  z-index: 2;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  color: #fff;
}

.studio-detail-media-label.is-upscale {
  background: rgba(238, 9, 53, 0.85);
}

.studio-detail-media-label.is-erase {
  background: rgba(59, 130, 246, 0.92);
}

@media (max-width: 860px) {
  .studio-header,
  .studio-tabs,
  .studio-feed { padding-left: 16px; padding-right: 16px; }
  .studio-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .studio-detail-body { grid-template-columns: 1fr; }
}
</style>
