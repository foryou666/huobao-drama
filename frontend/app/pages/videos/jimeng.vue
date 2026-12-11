<template>
  <div class="studio-page">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">通道4</h1>
        <StudioGuideButton
          title="通道4 使用说明"
          :text="`S通道4：当前模型参考上限 ${refLimitsHint}。S 2.5 最长 30 秒、图≤30/音视频各≤10（合计≤50），可选 480p / 720p / 1080p（对齐官网实付）；2.0 档 9图3音3视频、最长 15 秒（仅 720p）。S 2.5 用户自带参考视频时按标价 7 折扣积分。提示词可用 @图片N @视频N @音频N。同一用户同一项目会自动复用同一个即梦 Session；换用户或换项目时自动分配其他 Session（需管理员预先配置多个 Session），以实现创作隔离。`"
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
          v-if="isAdmin && jimengSessions.length > 1"
          v-model="selectedSessionId"
          class="studio-filter-select"
          title="管理员可指定 Session；选「全部」则按用户+项目自动分配"
        >
          <option value="">全部（自动分配）</option>
          <option v-for="s in jimengSessions" :key="s.id" :value="s.id">
            {{ sessionOptionLabel(s) }}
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
        <p>还没有视频，在底部输入描述并点击「通道4」</p>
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
                aria-label="已跑高清"
              >已跑高清</span>
            </div>
          </div>

          <div class="studio-card-body">
            <p class="studio-card-prompt">{{ previewPrompt(item.prompt) }}</p>
            <div class="studio-card-meta">
              <span class="mono dim">#{{ item.id }}</span>
              <span v-if="item.model" class="tag tag-accent">{{ modelTagLabel(item) }}</span>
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
                v-if="isFailed(item) && isNativeChannelItem(item)"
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
              <StudioRunningHubSubtitleErase
                :video-id="item.id"
                engine="ltx"
                compact
                :initial-job="eraseJobsLtxByVideoId[item.id] || null"
                @updated="(job) => onEraseUpdated(job, 'ltx')"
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
        jimeng-mode
        :generating="generating"
        :dramas="dramas"
        :default-drama-id="filterDramaId"
        :jimeng-models="displayModels"
        :fixed-model="selectedModel"
        :ref-limits-override="selectedRefLimits"
        :credit-cost-per-second="selectedCreditCostPerSecond"
        :credit-cost-per-second-list="selectedCreditCostPerSecondList"
        :reference-video-multiplier="effectiveReferenceVideoMultiplier"
        drama-preference-scope="video-jimeng"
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
            <p class="dim">
              {{ formatTime(detailItem.created_at) }}
              <template v-if="filterAllChannels"> · {{ studioChannelLabel(detailItem.provider) }}</template>
              · {{ modelTagLabel(detailItem) }}
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" @click="detailItem = null">关闭</button>
        </div>

        <div class="studio-detail-body">
          <div class="studio-detail-media-col">
            <div class="studio-detail-media-block" :class="cardRatioClass(detailItem)">
              <div class="studio-detail-media-label">原片</div>
              <div class="studio-detail-media">
                <video
                  v-if="playableUrl(detailItem)"
                  :src="displayUrl(playableUrl(detailItem))"
                  controls
                  playsinline
                  autoplay
                  class="studio-detail-player"
                />
                <div v-else class="studio-detail-empty">
                  {{ detailItem.error_msg || statusLabel(detailItem.status) }}
                </div>
              </div>
            </div>
            <div
              v-if="detailErasePlayUrl"
              class="studio-detail-media-block"
              :class="cardRatioClass(detailItem)"
            >
              <div class="studio-detail-media-label is-erase">{{ detailEraseLabel }}</div>
              <div class="studio-detail-media">
                <video
                  :src="detailErasePlayUrl"
                  controls
                  playsinline
                  class="studio-detail-player"
                />
              </div>
            </div>
            <div
              v-if="detailUpscalePlayUrl"
              class="studio-detail-media-block"
              :class="cardRatioClass(detailItem)"
            >
              <div class="studio-detail-media-label is-upscale">高清</div>
              <div class="studio-detail-media">
                <video
                  :src="detailUpscalePlayUrl"
                  controls
                  playsinline
                  class="studio-detail-player"
                />
              </div>
            </div>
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
            <div class="studio-detail-actions">
              <button
                v-if="playableUrl(detailItem)"
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="detailDownloading"
                @click="downloadDetail"
              >
                {{ detailDownloading ? '下载中…' : '下载原片' }}
              </button>
              <button type="button" class="btn btn-sm" @click="reuseDetail">复用到输入框</button>
              <button
                v-if="isFailed(detailItem) && isNativeChannelItem(detailItem)"
                type="button"
                class="btn btn-sm btn-primary"
                :disabled="generating"
                @click="retryItem(detailItem)"
              >
                {{ generating ? '提交中…' : '重新生成' }}
              </button>
              <button type="button" class="btn btn-sm" @click="copyPrompt(detailItem.prompt)">复制提示词</button>
            </div>
            <StudioChannel2Upscale
              v-if="playableUrl(detailItem) && !isProcessing(detailItem)"
              :video-id="detailItem.id"
              :duration-sec="detailItem.duration"
              :source-url="playableUrl(detailItem)"
              :initial-job="upscaleJobsByVideoId[detailItem.id] || null"
              action-name="跑高清"
              @updated="onUpscaleUpdated"
            />
            <div
              v-if="playableUrl(detailItem) && !isProcessing(detailItem)"
              class="studio-detail-erase-pair"
            >
              <StudioRunningHubSubtitleErase
                :video-id="detailItem.id"
                engine="ltx"
                :initial-job="eraseJobsLtxByVideoId[detailItem.id] || null"
                @updated="(job) => onEraseUpdated(job, 'ltx')"
              />
              <StudioRunningHubSubtitleErase
                :video-id="detailItem.id"
                engine="volc_pro"
                :initial-job="eraseJobsVolcByVideoId[detailItem.id] || null"
                @updated="(job) => onEraseUpdated(job, 'volc_pro')"
              />
            </div>
            <pre class="studio-detail-prompt">{{ detailItem.prompt || '—' }}</pre>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import { copyText } from '~/utils/copy-text.js'
