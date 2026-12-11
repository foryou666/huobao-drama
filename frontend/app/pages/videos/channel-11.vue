<template>
  <div class="studio-page studio-page-split">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">通道11</h1>
        <StudioGuideButton title="通道11 使用说明">
          <p class="studio-guide-line">与通道10新相同的左右分栏布局。当前模型：Seedance2.5-TJA渠道A、WAN3.0-VT渠道。Happy-horse 两种已随上游下架。点封面或详情会弹窗播放与操作，列表位置保持不变。</p>
          <p class="studio-guide-line">{{ STUDIO_PROJECT_REF_GUIDE }}</p>
          <p class="studio-guide-line studio-guide-emphasize">Seedance2.5-TJA渠道A：按条一口价，仅 480p 980 积分；4–30s、30 图/10 视频/10 音频。</p>
          <p class="studio-guide-line studio-guide-emphasize">WAN3.0-VT渠道：720p 450 / 1080p 500 积分/条；3–30s、10 图/5 视频/5 音频。</p>
          <p class="studio-guide-line studio-guide-emphasize">成片后可 LTX / 火山去字幕，以及 SeedVR2 跑高清。建议先去字幕再高清。</p>
        </StudioGuideButton>
        <StudioStatusDropdown
          :status="filterStatus"
          :count-for="statsForTab"
          @change="setStatus"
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

    <div class="studio-split-body">
      <aside class="studio-split-left">
        <VideoStudioComposer
          ref="composerRef"
          sidebar-layout
          channel-submit-label="通道11"
          :generating="generating"
          :dramas="dramas"
          :default-drama-id="filterDramaId"
          :blobdraw-mode="true"
          :spark-hub-models="blobdrawModels"
          :spark-hub-resolutions="blobdrawResolutions"
          :spark-hub-default-resolution="blobdrawDefaultResolution"
          :fixed-config-id="blobdrawConfigId"
          :fixed-model="selectedBlobdrawModel"
          :ref-limits-override="channelRefLimits"
          :duration-min="blobdrawDurationMin"
          :duration-max="blobdrawDurationMax"
          :duration-options="blobdrawDurationOptions"
          :show-ref-mode-toggle="false"
          drama-preference-scope="video-blobdraw"
          require-episode
          @update:fixed-model="selectedBlobdrawModel = $event"
          @generate="onGenerate"
        />
      </aside>

      <main class="studio-split-right">
        <div ref="feedRef" class="studio-split-feed">
          <div v-if="loading && !items.length" class="studio-grid studio-grid-skeleton">
            <article v-for="n in 8" :key="`sk-${n}`" class="studio-card studio-card-skeleton">
              <div class="studio-card-media ratio-portrait studio-skeleton-block" />
            </article>
          </div>
          <div v-else-if="!items.length" class="studio-empty card">
            <p>还没有视频，在左侧输入描述并点击「通道11」</p>
          </div>

          <div v-else class="studio-grid">
            <article
              v-for="item in items"
              :key="item.id"
              class="studio-card"
              :class="{ active: editItem?.id === item.id }"
            >
              <div class="studio-card-media-hit" @click="openEdit(item)">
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
                    :cancellable="canCancelStudioVideo(item)"
                    :cancelling="cancellingId === item.id"
                    @download="downloadItem(item)"
                    @cancel="cancelItem(item)"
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
              </div>
              <div class="studio-card-body" @click="openEdit(item)">
                <p class="studio-card-prompt">{{ previewPrompt(item.prompt) }}</p>
                <div class="studio-card-meta">
                  <span class="mono dim">#{{ item.id }}</span>
                  <span v-if="item.model" class="tag tag-accent">{{ modelTagLabel(item) }}</span>
                  <span v-if="item.is_manual" class="tag">手动</span>
                  <span v-if="filterAllChannels" class="tag tag-channel">{{ studioChannelLabel(item.provider) }}</span>
                  <span v-if="episodeNumberTag(item.episode_number)" class="tag">{{ episodeNumberTag(item.episode_number) }}</span>
                  <span
                    v-if="upscaleStatusLabel(item)"
                    class="studio-upscale-chip"
                    :class="upscaleStatusClass(item)"
                  >{{ upscaleStatusLabel(item) }}</span>
                  <span v-if="!item.storyboard_exists && item.storyboard_id" class="tag tag-warn">分镜已删</span>
                  <button type="button" class="btn btn-sm studio-card-detail-btn" @click.stop="openEdit(item)">详情</button>
                </div>
                <p v-if="operatorLabel(item)" class="studio-card-operator">操作人 {{ operatorLabel(item) }}</p>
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
                  @click.stop="openEdit(item)"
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
        </div>
      </main>
    </div>

    <StudioVideoDetailModal
      :open="!!editItem"
      :item="editItem"
      :original-src="editOriginalSrc"
      :source-url="editItem ? playableUrl(editItem) : ''"
      :erase-src="previewErasePlayUrl"
      :erase-label="previewEraseLabel"
      :upscale-src="previewUpscalePlayUrl"
      :ratio-class="editItem ? cardRatioClass(editItem) : 'ratio-portrait'"
      :meta-text="editMetaText"
      :empty-status-label="editItem ? statusLabel(editItem.status) : ''"
      :episode-href="editItem ? (episodeLink(editItem) || '') : ''"
      :downloading="detailDownloading"
      :processing="editItem ? isProcessing(editItem) : false"
      :upscale-job="editItem ? (upscaleJobsByVideoId[editItem.id] || null) : null"
      :erase-job-ltx="editItem ? (eraseJobsLtxByVideoId[editItem.id] || null) : null"
      :erase-job-volc="editItem ? (eraseJobsVolcByVideoId[editItem.id] || null) : null"
      @close="closeEdit"
      @download="downloadDetail"
      @reuse="reuseEdit"
      @copy-prompt="copyPrompt(editItem?.prompt)"
      @upscale-updated="onUpscaleUpdated"
      @erase-updated="onEraseUpdated"
    />
    <StudioCenterToastHost />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import {
  studioNewToastError,
  studioNewToastSuccess,
  studioNewToastWarning,
} from '~/utils/studio-new-toast.js'
import { copyText } from '~/utils/copy-text.js'
import { videoAPI, videoUpscaleAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import { useTeam } from '~/composables/useTeam'
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import StudioVideoDetailModal from '~/components/StudioVideoDetailModal.vue'
import StudioRunningHubSubtitleErase from '~/components/StudioRunningHubSubtitleErase.vue'
import StudioCenterToastHost from '~/components/StudioCenterToastHost.vue'
import { mediaDisplayUrl, videoPosterDisplayUrl, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { STUDIO_PROJECT_REF_GUIDE, canUseBlobdrawChannel } from '~/constants/video-channels.js'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { sanitizeUserFacingProviderError } from '~/utils/provider-error-sanitize.js'
import { publicVideoModelLabel } from '~/utils/seedance-display.js'
import { modelTagWithResolution } from '~/utils/video-resolution-label.js'
import {
  buildVideoLedgerCacheKey,
  restoreVideoLedgerCache,
  persistVideoLedgerCache,
  loadVideoDramasLite,
  loadDramaEpisodesLite,
  finalizeVideoLedgerItems,
  canCancelStudioVideo,
  isInSubmitGrace,
  prependVideoLedgerItem,
  STUDIO_SUBMIT_GRACE_SEC,
} from '~/utils/video-studio-page.js'
import {
  setLastStudioEpisodeNumber,
} from '~/utils/studio-episode-preference.js'
import { studioChannelLabel } from '~/utils/studio-channel-label.js'
import { episodeNumberTag } from '~/utils/episode-badge'
import StudioEpisodePicker from '~/components/StudioEpisodePicker.vue'
import StudioAllChannelsToggle from '~/components/StudioAllChannelsToggle.vue'

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-blobdraw-v1'

const route = useRoute()
const { user, ready } = useAuth()
const { teams, activeTeamMembers, loadActiveTeamMembers } = useTeam()
const canUseBlobdraw = computed(() => canUseBlobdrawChannel(teams.value))

watch(
  [ready, canUseBlobdraw],
  () => {
    if (!import.meta.client) return
    if (!ready.value || !user.value) return
    if (!canUseBlobdraw.value) {
      navigateTo('/videos/channel-10-new', { replace: true })
    }
  },
  { immediate: true },
)

const loading = ref(false)
const loadingMore = ref(false)
const generating = ref(false)
const cancellingId = ref(null)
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
const editItem = ref(null)
const detailDownloading = ref(false)
const upscaleJobsByVideoId = ref({})
const eraseJobsLtxByVideoId = ref({})
const eraseJobsVolcByVideoId = ref({})
const composerRef = ref(null)
const feedRef = ref(null)
const blobdrawModels = ref([])
const selectedBlobdrawModel = ref('')
const blobdrawConfigId = ref(null)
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

const selectedBlobdrawPricing = computed(() =>
  blobdrawModels.value.find(item => item.id === selectedBlobdrawModel.value)
  || blobdrawModels.value[0]
  || null,
)

const channelRefLimits = computed(() => {
  const fromModel = selectedBlobdrawPricing.value?.ref_limits
    || selectedBlobdrawPricing.value?.refLimits
  if (fromModel && (fromModel.images != null || fromModel.videos != null || fromModel.audios != null)) {
    const images = Number(fromModel.images)
    const videos = Number(fromModel.videos)
    const audios = Number(fromModel.audios)
    return {
      images: Number.isFinite(images) ? images : 10,
      videos: Number.isFinite(videos) ? videos : 0,
      audios: Number.isFinite(audios) ? audios : 10,
      ...(fromModel.max_total != null || fromModel.maxTotal != null
        ? { max_total: Number(fromModel.max_total ?? fromModel.maxTotal) }
        : {}),
    }
  }
  return { images: 9, videos: 0, audios: 0 }
})

const blobdrawDurationMin = computed(() => {
  const n = Number(selectedBlobdrawPricing.value?.duration_min)
  return Number.isFinite(n) && n > 0 ? n : 4
})

const blobdrawDurationMax = computed(() => {
  const n = Number(selectedBlobdrawPricing.value?.duration_max)
  if (Number.isFinite(n) && n > 0) return n
  return 30
})

const blobdrawDurationOptions = computed(() => {
  const fromModel = selectedBlobdrawPricing.value?.duration_options
  if (Array.isArray(fromModel) && fromModel.length) {
    return fromModel.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0)
  }
  const min = blobdrawDurationMin.value
  const max = blobdrawDurationMax.value
  const options = []
  for (let sec = min; sec <= max; sec += 1) options.push(sec)
  return options
})

const blobdrawResolutions = computed(() => {
  const fromModel = selectedBlobdrawPricing.value?.resolutions
  if (Array.isArray(fromModel) && fromModel.length) return fromModel.map(String)
  return ['480p']
})

const blobdrawDefaultResolution = computed(() =>
  String(selectedBlobdrawPricing.value?.default_resolution || '480p'),
)

function modelLabel(model) {
  const key = String(model || '').trim()
  const fromApi = blobdrawModels.value.find(item => item.id === key)
  if (/happy-horse/i.test(key) || /happy-horse/i.test(String(fromApi?.label || ''))) {
    const name = String(fromApi?.label || key).replace(/（已下线）$/, '').trim()
    return `${name}（已下线）`
  }
  if (/wan3\.0-vt|wan-3\.0-vt/i.test(key) || /wan3\.0-vt|wan-3\.0-vt/i.test(String(fromApi?.label || ''))) {
    return String(fromApi?.label || key).trim()
  }
  let legacy = ''
  // 对用户不暴露上游 wan3.0，统一显示 s2.5 ww（分辨率由 modelTag 另拼）
  if (/wan3\.0-video|wan3\.0|^s2\.5\s*ww$/i.test(key)) legacy = 's2.5 ww'
  else if (/minimax-h3|minimax_h3/i.test(key)) legacy = 'MiniMax-H3'
  else if (/seedance2\.5-tja|2\.5-tja/i.test(key)) legacy = 'Seedance2.5-TJA渠道A'
  else if (/seedance2\.5-tw|2\.5-tw/i.test(key)) legacy = 'Seedance2.5-TW渠道A'
  else if (/seedance2\.5-ap|2\.5-ap/i.test(key)) legacy = 'Seedance2.5-AP渠道A'
  else if (/seedance2\.5-bo|bo-2\.5-301010|2\.5-bo/i.test(key)) legacy = 'Seedance2.5-BO渠道A'
  else if (/dd-2\.5-3010|seedance2\.5-dd|seedance-2\.5-dd/i.test(key)) legacy = 'Seedance2.5-DD'
  else if (/hss-seedance-2\.5-301010/i.test(key)) legacy = 'hss · 2.5 · 301010（已下线）'
  else if (/hss-seedance-2\.0-933/i.test(key)) legacy = 'hss · 2.0 · 933（已下线）'
  else if (/mm-2\.5-301010/i.test(key)) legacy = 'mm-2.5-301010（已下线）'
  else if (/mm-2\.5-900/i.test(key)) legacy = 'mm-2.5-900（已下线）'
  else if (/ww-2\.5-301010/i.test(key)) legacy = 'ww-2.5-301010（已下线）'
  else if (key.includes('301010')) legacy = 'S 2.5 · 30图（已下线）'
  else if (key.includes('101010')) legacy = 'S 2.5 · 10图（已下线）'
  else if (/mw-sd-2\.5-3010|mwp-sd/i.test(key)) legacy = 'mw-sd-2.5-3010（已下线）'
  else if (/mj-2\.5-900/i.test(key)) legacy = 'mj-2.5-900（已下线）'
  else if (/pp-2\.5-900/i.test(key)) legacy = 'PP-2.5-900（已下线）'
  let label = fromApi?.label
    || legacy
    || AIGCCC_MODEL_LABELS[key]
    || ''
  if (/wan3\.0/i.test(String(label)) && !/wan3\.0-vt|wan-3\.0-vt/i.test(String(label))) label = 's2.5 ww'
  if (/tja渠道a/i.test(String(label))) label = 'Seedance2.5-TJA渠道A'
  if (/tw渠道a/i.test(String(label))) label = 'Seedance2.5-TW渠道A'
  if (/ap渠道a/i.test(String(label))) label = 'Seedance2.5-AP渠道A'
  if (/bo-2\.5-301010/i.test(String(label))) label = 'Seedance2.5-BO渠道A'
  // TJA / TW / AP / BO / DD / MiniMax / s2.5 ww 保留展示名；其它走统一对外映射（禁止回退真实 id）
  if (/seedance2\.5-tja|seedance2\.5-tw|seedance2\.5-ap|seedance2\.5-bo|seedance2\.5-dd|dd-2\.5-3010|minimax-h3|s2\.5\s*ww/i.test(String(label))) {
    return String(label).trim()
  }
  return publicVideoModelLabel(key, label)
}

function modelTagLabel(item) {
  return modelTagWithResolution(item, modelLabel)
}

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
    task_id: row.task_id || row.taskId || '',
    submit_after_at: row.submit_after_at || row.submitAfterAt || '',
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

const previewUpscalePlayUrl = computed(() => {
  const job = editItem.value ? upscaleJobFor(editItem.value) : null
  if (!job || job.status !== 'completed' || !job.output_video_url) return ''
  return displayUrl(job.output_video_url) || job.output_video_url
})

const previewErasePlayUrl = computed(() => {
  if (!editItem.value) return ''
  const volc = eraseJobFor(editItem.value, 'volc_pro')
  const ltx = eraseJobFor(editItem.value, 'ltx')
  const job = (
    (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path) && volc)
    || (ltx?.status === 'completed' && (ltx.output_video_url || ltx.output_video_path) && ltx)
    || null
  )
  if (!job) return ''
  const path = job.output_video_url || job.output_video_path
  return displayUrl(path) || path
})

