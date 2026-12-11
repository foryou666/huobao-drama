<template>
  <div class="studio-page">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">视频生成（通道10）</h1>
        <StudioGuideButton title="通道10 使用说明">
          <p class="studio-guide-line">支持文生视频与参考图/视频/音频，素材需公网 URL；人像素材需先走提审。</p>
          <p class="studio-guide-line studio-guide-emphasize">可选 S 2.0 Fast / 2.0 / 2.5；积分按时长×分辨率（对齐通道9）。2.0 最长 15s、参考 9图/3视频/3音频；2.5 最长 30s、参考 30图/10视频/10音频。</p>
        </StudioGuideButton>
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
        <p>还没有视频，在底部输入描述并点击「生成视频」</p>
      </div>

      <div v-else class="studio-grid">
        <article
          v-for="item in items"
          :key="item.id"
          class="studio-card"
          @click="openDetail(item)"
        >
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

          <div class="studio-card-body">
            <p class="studio-card-prompt">{{ previewPrompt(item.prompt) }}</p>
            <div class="studio-card-meta">
              <span class="mono dim">#{{ item.id }}</span>
              <span v-if="item.model" class="tag tag-accent">{{ modelLabel(item.model) }}</span>
              <span v-if="item.is_manual" class="tag">手动</span>
              <span v-if="item.drama_title" class="dim">{{ item.drama_title }}</span>
              <span v-if="filterAllChannels" class="tag tag-channel">{{ studioChannelLabel(item.provider) }}</span>
              <span v-if="episodeNumberTag(item.episode_number)" class="tag">{{ episodeNumberTag(item.episode_number) }}</span>
              <span v-if="!item.storyboard_exists && item.storyboard_id" class="tag tag-warn">分镜已删</span>
              <button
                v-if="playableUrl(item)"
                type="button"
                class="studio-card-download-link"
                @click.stop="downloadItem(item)"
              >
                下载
              </button>
            </div>
            <p v-if="operatorLabel(item)" class="studio-card-operator">操作人 {{ operatorLabel(item) }}</p>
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
      <div v-if="sparkHubModels.length" class="studio-channel-bar studio-channel-bar-composer">
        <div class="studio-channel-bar-row">
          <label class="studio-select-field">
            <span class="studio-select-label">档位</span>
            <select v-model="selectedSparkHubModel" class="studio-model-select">
              <option
                v-for="m in sparkHubModels"
                :key="m.id"
                :value="String(m.id)"
              >
                {{ lineOptionLabel(m) }}
              </option>
            </select>
          </label>
          <span class="studio-channel-tip">S2.0 fast 更快 · S2.0满血 更高质量</span>
          <span class="dim studio-channel-tip-limits">
            参考上限 {{ channelRefLimits.images }}图 / {{ channelRefLimits.videos }}视频 / {{ channelRefLimits.audios }}音频
          </span>
        </div>
        <p v-if="selectedSparkHubPricing?.description" class="studio-channel-hint dim">
          {{ selectedSparkHubPricing.description }}
        </p>
      </div>
      <VideoStudioComposer
        ref="composerRef"
        :generating="generating"
        :dramas="dramas"
        :default-drama-id="filterDramaId"
        :spark-hub-mode="true"
        :spark-hub-resolutions="sparkHubResolutions"
        :spark-hub-default-resolution="sparkHubDefaultResolution"
        :fixed-config-id="sparkHubConfigId"
        :fixed-model="selectedSparkHubModel"
        :credit-cost-hint="selectedCreditHint"
        :ref-limits-override="channelRefLimits"
        :duration-min="sparkDurationMin"
        :duration-max="sparkDurationMax"
        :show-ref-mode-toggle="false"
        drama-preference-scope="video-spark-hub"
        require-episode
        @update:fixed-model="selectedSparkHubModel = $event"
        @generate="onGenerate"
      />
    </div>

    <div v-if="detailItem" class="studio-detail-overlay" @click.self="detailItem = null">
      <div class="studio-detail card">
        <div class="studio-detail-head">
          <div>
            <h3>视频详情 #{{ detailItem.id }}</h3>
            <p class="dim">{{ formatTime(detailItem.created_at) }}</p>
            <p v-if="operatorLabel(detailItem)" class="studio-detail-operator">操作人 {{ operatorLabel(detailItem) }}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" @click="detailItem = null">关闭</button>
        </div>

        <div class="studio-detail-body">
          <div class="studio-detail-media" :class="cardRatioClass(detailItem)">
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

          <div class="studio-detail-side">
            <div v-if="detailItem.reference_images?.length" class="studio-detail-refs">
              <img
                v-for="(ref, idx) in detailItem.reference_images"
                :key="ref.path + idx"
                :src="displayUrl(ref.display_url || ref.path)"
                alt=""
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
              <button type="button" class="btn btn-sm" @click="copyPrompt(detailItem.prompt)">复制提示词</button>
              <NuxtLink
                v-if="episodeLink(detailItem)"
                :to="episodeLink(detailItem)"
                class="btn btn-sm"
              >
                打开分镜工作台
              </NuxtLink>
            </div>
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
import { videoAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import { useTeam } from '~/composables/useTeam'
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import { mediaDisplayUrl, seedMediaUrlCacheFromLedgerItems, videoPosterDisplayUrl, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { sanitizeUserFacingProviderError } from '~/utils/provider-error-sanitize.js'
import { publicVideoModelLabel } from '~/utils/seedance-display.js'
import { videoStyleHiddenFromStudio } from '~/utils/video-studio-visibility.js'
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
import { episodeNumberTag } from '~/utils/episode-badge'
import StudioAllChannelsToggle from '~/components/StudioAllChannelsToggle.vue'

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-spark-hub-v2'

const route = useRoute()
const { user } = useAuth()
const { activeTeamMembers, loadActiveTeamMembers } = useTeam()

const loading = ref(false)
const loadingMore = ref(false)
const generating = ref(false)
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
const composerRef = ref(null)
const feedRef = ref(null)
const sparkHubModels = ref([])
const selectedSparkHubModel = ref('')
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

const selectableTeamMembers = computed(() => {
  const selfId = user.value?.id
  return activeTeamMembers.value.filter(m => m.user_id !== selfId)
})

const AIGCCC_MODEL_LABELS = {
  mini: 'S2.0 fast',
  pro: 'S2.0满血',
}

const sparkHubConfigId = ref(null)

const selectedSparkHubPricing = computed(() =>
  sparkHubModels.value.find(item => item.id === selectedSparkHubModel.value)
  || sparkHubModels.value[0]
  || null,
)

const channelRefLimits = computed(() => {
  const fromModel = selectedSparkHubPricing.value?.ref_limits
    || selectedSparkHubPricing.value?.refLimits
  if (fromModel && (fromModel.images || fromModel.videos || fromModel.audios)) {
    return {
      images: Number(fromModel.images) || 9,
      videos: Number(fromModel.videos) || 3,
      audios: Number(fromModel.audios) || 3,
      ...(fromModel.max_total != null || fromModel.maxTotal != null
        ? { max_total: Number(fromModel.max_total ?? fromModel.maxTotal) }
        : {}),
    }
  }
  const id = String(selectedSparkHubModel.value || '')
  if (id.includes('2_5') || id.includes('2.5') || id.includes('2-5')) {
    return { images: 30, videos: 10, audios: 10, max_total: 50 }
  }
  return { images: 9, videos: 3, audios: 3 }
})

const sparkDurationMin = computed(() => {
  const n = Number(selectedSparkHubPricing.value?.duration_min)
  return Number.isFinite(n) && n > 0 ? n : 4
})

const sparkDurationMax = computed(() => {
  const n = Number(selectedSparkHubPricing.value?.duration_max)
  if (Number.isFinite(n) && n > 0) return n
  const id = String(selectedSparkHubModel.value || '')
  if (id.includes('2_5') || id.includes('2.5') || id.includes('2-5')) return 30
  return 15
})

const selectedCreditHint = computed(() => {
  const pricing = selectedSparkHubPricing.value
  if (!pricing) return ''
  const cost720 = pricing.credit_cost_720p ?? pricing.credit_cost
  const cost480 = pricing.credit_cost_480p
  const cost1080 = pricing.credit_cost_1080p
  if (cost480 != null && cost720 != null && cost1080 != null) {
    return `参考 5s：${cost480}/${cost720}/${cost1080} 积分（480p/720p/1080p）`
  }
  if (cost480 != null && cost720 != null) {
    return `参考 5s：${cost480}/${cost720} 积分（480p/720p）`
  }
  if (pricing.credit_cost) return `${pricing.credit_cost} 积分（参考价）`
  return ''
})

const sparkHubResolutions = computed(() => {
  const fromModel = selectedSparkHubPricing.value?.resolutions
  if (Array.isArray(fromModel) && fromModel.length) return fromModel.map(String)
  return ['480p', '720p', '1080p']
})

const sparkHubDefaultResolution = computed(() =>
  String(selectedSparkHubPricing.value?.default_resolution || '720p'),
)

function lineOptionLabel(m) {
  const name = modelLabel(m?.id) || publicVideoModelLabel(m?.id, m?.label)
  const cost = m?.credit_cost_flat ?? m?.credit_cost
  const hint = m?.ref_limits_hint
    || (m?.max_images != null ? `${m.max_images}图` : '')
  const parts = [name]
  if (hint && !String(name).includes(`${m?.max_images ?? ''}图`)) parts.push(hint)
  if (cost != null) parts.push(`${cost} 积分`)
  return parts.join(' · ')
}

function modelLabel(model) {
  const key = String(model || '').trim()
  const fromApi = sparkHubModels.value.find(item => item.id === key)
  return publicVideoModelLabel(key, fromApi?.label || AIGCCC_MODEL_LABELS[key] || '')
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
    episode_id: row.episode_id,
    episode_number: row.episode_number,
    storyboard_title: row.storyboard_title || '',
    storyboard_number: row.storyboard_number,
    storyboard_exists: row.storyboard_exists !== false,
    operator_id: row.operator_id ?? null,
    operator_name: row.operator_name || '',
    username: row.username || '',
    display_name: row.display_name || '',
  }
}

function operatorLabel(item) {
  if (!item) return ''
  return item.operator_name || item.display_name || item.username || ''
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
  return ratio === '16:9' ? 'ratio-landscape' : 'ratio-portrait'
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

function episodeLink(item) {
  if (!item?.storyboard_exists || !item.drama_id || item.episode_number == null) return null
  return `/drama/${item.drama_id}/episode/${item.episode_number}`
}

function openDetail(item) {
  detailItem.value = item
}

async function reuseDetail() {
  if (!detailItem.value) return
  if (detailItem.value.model) {
    const mid = String(detailItem.value.model).trim()
    if (sparkHubModels.value.some(item => String(item.id) === mid)) {
      selectedSparkHubModel.value = mid
    }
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
    episodeNumber: item?.episode_number,
    storyboardNumber: item?.storyboard_number,
    title: item?.storyboard_title,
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
    q.provider = 'spark_hub'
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
  setLastStudioEpisodeNumber('video-spark-hub-filter', filterDramaId.value, null)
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
    setLastStudioEpisodeNumber('video-spark-hub-filter', filterDramaId.value, episode_number)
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
  const nextItems = (res?.items || [])
    .filter((item) => !videoStyleHiddenFromStudio(item?.style, item?.image_url || item?.imageUrl))
    .map(normalizeItem)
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

async function loadSparkHubOptions() {
  try {
    const res = await videoAPI.sparkHubOptions()
    sparkHubConfigId.value = res?.config_id ?? null
    sparkHubModels.value = (res?.models || []).map(item => ({
      id: item.id,
      label: publicVideoModelLabel(item.id, item.label),
      credit_cost: item.credit_cost,
      credit_cost_480p: item.credit_cost_480p,
      credit_cost_720p: item.credit_cost_720p,
      credit_cost_1080p: item.credit_cost_1080p,
      resolutions: item.resolutions,
      default_resolution: item.default_resolution,
      credit_cost_matrix: item.credit_cost_matrix || null,
      credit_cost_matrix_list: item.credit_cost_matrix_list || null,
      credit_cost_flat: item.credit_cost_flat ?? item.credit_cost ?? null,
      description: item.description,
      default_option: item.default_option,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      duration_default: item.duration_default ?? item.durationDefault ?? 5,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    if (sparkHubModels.value.length) {
      const defaultModel = String(
        res?.default_model
        || sparkHubModels.value.find(item => item.default_option)?.id
        || sparkHubModels.value[0]?.id
        || 'doubao_seedance_2_fast',
      )
      const current = String(selectedSparkHubModel.value || '')
      if (!sparkHubModels.value.some(item => item.id === current)) {
        selectedSparkHubModel.value = defaultModel
      }
    }
  } catch {
    sparkHubModels.value = []
    sparkHubConfigId.value = null
  }
}

async function onGenerate(payload) {
  if (generating.value) {
    toast.warning('正在提交中，请稍候')
    return
  }
  if (!selectedSparkHubModel.value) {
    toast.error('请选择模型')
    return
  }
  if (!sparkHubConfigId.value) {
    await loadSparkHubOptions()
  }
  if (!sparkHubConfigId.value) {
    toast.error('未配置通道10 视频服务，请联系管理员配置 SHANGHAIOPC_AK')
    return
  }
  generating.value = true
  try {
    const generation = await videoAPI.generate({
      ...payload,
      spark_hub: true,
      config_id: sparkHubConfigId.value,
      model: selectedSparkHubModel.value,
    })
    toast.success('视频任务已提交')
    filterStatus.value = 'all'
    await reload()
    void pollGeneration(generation?.id)
  } catch (err) {
    toast.error(formatVideoGenerationError(err?.message || '生成失败'))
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
        toast.error(formatVideoGenerationError(res?.error_msg || res?.errorMsg || '视频生成失败'))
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
    items.value = cached.items
      .filter((item) => !videoStyleHiddenFromStudio(item?.style, item?.image_url || item?.imageUrl))
      .map(normalizeItem)
    stats.value = cached.stats || stats.value
    pagination.value = cached.pagination || pagination.value
    finalizeVideoLedgerItems(items.value)
  } else {
    loading.value = true
  }
  void loadSparkHubOptions()
  void loadVideoDramasLite(dramas)
  void loadActiveTeamMembers()
  if (filterDramaId.value) void syncFilterEpisodesFromDrama()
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
.studio-composer-wrap {
  flex-shrink: 0;
  position: relative;
  z-index: 20;
}

.studio-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background:
    radial-gradient(circle at top right, rgba(124, 77, 255, 0.08), transparent 40%),
    radial-gradient(circle at top left, rgba(76, 125, 255, 0.08), transparent 35%),
    var(--bg-base);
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

.studio-guide-line {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-1);
}

.studio-guide-emphasize {
  font-weight: 600;
  color: #e53935;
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
  min-width: 140px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-1);
  font-size: 12px;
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

.ratio-portrait { aspect-ratio: 9 / 16; }
.ratio-landscape { aspect-ratio: 16 / 9; }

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
  opacity: 0.85;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.studio-card:hover .studio-card-download {
  opacity: 1;
}

.studio-card-download-link {
  margin-left: auto;
  padding: 0;
  border: none;
  background: none;
  color: var(--accent);
  font-size: 11px;
  cursor: pointer;
}

.studio-card-download-link:hover {
  text-decoration: underline;
}

.studio-card-download:hover {
  background: rgba(59, 130, 246, 0.92);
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

.studio-card-operator {
  margin: 6px 0 0;
  font-size: 11px;
  color: var(--text-3);
}

.tag-warn {
  border-color: rgba(255, 167, 38, 0.35);
  color: #ffb74d;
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

.studio-detail-operator {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-3);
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

.studio-grid-skeleton {
  pointer-events: none;
}

.studio-card-skeleton {
  cursor: default;
}

.studio-card-skeleton:hover {
  transform: none;
  box-shadow: none;
}

.studio-skeleton-block {
  background: linear-gradient(90deg, var(--bg-2) 25%, var(--bg-1) 50%, var(--bg-2) 75%);
  background-size: 200% 100%;
  animation: studio-skeleton-shimmer 1.2s ease-in-out infinite;
}

.studio-skeleton-line {
  height: 10px;
  margin-bottom: 8px;
  border-radius: 4px;
  background: linear-gradient(90deg, var(--bg-2) 25%, var(--bg-1) 50%, var(--bg-2) 75%);
  background-size: 200% 100%;
  animation: studio-skeleton-shimmer 1.2s ease-in-out infinite;
}

.studio-skeleton-line-wide { width: 88%; }
.studio-skeleton-line-narrow { width: 52%; margin-bottom: 0; }

@keyframes studio-skeleton-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

@media (max-width: 860px) {
  .studio-header,
  .studio-tabs,
  .studio-feed { padding-left: 16px; padding-right: 16px; }
  .studio-channel-bar { padding-left: 16px; padding-right: 16px; }
  .studio-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .studio-detail-body { grid-template-columns: 1fr; }
}

.studio-channel-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0 24px 12px;
  flex-shrink: 0;
}

.studio-channel-bar-composer {
  padding: 10px 24px 8px;
  background: color-mix(in srgb, var(--bg-1) 88%, transparent);
  border-top: 1px solid var(--border);
}

.studio-channel-bar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.studio-select-field {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-2);
}

.studio-select-label {
  white-space: nowrap;
}

.studio-model-select {
  min-width: 220px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-0);
  color: var(--text-1);
  font-size: 12px;
}

.studio-channel-tip {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent, #4c7dff);
  white-space: nowrap;
}

.studio-channel-tip-limits {
  font-size: 12px;
  white-space: nowrap;
}

.studio-channel-hint {
  margin: 0;
  font-size: 12px;
  max-width: 100%;
  line-height: 1.45;
}
</style>