import { videoAPI, videoUpscaleAPI } from '~/composables/useApi'
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import StudioChannel2Upscale from '~/components/StudioChannel2Upscale.vue'
import StudioRunningHubSubtitleErase from '~/components/StudioRunningHubSubtitleErase.vue'
import { mediaDisplayUrl, videoPosterDisplayUrl, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { formatRefLimitsHint, JIMENG_REF_LIMITS } from '~/constants/video-channels.js'
import {
  buildVideoLedgerCacheKey,
  restoreVideoLedgerCache,
  persistVideoLedgerCache,
  loadVideoDramasLite,
  loadDramaEpisodesLite,
  finalizeVideoLedgerItems,
  needsVideoLocalRepair,
  repairVideoLocalIfNeeded,
} from '~/utils/video-studio-page.js'
import {
  setLastStudioEpisodeNumber,
} from '~/utils/studio-episode-preference.js'
import { studioChannelLabel } from '~/utils/studio-channel-label.js'
import StudioEpisodePicker from '~/components/StudioEpisodePicker.vue'
import StudioAllChannelsToggle from '~/components/StudioAllChannelsToggle.vue'
import { modelTagWithResolution } from '~/utils/video-resolution-label.js'
import { publicVideoModelLabel } from '~/utils/seedance-display.js'
import { confirmJimengSubmitIfActiveTasks } from '~/utils/jimeng-submit-confirm.js'
import { buildLedgerRetryContentRefs } from '~/utils/studio-video-refs.js'

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-jimeng-v1'

const JIMENG_MODEL_IDS = [
  'jimeng-video-seedance-2.5',
  'jimeng-video-seedance-2.5-flash',
  'jimeng-video-seedance-2.0-fast',
  'jimeng-video-seedance-2.0',
]

const DEFAULT_JIMENG_MODEL = 'jimeng-video-seedance-2.5'

const JIMENG_SEEDANCE_25_REF_LIMITS = { images: 30, audios: 10, videos: 10, max_total: 50 }
const JIMENG_SEEDANCE_25_FLASH_REF_LIMITS = { images: 10, audios: 5, videos: 5, max_total: 20 }

function refLimitsForModel(modelId) {
  const id = String(modelId || '')
  if (id.includes('seedance-2.5-flash')) return JIMENG_SEEDANCE_25_FLASH_REF_LIMITS
  if (id.includes('seedance-2.5')) return JIMENG_SEEDANCE_25_REF_LIMITS
  return JIMENG_REF_LIMITS
}

const DEFAULT_JIMENG_MODELS = [
  { id: 'jimeng-video-seedance-2.5', label: 'S 2.5', credit_cost_per_second: 200, credit_costs_by_resolution: { '480p': 120, '720p': 200, '1080p': 640 }, resolutions: ['480p', '720p', '1080p'], duration_min: 4, duration_max: 30, duration_default: 10, ref_limits: { images: 30, audios: 10, videos: 10, max_total: 50 } },
  { id: 'jimeng-video-seedance-2.5-flash', label: 'S 2.5 Flash', credit_cost_per_second: 160, credit_costs_by_resolution: { '480p': 96, '720p': 160 }, resolutions: ['480p', '720p'], duration_min: 4, duration_max: 30, duration_default: 10, ref_limits: { images: 10, audios: 5, videos: 5, max_total: 20 } },
  { id: 'jimeng-video-seedance-2.0-fast', label: 'Seedance 2.0 Fast VIP', credit_cost_per_second: 60, credit_cost_per_second_list: 110, discount_multiplier: 0.55, duration_min: 4, duration_max: 15, duration_default: 5, ref_limits: { images: 9, audios: 3, videos: 3, max_total: 12 } },
  { id: 'jimeng-video-seedance-2.0', label: 'Seedance 2.0 VIP', credit_cost_per_second: 140, credit_cost_per_second_with_ref_video: 230, reference_video_multiplier: 1.625, duration_min: 4, duration_max: 15, duration_default: 5, ref_limits: { images: 9, audios: 3, videos: 3, max_total: 12 } },
]

const route = useRoute()
const { isAdmin, user } = useAuth()
const { activeTeamMembers, loadActiveTeamMembers } = useTeam()

const loading = ref(false)
const loadingMore = ref(false)
const generating = ref(false)
const jimengModels = ref([])
const jimengSessions = ref([])
const selectedSessionId = ref('')
const sessionConfigured = ref(false)
const sessionValid = ref(false)
const selectedModel = ref(DEFAULT_JIMENG_MODEL)
const seedance25ReferenceVideoMultiplier = ref(0.7)
const vipReferenceVideoMultiplier = ref(1.625)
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
const repairingVideoIds = ref(new Set())
const upscaleJobsByVideoId = ref({})
const eraseJobsLtxByVideoId = ref({})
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
  jimengModels.value.length ? jimengModels.value : DEFAULT_JIMENG_MODELS,
)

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