const previewEraseLabel = computed(() => {
  if (!previewErasePlayUrl.value || !editItem.value) return '去字幕'
  const volc = eraseJobFor(editItem.value, 'volc_pro')
  if (volc?.status === 'completed' && (volc.output_video_url || volc.output_video_path)) return '去字幕·火山'
  return '去字幕·LTX'
})

const editOriginalSrc = computed(() => {
  if (!editItem.value) return ''
  const raw = playableUrl(editItem.value)
  return displayUrl(raw) || raw
})

const editMetaText = computed(() => {
  const item = editItem.value
  if (!item) return ''
  const parts = [formatTime(item.created_at), modelTagLabel(item)]
  if (item.drama_title) parts.push(item.drama_title)
  const ep = episodeNumberTag(item.episode_number)
  if (ep) parts.push(ep)
  const op = operatorLabel(item)
  if (op) parts.push(`操作人 ${op}`)
  return parts.filter(Boolean).join(' · ')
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

function episodeLink(item) {
  if (!item?.storyboard_exists || !item.drama_id || item.episode_number == null) return null
  return `/drama/${item.drama_id}/episode/${item.episode_number}`
}

function focusPreview(item) {
  if (!item?.id) return
  editItem.value = normalizeItem(item)
}

function focusPreviewById(id, fallbackRow = null) {
  const parsedId = Number(id)
  if (!Number.isFinite(parsedId)) return
  const fromList = items.value.find(row => row.id === parsedId)
  if (fromList) {
    focusPreview(fromList)
    return
  }
  if (fallbackRow) focusPreview(fallbackRow)
}

async function applyItemToComposer(item) {
  if (item?.model) {
    const mid = String(item.model).trim()
    if (blobdrawModels.value.some(m => String(m.id) === mid)) {
      selectedBlobdrawModel.value = mid
    }
  }
  await composerRef.value?.loadFromItem(item)
}

async function openEdit(item) {
  if (!item?.id) return
  focusPreview(item)
}

function closeEdit() {
  editItem.value = null
}

async function reuseEdit() {
  if (!editItem.value) return
  await applyItemToComposer(editItem.value)
  closeEdit()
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
  if (!editItem.value || detailDownloading.value) return
  detailDownloading.value = true
  try {
    await downloadItem(editItem.value)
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
    q.provider = 'blobdraw'
    q.style_not = 'offer:special2'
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
  setLastStudioEpisodeNumber('video-blobdraw-filter', filterDramaId.value, null)
}

async function onFilterDramaChange() {
  if (!filterDramaId.value) filterAllChannels.value = false
  try {
    await syncFilterEpisodesFromDrama()
  } catch {
    studioNewToastError('加载分集失败')
  }
  await reload()
}

function onFilterEpisodeChange({ episode_number, episode_id }) {
  filterEpisodeNumber.value = episode_number
  filterEpisodeId.value = episode_id
  if (filterDramaId.value) {
    setLastStudioEpisodeNumber('video-blobdraw-filter', filterDramaId.value, episode_number)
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
  const pageSize = pagination.value.limit || 30
  const pageLimit = refreshVisible
    ? Math.min(Math.max(items.value.length, pageSize), 100)
    : pageSize
  const pageOffset = refreshVisible ? 0 : offset
  const feedEl = feedRef.value
  const prevScrollTop = feedEl ? feedEl.scrollTop : 0
  const res = await videoAPI.ledger(buildQuery(pageOffset, pageLimit))
  const nextItems = (res?.items || []).map(normalizeItem)

  if (refreshVisible) {
    const freshMap = new Map(nextItems.map(item => [item.id, item]))
    const merged = items.value.map(old => {
      const fresh = freshMap.get(old.id)
      return fresh ? { ...old, ...fresh } : old
    })
    const have = new Set(merged.map(item => item.id))
    const brandNew = nextItems.filter(item => !have.has(item.id))
    items.value = brandNew.length ? [...brandNew, ...merged] : merged
    const total = Number(res?.pagination?.total ?? res?.stats?.total ?? pagination.value.total ?? 0)
    pagination.value = {
      limit: pageSize,
      offset: items.value.length,
      total,
      has_more: items.value.length < total,
    }
    if (res?.stats) stats.value = res.stats
    finalizeVideoLedgerItems(brandNew.length ? brandNew : nextItems.slice(0, 8))
    if (editItem.value) {
      const updated = items.value.find(row => row.id === editItem.value.id)
      if (updated) editItem.value = updated
    }
    void hydrateUpscaleJobs(nextItems)
    void hydrateEraseJobs(nextItems)
    await nextTick()
    if (feedEl) feedEl.scrollTop = prevScrollTop
    return
  }

  if (append) {
    const seen = new Set(items.value.map(item => item.id))
    const merged = [...items.value]
    for (const item of nextItems) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      merged.push(item)
    }
    items.value = merged
  } else {
    items.value = nextItems
  }

  const total = Number(res?.pagination?.total ?? res?.stats?.total ?? pagination.value.total ?? 0)
  pagination.value = {
    limit: pageSize,
    offset: items.value.length,
    total,
    has_more: items.value.length < total,
  }
  if (res?.stats) stats.value = res.stats

  finalizeVideoLedgerItems(nextItems)
  if (editItem.value) {
    const updated = items.value.find(row => row.id === editItem.value.id)
    if (updated) editItem.value = updated
  }
  persistVideoLedgerCache(videoLedgerCacheKey(), {
    items: items.value,
    stats: stats.value,
    pagination: pagination.value,
  })
  const hydrateList = append ? nextItems : items.value
  void hydrateUpscaleJobs(hydrateList)
  void hydrateEraseJobs(hydrateList)
  if (append || refreshVisible) {
    await nextTick()
    if (feedEl) feedEl.scrollTop = prevScrollTop
  }
}

async function refreshLedger() {
  if (loadingMore.value) return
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
    await loadLedger({ append: true, offset: items.value.length })
  } finally {
    loadingMore.value = false
  }
}

function setStatus(status) {
  filterStatus.value = status
  reload()
}

async function loadBlobdrawOptions() {
  try {
    const res = await videoAPI.blobdrawOptions()
    blobdrawConfigId.value = res?.config_id ?? null
    blobdrawModels.value = (res?.models || []).map(item => ({
      id: item.id,
      label: publicVideoModelLabel(item.id, item.label),
      credit_cost: item.credit_cost,
      credit_cost_480p: item.credit_cost_480p,
      credit_cost_720p: item.credit_cost_720p,
      credit_cost_1080p: item.credit_cost_1080p,
      aspect_ratios: item.aspect_ratios || item.aspectRatios || null,
      resolutions: item.resolutions,
      default_resolution: item.default_resolution,
      credit_cost_matrix: item.credit_cost_matrix || null,
      credit_cost_flat: item.credit_cost_flat ?? item.credit_cost ?? null,
      description: item.description,
      default_option: item.default_option,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 30,
      duration_default: item.duration_default ?? item.durationDefault ?? 5,
      duration_options: item.duration_options || item.durationOptions || null,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    if (blobdrawModels.value.length) {
      const preferred = [
        res?.default_model,
        blobdrawModels.value.find(item => item.default_option)?.id,
        blobdrawModels.value.find(item => /seedance2\.5-tja/i.test(String(item.id)))?.id,
        blobdrawModels.value[0]?.id,
        'Seedance2.5-TJA渠道A',
      ].map(v => String(v || '')).find(id => blobdrawModels.value.some(item => item.id === id))
      const current = String(selectedBlobdrawModel.value || '')
      if (!blobdrawModels.value.some(item => item.id === current)) {
        selectedBlobdrawModel.value = preferred || blobdrawModels.value[0]?.id || 'Seedance2.5-TJA渠道A'
      }
    }
  } catch {
    blobdrawModels.value = []
    blobdrawConfigId.value = null
  }
}

async function onGenerate(payload) {
  if (generating.value) {
    studioNewToastWarning('正在提交中，请稍候')
    return
  }
  if (!selectedBlobdrawModel.value) {
    studioNewToastError('请选择模型')
    return
  }
  if (!blobdrawConfigId.value) {
    await loadBlobdrawOptions()
  }
  if (!blobdrawConfigId.value) {
    studioNewToastError('未配置通道11 视频服务，请联系管理员配置 BLOBDRAW_API_KEY')
    return
  }
  generating.value = true
  try {
    const generation = await videoAPI.generate({
      ...payload,
      blobdraw: true,
      config_id: blobdrawConfigId.value,
      model: selectedBlobdrawModel.value,
      studio_submit_grace: true,
      submit_grace_sec: STUDIO_SUBMIT_GRACE_SEC,
    })
    generating.value = false
    studioNewToastSuccess(`任务已提交，${STUDIO_SUBMIT_GRACE_SEC} 秒内可点击卡片「取消」`)
    filterStatus.value = 'all'
    const normalized = normalizeItem(generation)
    prependVideoLedgerItem(items, normalized)
    focusPreviewById(generation?.id, generation)
    void reload()
    void pollGeneration(generation?.id)
  } catch (err) {
    studioNewToastError(formatVideoGenerationError(err?.message || '生成失败'))
  } finally {
    generating.value = false
  }
}

async function cancelItem(item) {
  if (!canCancelStudioVideo(item) || cancellingId.value === item.id) return
  const inGrace = isInSubmitGrace(item)
  if (!inGrace && !confirm('确定取消该任务？')) return
  cancellingId.value = item.id
  try {
    const res = await videoAPI.cancel(item.id)
    const next = res?.item
    if (next) {
      const normalized = normalizeItem(next)
      const idx = items.value.findIndex(row => row.id === item.id)
      if (idx >= 0) items.value[idx] = { ...items.value[idx], ...normalized }
      if (editItem.value?.id === item.id) {
        editItem.value = { ...editItem.value, ...normalized }
      }
    } else {
      await refreshLedger()
    }
    studioNewToastSuccess(inGrace ? '已取消，积分已退还' : '已取消')
  } catch (e) {
    studioNewToastError(e?.message || '取消失败')
  } finally {
    cancellingId.value = null
  }
}

async function pollGeneration(generationId) {
  if (!generationId) return
  for (let i = 0; i < 120; i++) {
    await sleep(5000)
    try {
      const res = await videoAPI.get(generationId)
      if (!loadingMore.value) await refreshLedger()
      if (res?.status === 'completed') {
        studioNewToastSuccess('视频生成完成')
        return
      }
      if (res?.status === 'failed') {
        studioNewToastError(formatVideoGenerationError(res?.error_msg || res?.errorMsg || '视频生成失败'))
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
  if (ready.value && user.value && !canUseBlobdraw.value) return
  const cached = restoreVideoLedgerCache(videoLedgerCacheKey())
  if (cached?.items?.length) {
    items.value = cached.items.map(normalizeItem)
    stats.value = cached.stats || stats.value
    pagination.value = cached.pagination || pagination.value
    finalizeVideoLedgerItems(items.value)
  } else {
    loading.value = true
  }
  void loadBlobdrawOptions()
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
.studio-page-split {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background:
    radial-gradient(circle at top right, rgba(124, 77, 255, 0.1), transparent 42%),
    radial-gradient(circle at top left, rgba(76, 125, 255, 0.08), transparent 35%),
    var(--bg-base);
}

.studio-header {
  position: relative;
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px 10px;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.studio-header-copy {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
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
  flex-wrap: wrap;
  justify-content: flex-end;
}

.studio-header-actions .studio-filter-select {
  min-width: 0;
  max-width: 150px;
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
  min-width: 100px;
  max-width: 150px;
  padding: 5px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-1);
  color: var(--text-1);
  font-size: 12px;
}

.studio-split-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(380px, 44%) minmax(0, 1fr);
  gap: 0;
  border-top: 1px solid var(--border);
}

.studio-split-left {
  min-height: 0;
  overflow: auto;
  padding: 12px 12px 12px 16px;
  border-right: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.12);
}

.studio-split-right {
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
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
  gap: 4px;
  padding: 5px 6px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
}

.studio-card-erase-ribbon {
  background: linear-gradient(90deg, #0ea5e9 0%, #2563eb 50%, #4f46e5 100%);
  box-shadow: 0 -4px 12px rgba(37, 99, 235, 0.35);
}

.studio-card-erase-ribbon::before {
  content: '✓';
  font-size: 10px;
}

.studio-card-upscale-ribbon {
  background: linear-gradient(90deg, #ff6a00 0%, #ee0935 50%, #c4008c 100%);
  box-shadow: 0 -4px 12px rgba(238, 9, 53, 0.35);
}

.studio-card-upscale-ribbon::before {
  content: '★';
  font-size: 10px;
}

.studio-card-erase-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}


.studio-upscale-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 10px;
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

.studio-card-upscale-btn {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 138, 61, 0.45);
  border-radius: 8px;
  background: rgba(255, 138, 61, 0.12);
  color: #ff9a4d;
  font-size: 11px;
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
  border-color: rgba(239, 68, 68, 0.5);
  background: rgba(239, 68, 68, 0.14);
  color: #fca5a5;
}

.studio-split-feed {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 14px 16px;
  scrollbar-gutter: stable;
}


.studio-empty {
  padding: 48px 24px;
  text-align: center;
  color: var(--text-3);
}

.studio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 12px;
}


.studio-card {
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-1);
  border: 1px solid var(--border);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.studio-card-media-hit {
  cursor: pointer;
}

.studio-card-detail-btn {
  margin-left: auto;
  font-size: 11px;
  padding: 2px 8px;
  height: 22px;
}

.studio-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}

.studio-card.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(76, 125, 255, 0.25);
}

.ratio-portrait { aspect-ratio: 2 / 3; }
.ratio-landscape { aspect-ratio: 3 / 2; }
.ratio-square { aspect-ratio: 1 / 1; }

.studio-card-body {
  padding: 8px 10px 10px;
  cursor: pointer;
}

.studio-card-prompt {
  margin: 0 0 6px;
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-1);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.studio-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  font-size: 10px;
  width: 100%;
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
  margin: 16px 0 8px;
}

@media (max-width: 1024px) {
  .studio-split-body {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(320px, 42vh) minmax(0, 1fr);
  }

  .studio-split-left {
    border-right: none;
    border-bottom: 1px solid var(--border);
  }
}
</style>