const serviceAvailable = computed(() => sessionConfigured.value && sessionValid.value)

const selectableTeamMembers = computed(() => {
  const selfId = user.value?.id
  return activeTeamMembers.value.filter(m => m.user_id !== selfId)
})

function sessionOptionLabel(session) {
  const label = session?.label || '未命名'
  const masked = session?.session_id_masked || ''
  const status = session?.valid ? '' : '（无效）'
  const active = session?.is_active ? ' · 默认' : ''
  return `${label} ${masked}${status}${active}`.trim()
}

const selectedCreditCostPerSecond = computed(() => {
  const model = displayModels.value.find(item => item.id === selectedModel.value)
  const cost = model?.credit_cost_per_second ?? model?.credit_cost
  return cost != null && Number.isFinite(Number(cost)) ? Number(cost) : 48
})

const selectedCreditCostPerSecondList = computed(() => {
  const model = displayModels.value.find(item => item.id === selectedModel.value)
  const list = model?.credit_cost_per_second_list
  return list != null && Number.isFinite(Number(list)) ? Number(list) : null
})

const effectiveReferenceVideoMultiplier = computed(() => {
  const id = String(selectedModel.value || '')
  if (id.includes('seedance-2.5')) return seedance25ReferenceVideoMultiplier.value
  if (id.includes('seedance-2.0') && !id.includes('fast') && !id.includes('mini')) {
    const model = displayModels.value.find(item => item.id === selectedModel.value)
    const fromModel = Number(model?.reference_video_multiplier)
    if (Number.isFinite(fromModel) && fromModel > 1) return fromModel
    const withRef = Number(model?.credit_cost_per_second_with_ref_video)
    const base = Number(model?.credit_cost_per_second)
    if (Number.isFinite(withRef) && withRef > 0 && Number.isFinite(base) && base > 0) {
      return withRef / base
    }
    return vipReferenceVideoMultiplier.value
  }
  return 1
})

function modelLabel(modelId) {
  const fromApi = displayModels.value.find(item => item.id === modelId)?.label || ''
  const legacy = fromApi
    ? ''
    : (/^jimeng-video-/i.test(String(modelId || ''))
      ? String(modelId).replace(/^jimeng-video-/i, '即梦 ').replace(/-/g, ' ')
      : '')
  return publicVideoModelLabel(modelId, fromApi || legacy)
}

function modelTagLabel(item) {
  return modelTagWithResolution(item, modelLabel)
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
    resolution: row.resolution || '',
    width: row.width ?? null,
    height: row.height ?? null,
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
    storyboard_exists: row.storyboard_exists ?? null,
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

function isNativeChannelItem(item) {
  return String(item?.provider || '') === 'jimeng_web'
}

function buildPayloadFromItem(item) {
  const refs = buildLedgerRetryContentRefs(item)

  const payload = {
    prompt: item?.prompt || '',
    duration: Number(item?.duration || 15),
    aspect_ratio: item?.aspect_ratio || item?.aspectRatio || '9:16',
    drama_id: item?.drama_id ? Number(item.drama_id) : undefined,
  }

  if (String(item?.model || '').includes('seedance-2.5')) {
    const res = String(item?.resolution || '').trim().toLowerCase()
    payload.resolution = res === '480p' || res === '1080p' ? res : '720p'
  }

  if (refs.length) {
    payload.content_refs = refs
    payload.reference_mode = 'multiple'
    payload.reference_image_urls = refs.filter(ref => ref.type === 'image').map(ref => ref.url)
  }

  return payload
}

async function retryItem(item) {
  if (!item || generating.value) return
  const model = String(item?.model || '').trim()
  if (model && jimengModels.value.some(m => m.id === model)) {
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

function patchItemInList(fixed) {
  const idx = items.value.findIndex(row => row.id === fixed.id)
  if (idx < 0) return
  items.value[idx] = fixed
  items.value = [...items.value]
  finalizeVideoLedgerItems([fixed])
}

async function repairDetailIfNeeded(item) {
  if (!needsVideoLocalRepair(item) || repairingVideoIds.value.has(item.id)) return
  repairingVideoIds.value.add(item.id)
  try {
    const fixed = await repairVideoLocalIfNeeded(item, {
      refresh: id => videoAPI.refresh(id),
      normalizeItem,
    })
    if (fixed) {
      patchItemInList(fixed)
      if (detailItem.value?.id === fixed.id) detailItem.value = fixed
    }
  } finally {
    repairingVideoIds.value.delete(item.id)
  }
}

function openDetail(item) {
  detailItem.value = item
  void repairDetailIfNeeded(item)
}

async function reuseDetail() {
  if (!detailItem.value) return
  if (detailItem.value.model && JIMENG_MODEL_IDS.includes(detailItem.value.model)) {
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
    const play = displayUrl(playableUrl(item)) || playableUrl(item)
    await downloadMediaFile(playableUrl(item), videoDownloadName(item), {
      item,
      videoGenerationId: item.id,
      playUrl: play,
    })
    toast.success('开始下载原片')
  } catch (e) {
    toast.error(e?.message || '下载失败')
  }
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

function onEraseUpdated(job, engine = 'ltx') {
  const vid = Number(job?.video_generation_id)
  if (!Number.isFinite(vid) || vid <= 0) return
  if (engine === 'volc_pro') {
    if (eraseJobUnchanged(eraseJobsVolcByVideoId.value[vid], job)) return
    eraseJobsVolcByVideoId.value = { ...eraseJobsVolcByVideoId.value, [vid]: job }
  } else {
    if (eraseJobUnchanged(eraseJobsLtxByVideoId.value[vid], job)) return
    eraseJobsLtxByVideoId.value = { ...eraseJobsLtxByVideoId.value, [vid]: job }
  }
}

function eraseJobFor(item, engine = 'ltx') {
  const map = engine === 'volc_pro' ? eraseJobsVolcByVideoId.value : eraseJobsLtxByVideoId.value
  return map[item?.id] || null
}

function isEraseDone(item) {
  const ltx = eraseJobFor(item, 'ltx')
  const volc = eraseJobFor(item, 'volc_pro')
  return !!(
    (ltx && ltx.status === 'completed' && (ltx.output_video_url || ltx.output_video_path))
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
  if (job.status === 'completed' && job.output_video_url) return '已跑高清'
  if (job.status === 'failed') return '跑高清失败'
  if (job.status === 'queued') {
    const ahead = Math.max(0, Number(job.queue_ahead) || 0)
    return ahead > 0 ? `排队中·前${ahead}` : '排队中'
  }
  if (job.status === 'uploading' || job.status === 'processing') return '跑高清中'
  return ''
}

function upscaleCardButtonLabel(item) {
  const job = upscaleJobFor(item)
  const label = upscaleStatusLabel(item)
  if (label === '已跑高清') return '查看高清'
  if (job?.status === 'queued') return label || '排队中'
  if (job?.status === 'uploading' || job?.status === 'processing') return '跑高清中…'
  if (label === '跑高清失败') return '重新跑高清'
  return '跑高清'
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
  const ltx = eraseJobFor(detailItem.value, 'ltx')
  const job = (
    (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path) && volc)
    || (ltx?.status === 'completed' && (ltx.output_video_url || ltx.output_video_path) && ltx)
    || null
  )
  if (!job) return ''
  const path = job.output_video_url || job.output_video_path
  return displayUrl(path) || path
})

const detailEraseLabel = computed(() => {
  if (!detailErasePlayUrl.value || !detailItem.value) return '去字幕'
  const volc = eraseJobFor(detailItem.value, 'volc_pro')
  if (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path)) return '去字幕·火山'
  return '去字幕·LTX'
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
    const [ltxRes, volcRes] = await Promise.all([
      videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'ltx'),
      videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'volc_pro'),
    ])
    const nextLtx = { ...eraseJobsLtxByVideoId.value }
    const nextVolc = { ...eraseJobsVolcByVideoId.value }
    let ltxChanged = false
    let volcChanged = false
    for (const [key, job] of Object.entries(ltxRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextLtx[id], job)) continue
      nextLtx[id] = job
      ltxChanged = true
    }
    for (const [key, job] of Object.entries(volcRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextVolc[id], job)) continue
      nextVolc[id] = job
      volcChanged = true
    }
    if (ltxChanged) eraseJobsLtxByVideoId.value = nextLtx
    if (volcChanged) eraseJobsVolcByVideoId.value = nextVolc
  } catch {
    /* ignore */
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
    q.provider = 'jimeng_web'
    q.models = JIMENG_MODEL_IDS.join(',')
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
  // 列表筛选默认看全集；创作区仍按偏好记住具体集数
  filterEpisodeNumber.value = null
  filterEpisodeId.value = null
  setLastStudioEpisodeNumber('video-jimeng-filter', filterDramaId.value, null)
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
    setLastStudioEpisodeNumber('video-jimeng-filter', filterDramaId.value, episode_number)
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
  if (!append) {
    persistVideoLedgerCache(videoLedgerCacheKey(), {
      items: items.value,
      stats: stats.value,
      pagination: pagination.value,
    })
  }
  const hydrateList = append ? nextItems : items.value
  void hydrateUpscaleJobs(hydrateList)
  void hydrateEraseJobs(hydrateList)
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

async function loadJimengOptions() {
  try {
    const res = await videoAPI.jimengOptions()
    jimengModels.value = (res?.models || []).map(item => ({
      ...item,
      credit_cost_per_second: item.credit_cost_per_second ?? item.credit_cost ?? 50,
      credit_costs_by_resolution: item.credit_costs_by_resolution ?? null,
      credit_costs_by_resolution_list: item.credit_costs_by_resolution_list ?? null,
      credit_cost_per_second_list: item.credit_cost_per_second_list ?? null,
      discount_multiplier: item.discount_multiplier ?? null,
      user_discount_multiplier: item.user_discount_multiplier ?? null,
    }))
    jimengSessions.value = res?.sessions || []
    sessionConfigured.value = !!res?.session_configured || jimengSessions.value.length > 0
    sessionValid.value = !!res?.session_valid || jimengSessions.value.some(item => item.valid)
    // 默认「全部（自动分配）」；仅当当前已选手动 Session 且仍有效时保留
    if (selectedSessionId.value && !jimengSessions.value.some(item => item.id === selectedSessionId.value)) {
      selectedSessionId.value = ''
    }
    if (!isAdmin.value) selectedSessionId.value = ''
    if (jimengModels.value.length && !jimengModels.value.some(item => item.id === selectedModel.value)) {
      const preferred = jimengModels.value.find(item => item.id === DEFAULT_JIMENG_MODEL)
      selectedModel.value = preferred?.id || jimengModels.value[0].id
    }
    const mult25 = Number(res?.reference_video_multiplier)
    if (Number.isFinite(mult25) && mult25 > 0) seedance25ReferenceVideoMultiplier.value = mult25
    const multVip = Number(res?.vip_reference_video_multiplier)
    if (Number.isFinite(multVip) && multVip > 1) vipReferenceVideoMultiplier.value = multVip
  } catch {
    jimengModels.value = []
    jimengSessions.value = []
    sessionConfigured.value = false
    sessionValid.value = false
    selectedSessionId.value = ''
  }
}

async function onGenerate(payload) {
  if (generating.value) {
    toast.warning('正在提交中，请稍候')
    return
  }
  if (!selectedModel.value) {
    toast.error('请选择模型')
    return
  }
  if (!serviceAvailable.value) await loadJimengOptions()
  if (!serviceAvailable.value) {
    toast.error(sessionConfigured.value
      ? '即梦视频服务暂时不可用，请稍后再试或联系管理员'
      : '即梦视频服务尚未启用，请联系管理员')
    return
  }
  const confirmed = await confirmJimengSubmitIfActiveTasks(JIMENG_MODEL_IDS)
  if (!confirmed) return
  generating.value = true
  try {
    const generation = await videoAPI.generate({
      ...payload,
      jimeng: true,
      provider: 'jimeng_web',
      model: selectedModel.value,
      jimeng_session_id: isAdmin.value ? (selectedSessionId.value || undefined) : undefined,
    })
    toast.success('即梦视频任务已提交')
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
    loadJimengOptions(),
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
  flex: 0 1 auto;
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
  color: #fff;
  background: linear-gradient(135deg, #ff6a00 0%, #ee0935 55%, #c4008c 100%);
  box-shadow: 0 2px 8px rgba(238, 9, 53, 0.35);
}

.studio-upscale-chip.is-busy {
  color: #9a3412;
  background: #ffedd5;
  border: 1px solid #fdba74;
}

.studio-upscale-chip.is-failed {
  color: #991b1b;
  background: #fee2e2;
  border: 1px solid #fca5a5;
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
  margin-left: auto;
  color: var(--accent);
}

.studio-card-retry-link {
  color: var(--danger, #e5484d);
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
  transition: background 0.15s ease, border-color 0.15s ease, filter 0.15s ease;
}

.studio-card-upscale-btn:hover {
  background: rgba(255, 138, 61, 0.22);
  border-color: rgba(255, 138, 61, 0.7);
  filter: brightness(1.05);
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

.studio-detail-media-col {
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
  color: var(--text-2);
}

.studio-detail-media-label.is-erase {
  color: #0284c7;
}

.studio-detail-media-label.is-upscale {
  color: #1d4ed8;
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

@media (max-width: 860px) {
  .studio-header,
  .studio-tabs,
  .studio-feed { padding-left: 16px; padding-right: 16px; }
  .studio-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .studio-detail-body { grid-template-columns: 1fr; }
}
</style>
