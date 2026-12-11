<template>
  <div class="studio-page studio-page-split">
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">{{ pageTitle }}</h1>
        <StudioGuideButton
          v-if="!isNewbieEmpty"
          title="通道8新 使用说明"
        >
          <p class="studio-guide-line">与通道8 相同能力，左右分栏布局：左侧为加高输入区，右侧为列表与预览。橙星梦工厂 Seedance 上游。</p>
          <p class="studio-guide-line">{{ STUDIO_PROJECT_REF_GUIDE }}</p>
          <p class="studio-guide-line">可选 S 2.0 Fast / 2.0 / S 2.5 Plus。2.0 档参考上限 9图/3视频/3音频、时长 4–15 秒；S 2.5 Plus 参考 30图/10视频/10音频（合计≤50）、时长 4–30 秒，只开放 480p，72 积分/秒。</p>
          <p class="studio-guide-line studio-guide-emphasize">去字幕、高清均走通道8 现有上游（橙星免费去字幕 / 橙星 2K 高清），不与 LTX、火山、SeedVR2 混用。</p>
        </StudioGuideButton>
        <p v-else class="studio-newbie-desc">写一句画面描述，选好项目后点击生成</p>
        <StudioStatusDropdown
          :status="filterStatus"
          :count-for="statsForTab"
          @change="setStatus"
        />
      </div>
      <div class="studio-header-actions">
        <div v-if="showTeamScopeControls" class="studio-scope-toggle">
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
        <select
          v-if="dramas.length"
          v-model="filterDramaId"
          class="studio-filter-select"
          @focus="ensureDramasLoaded"
          @change="onFilterDramaChange"
        >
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

    <div v-if="showOnboardingBanner" class="studio-onboarding card">
      <div class="studio-onboarding-copy">
        <strong>三步出片</strong>
        <span>① 在左侧创建项目 · ② 写画面描述（可点「填入示例」） · ③ 点击生成</span>
      </div>
      <div class="studio-onboarding-actions">
        <button type="button" class="btn btn-sm" @click="fillExamplePrompt">填入示例</button>
        <button type="button" class="btn btn-sm btn-ghost" @click="dismissNewbieBanner">知道了</button>
      </div>
    </div>

    <div class="studio-split-body">
      <aside class="studio-split-left">
          <VideoStudioComposer
          ref="composerRef"
          funshion-mode
          sidebar-layout
          channel-submit-label="通道8新"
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
          drama-preference-scope="video-funshion-new"
          require-episode
          @update:fixed-model="selectedModel = $event"
          @generate="onGenerate"
          @drama-created="onDramaCreatedFromComposer"
        />
      </aside>

      <main class="studio-split-right" :class="{ 'has-preview': !!editItem }">
        <section v-if="editItem" class="studio-preview-pane">
          <div class="studio-preview-head">
            <div>
              <h3 class="studio-preview-title">#{{ editItem.id }}</h3>
              <p class="dim studio-preview-meta">
                {{ formatTime(editItem.created_at) }} · {{ modelTagLabel(editItem) }}
                <span v-if="editItem.drama_title"> · {{ editItem.drama_title }}</span>
                <span v-if="editItem.episode_number"> · 第{{ editItem.episode_number }}集</span>
              </p>
            </div>
            <div class="studio-preview-head-actions">
              <button
                type="button"
                class="btn btn-sm btn-primary studio-back-list-btn"
                @click="closeEdit"
              >
                ← 返回全部镜头
              </button>
            </div>
          </div>

          <div class="studio-preview-stage">
            <div class="studio-preview-main">
              <div class="studio-preview-media-col">
                <div class="studio-preview-media-block">
                  <div class="studio-preview-media" :class="cardRatioClass(editItem)">
                    <video
                      v-if="playableUrl(editItem)"
                      :key="editItem.id"
                      :src="displayUrl(playableUrl(editItem))"
                      controls
                      playsinline
                      class="studio-preview-player"
                    />
                    <div v-else class="studio-preview-empty">
                      {{ editItem.error_msg || statusLabel(editItem.status) }}
                    </div>
                  </div>
                </div>
                <div
                  v-if="previewErasePlayUrl"
                  class="studio-preview-media-block"
                >
                  <div class="studio-preview-media-label is-erase">{{ previewEraseLabel }}</div>
                  <div class="studio-preview-media" :class="cardRatioClass(editItem)">
                    <video
                      :src="previewErasePlayUrl"
                      controls
                      playsinline
                      class="studio-preview-player"
                    />
                  </div>
                </div>
                <div
                  v-if="previewUpscalePlayUrl"
                  class="studio-preview-media-block"
                >
                  <div class="studio-preview-media-label is-upscale">通道8 高清</div>
                  <div class="studio-preview-media" :class="cardRatioClass(editItem)">
                    <video
                      :src="previewUpscalePlayUrl"
                      controls
                      playsinline
                      class="studio-preview-player"
                    />
                  </div>
                </div>
              </div>

              <div v-if="editItem.reference_images?.length" class="studio-preview-refs">
                <img
                  v-for="(ref, idx) in editItem.reference_images"
                  :key="ref.path + idx"
                  :src="displayUrl(ref.display_url || ref.path)"
                  alt=""
                />
              </div>
            </div>

            <aside class="studio-preview-rail" aria-label="预览操作">
              <div class="studio-preview-rail-label">下载</div>
              <p class="studio-preview-rail-tip">蓝色可下载；灰色表示尚未处理完成</p>
              <div class="studio-preview-rail-group studio-preview-rail-primary">
                <button
                  v-if="playableUrl(editItem)"
                  type="button"
                  class="btn btn-sm btn-primary"
                  :disabled="detailDownloading"
                  @click="downloadDetail"
                >
                  {{ detailDownloading ? '下载中…' : '下载原片' }}
                </button>
                <button
                  v-for="pack in editProcessedDownloads"
                  :key="pack.key"
                  type="button"
                  class="btn btn-sm"
                  :class="{ 'btn-primary': pack.ready }"
                  :disabled="!pack.ready || processedDownloadingKey === pack.key"
                  :title="pack.ready ? pack.label : `尚未完成：${pack.pendingHint}`"
                  @click="downloadProcessed(pack)"
                >
                  {{ processedDownloadingKey === pack.key ? '下载中…' : pack.label }}
                </button>
              </div>
              <div class="studio-preview-rail-label">操作</div>
              <div class="studio-preview-rail-group studio-preview-rail-secondary">
                <button
                  v-if="isFailed(editItem)"
                  type="button"
                  class="btn btn-sm btn-primary"
                  :disabled="generating"
                  @click="retryItem(editItem)"
                >
                  {{ generating ? '提交中…' : '重新生成' }}
                </button>
                <button type="button" class="btn btn-sm" @click="reuseEdit">复用到输入框</button>
                <button type="button" class="btn btn-sm" @click="copyPrompt(editItem.prompt)">复制提示词</button>
              </div>
              <template v-if="canPostProcess(editItem)">
                <div class="studio-preview-rail-label">后处理</div>
                <p class="studio-preview-rail-tip">通道8 上游：建议先去字幕再高清</p>
                <StudioChannel8SubtitleErase
                  :video-id="editItem.id"
                  hide-download
                  :created-at="editItem.completed_at || editItem.created_at"
                  :initial-job="eraseJobsFreeByVideoId[editItem.id] || null"
                  @updated="(job) => onEraseUpdated(job, 'free')"
                />
                <!-- 不传 engine：后端按 funshion_web 走橙星 2K，勿接 SeedVR2 / 火山高清 -->
                <StudioChannel2Upscale
                  class="studio-preview-upscale"
                  :video-id="editItem.id"
                  :duration-sec="editItem.duration"
                  :source-url="playableUrl(editItem)"
                  :initial-job="upscaleJobsByVideoId[editItem.id] || null"
                  :source-erase-job-id="preferredEraseJobId(editItem.id)"
                  hide-download
                  action-name="高清"
                  @updated="onUpscaleUpdated"
                />
              </template>
            </aside>
          </div>
        </section>

        <div
          ref="feedRef"
          class="studio-split-feed"
          :class="{ 'is-preview-mode': !!editItem, 'is-strip': !!editItem }"
        >
          <div v-if="loading && !items.length" class="studio-grid studio-grid-skeleton">
            <article v-for="n in 8" :key="`sk-${n}`" class="studio-card studio-card-skeleton">
              <div class="studio-card-media ratio-portrait studio-skeleton-block" />
            </article>
          </div>
          <div v-else-if="!items.length" class="studio-empty card">
            <p v-if="isNewbieEmpty">创建项目并写好描述后，点左侧「生成」即可</p>
            <p v-else>还没有视频，在左侧输入描述并点击「生成」</p>
            <button
              v-if="!isOnboardingDismissedLocal"
              type="button"
              class="btn btn-sm"
              style="margin-top: 10px"
              @click="fillExamplePrompt"
            >
              填入示例提示词
            </button>
          </div>

          <div v-else class="studio-grid" :class="{ 'studio-grid-strip': !!editItem }">
            <article
              v-for="item in items"
              :key="item.id"
              class="studio-card"
              :class="{ active: editItem?.id === item.id }"
              @click="openEdit(item)"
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
                    aria-label="已高清"
                  >已高清</span>
                </div>
              </div>
              <div v-if="!editItem" class="studio-card-body">
                <p class="studio-card-prompt">{{ previewPrompt(item.prompt) }}</p>
                <div class="studio-card-meta">
                  <span class="mono dim">#{{ item.id }}</span>
                  <span v-if="item.model" class="tag tag-accent">{{ modelTagLabel(item) }}</span>
                  <span v-if="filterAllChannels" class="tag tag-channel">{{ studioChannelLabel(item.provider) }}</span>
                  <span v-if="item.episode_number" class="tag">第{{ item.episode_number }}集</span>
                  <span
                    v-if="upscaleStatusLabel(item)"
                    class="studio-upscale-chip"
                    :class="upscaleStatusClass(item)"
                  >{{ upscaleStatusLabel(item) }}</span>
                </div>
                <div
                  v-if="canPostProcess(item)"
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
                </div>
                <button
                  v-if="canPostProcess(item)"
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

          <div v-if="pagination.has_more && !editItem" class="studio-more">
            <button type="button" class="btn" :disabled="loadingMore" @click="loadMore">
              {{ loadingMore ? '加载中…' : '加载更多' }}
            </button>
          </div>
        </div>
      </main>
    </div>

    <StudioPromptOverwriteConfirm
      :open="reuseConfirmOpen"
      title="确认复用到输入框？"
      description="将用当前预览视频的提示词与参考素材，覆盖左侧输入框中的已有内容。"
      cancel-label="取消"
      confirm-label="确定复用"
      @confirm="confirmReuseEdit"
      @cancel="cancelReuseEdit"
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
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import StudioChannel2Upscale from '~/components/StudioChannel2Upscale.vue'
import StudioChannel8SubtitleErase from '~/components/StudioChannel8SubtitleErase.vue'
import StudioPromptOverwriteConfirm from '~/components/StudioPromptOverwriteConfirm.vue'
import StudioCenterToastHost from '~/components/StudioCenterToastHost.vue'
import { mediaDisplayUrl, videoPosterDisplayUrl, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { formatRefLimitsHint, VIDEO_CHANNEL_REF_LIMITS, STUDIO_PROJECT_REF_GUIDE } from '~/constants/video-channels.js'
import {
  buildVideoLedgerCacheKey,
  restoreVideoLedgerCache,
  persistVideoLedgerCache,
  loadVideoDramasLite,
  loadDramaEpisodesLite,
  finalizeVideoLedgerItems,
  needsVideoLocalRepair,
  repairVideoLocalIfNeeded,
  canCancelStudioVideo,
  isInSubmitGrace,
  prependVideoLedgerItem,
  STUDIO_SUBMIT_GRACE_SEC,
} from '~/utils/video-studio-page.js'
import {
  setLastStudioEpisodeNumber,
} from '~/utils/studio-episode-preference.js'
import { studioChannelLabel } from '~/utils/studio-channel-label.js'
import StudioEpisodePicker from '~/components/StudioEpisodePicker.vue'
import StudioAllChannelsToggle from '~/components/StudioAllChannelsToggle.vue'
import {
  dismissOnboarding,
  isOnboardingDismissed,
  NEWBIE_EXAMPLE_PROMPTS,
} from '~/utils/new-user-onboarding.js'
import { modelTagWithResolution } from '~/utils/video-resolution-label.js'
import { sanitizeUserFacingProviderError } from '~/utils/provider-error-sanitize.js'
import { buildLedgerRetryContentRefs } from '~/utils/studio-video-refs.js'

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-funshion-new-v1'

const FUNSHION_MODEL_IDS = [
  'funshion-video-seedance-2.0-fast',
  'funshion-video-seedance-2.0',
  'funshion-video-seedance-2.5',
  'funshion-video-seedance-2.5-puhui',
]

const DEFAULT_FUNSHION_MODEL = 'funshion-video-seedance-2.0-fast'

const FUNSHION_REF_LIMITS = VIDEO_CHANNEL_REF_LIMITS['/videos/funshion-new']
  || VIDEO_CHANNEL_REF_LIMITS['/videos/funshion']
const FUNSHION_SEEDANCE_25_REF_LIMITS = { images: 30, audios: 10, videos: 10, max_total: 50 }

function isFunshionSeedance25(modelId) {
  return String(modelId || '').includes('seedance-2.5')
}

function refLimitsForModel(modelId) {
  if (isFunshionSeedance25(modelId)) return FUNSHION_SEEDANCE_25_REF_LIMITS
  return FUNSHION_REF_LIMITS
}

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
const cancellingId = ref(null)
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
const editItem = ref(null)
const reuseConfirmOpen = ref(false)
const detailDownloading = ref(false)
const processedDownloadingKey = ref('')
const repairingVideoIds = ref(new Set())
const upscaleJobsByVideoId = ref({})
const eraseJobsFreeByVideoId = ref({})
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
  if (!dramas.value.length) {
    void loadVideoDramasLite(dramas).then(() => { dramasLoaded.value = true })
  }
}

const hasActiveTasks = computed(() =>
  items.value.some(item => item.status === 'processing' || item.status === 'pending'),
)

const displayModels = computed(() =>
  funshionModels.value.length ? funshionModels.value : DEFAULT_FUNSHION_MODELS,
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

const serviceAvailable = computed(() => keyConfigured.value && keyValid.value)

const selectableTeamMembers = computed(() => {
  const selfId = user.value?.id
  return activeTeamMembers.value.filter(m => m.user_id !== selfId)
})

const dramasLoaded = ref(false)
const isOnboardingDismissedLocal = ref(isOnboardingDismissed())
const isNewbieEmpty = computed(() => dramasLoaded.value && !dramas.value.length)
const showTeamScopeControls = computed(() => isAdmin.value || selectableTeamMembers.value.length > 0)
const pageTitle = computed(() => '通道8新')
const showOnboardingBanner = computed(() => {
  if (isOnboardingDismissedLocal.value) return false
  if (!dramasLoaded.value) return false
  return !dramas.value.length
})

function dismissNewbieBanner() {
  dismissOnboarding()
  isOnboardingDismissedLocal.value = true
}

function fillExamplePrompt() {
  const list = NEWBIE_EXAMPLE_PROMPTS
  const pick = list[Math.floor(Math.random() * list.length)]
  composerRef.value?.setPromptText?.(pick)
  toast.success('已填入示例，可直接改写后生成')
}

async function onDramaCreatedFromComposer(drama) {
  if (!drama?.id) return
  const id = String(drama.id)
  if (!dramas.value.some(d => String(d.id) === id)) {
    dramas.value = [drama, ...dramas.value]
  }
  filterDramaId.value = id
  await syncFilterEpisodesFromDrama()
  dramasLoaded.value = true
}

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
    reference_payload: row.reference_payload || row.referencePayload || null,
    is_manual: !!row.is_manual,
    created_at: row.created_at || row.createdAt || '',
    completed_at: row.completed_at || row.completedAt || '',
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

function buildPayloadFromItem(item) {
  const refs = buildLedgerRetryContentRefs(item)

  const payload = {
    prompt: item?.prompt || '',
    duration: Number(item?.duration || 15),
    aspect_ratio: item?.aspect_ratio || item?.aspectRatio || '9:16',
    drama_id: item?.drama_id ? Number(item.drama_id) : undefined,
  }

  if (String(item?.resolution || '').trim()) {
    payload.resolution = String(item.resolution).trim().toLowerCase()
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
  if (model && funshionModels.value.some(m => m.id === model)) {
    selectedModel.value = model
  }
  await composerRef.value?.loadFromItem(item)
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

async function repairPreviewIfNeeded(item) {
  if (!needsVideoLocalRepair(item) || repairingVideoIds.value.has(item.id)) return
  repairingVideoIds.value.add(item.id)
  try {
    const fixed = await repairVideoLocalIfNeeded(item, {
      refresh: id => videoAPI.refresh(id),
      normalizeItem,
    })
    if (fixed) {
      patchItemInList(fixed)
      if (editItem.value?.id === fixed.id) editItem.value = fixed
    }
  } finally {
    repairingVideoIds.value.delete(item.id)
  }
}

async function applyItemToComposer(item) {
  if (item?.model && FUNSHION_MODEL_IDS.includes(item.model)) {
    selectedModel.value = item.model
  }
  await composerRef.value?.loadFromItem(item)
}

async function openEdit(item) {
  if (!item?.id) return
  focusPreview(item)
}

async function reuseEdit() {
  if (!editItem.value) return
  reuseConfirmOpen.value = true
}

function cancelReuseEdit() {
  reuseConfirmOpen.value = false
}

async function confirmReuseEdit() {
  reuseConfirmOpen.value = false
  if (!editItem.value) return
  await applyItemToComposer(editItem.value)
  toast.success('已填入输入框，可修改后重新生成')
}

function focusPreview(item) {
  if (!item?.id) return
  editItem.value = normalizeItem(item)
  void repairPreviewIfNeeded(editItem.value)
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

function closeEdit() {
  editItem.value = null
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

function onEraseUpdated(job) {
  const vid = Number(job?.video_generation_id)
  if (!Number.isFinite(vid) || vid <= 0) return
  if (eraseJobUnchanged(eraseJobsFreeByVideoId.value[vid], job)) return
  eraseJobsFreeByVideoId.value = { ...eraseJobsFreeByVideoId.value, [vid]: job }
}

function eraseJobFor(item) {
  return eraseJobsFreeByVideoId.value[item?.id] || null
}

function isEraseDone(item) {
  const job = eraseJobFor(item)
  return !!(job && job.status === 'completed' && (job.output_video_url || job.output_video_path))
}

function canPostProcess(item) {
  if (!item || !playableUrl(item) || isProcessing(item)) return false
  return String(item.provider || '') === 'funshion_web'
}

function preferredEraseJobId(videoId) {
  const job = eraseJobsFreeByVideoId.value[videoId]
  if (job?.status === 'completed' && (job.output_video_url || job.output_video_path) && job.id) {
    return Number(job.id)
  }
  return 0
}

function isCompletedProcessJob(job) {
  return !!(job && job.status === 'completed' && (job.output_video_url || job.output_video_path))
}

const editProcessedDownloads = computed(() => {
  const item = editItem.value
  if (!item?.id || !canPostProcess(item)) return []
  const id = item.id
  const packs = [
    {
      key: `erase-c8-${id}`,
      label: '下载去字幕',
      suffix: 'erase',
      job: eraseJobsFreeByVideoId.value[id] || null,
      pendingHint: '请先提交通道8去字幕',
    },
    {
      key: `upscale-c8-${id}`,
      label: '下载高清',
      suffix: 'upscale-2k',
      job: upscaleJobsByVideoId.value[id] || null,
      pendingHint: '请先提交通道8高清',
    },
  ]
  return packs.map(pack => ({
    ...pack,
    ready: isCompletedProcessJob(pack.job),
  }))
})

async function downloadProcessed(pack) {
  if (!pack?.ready || !pack?.job?.id || processedDownloadingKey.value) return
  const item = editItem.value
  if (!item?.id) return
  processedDownloadingKey.value = pack.key
  try {
    const path = pack.job.output_video_path || pack.job.output_video_url || ''
    const play = mediaDisplayUrl(path) || ''
    const base = videoDownloadName(item).replace(/\.mp4$/i, '')
    await downloadMediaFile(path, `${base}-${pack.suffix}.mp4`, { playUrl: play })
    toast.success(`开始${pack.label}`)
  } catch (e) {
    toast.error(e?.message || '下载失败')
  } finally {
    processedDownloadingKey.value = ''
  }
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
  if (job.status === 'completed' && job.output_video_url) return '已高清'
  if (job.status === 'failed') return '高清失败'
  if (job.status === 'queued') {
    const ahead = Math.max(0, Number(job.queue_ahead) || 0)
    return ahead > 0 ? `排队中·前${ahead}` : '排队中'
  }
  if (job.status === 'uploading' || job.status === 'processing') return '高清中'
  return ''
}

function upscaleCardButtonLabel(item) {
  const job = upscaleJobFor(item)
  const label = upscaleStatusLabel(item)
  if (label === '已高清') return '查看高清'
  if (job?.status === 'queued') return label || '排队中'
  if (job?.status === 'uploading' || job?.status === 'processing') return '高清中…'
  if (label === '高清失败') return '重新高清'
  return '高清'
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
  const job = eraseJobFor(editItem.value)
  if (!job || job.status !== 'completed' || !(job.output_video_url || job.output_video_path)) return ''
  const path = job.output_video_url || job.output_video_path
  return displayUrl(path) || path
})

const previewEraseLabel = computed(() => '通道8 去字幕')

async function hydrateUpscaleJobs(list) {
  const ids = (list || [])
    .filter(item => canPostProcess(item))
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
    .filter(item => canPostProcess(item))
    .map(item => item.id)
    .filter(id => Number.isFinite(id) && id > 0)
  if (!ids.length) return
  try {
    // engine=ltx 同时覆盖通道8橙星免费去字幕 instance（backend 按 funshion_web 路由）
    const freeRes = await videoUpscaleAPI.forGenerations(ids, 'subtitle_erase', 'ltx')
    const nextFree = { ...eraseJobsFreeByVideoId.value }
    let freeChanged = false
    for (const [key, job] of Object.entries(freeRes?.items || {})) {
      const id = Number(key)
      if (!Number.isFinite(id) || !job) continue
      if (eraseJobUnchanged(nextFree[id], job)) continue
      nextFree[id] = job
      freeChanged = true
    }
    if (freeChanged) eraseJobsFreeByVideoId.value = nextFree
  } catch {
    /* ignore */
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
  setLastStudioEpisodeNumber('video-funshion-new-filter', filterDramaId.value, null)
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
    setLastStudioEpisodeNumber('video-funshion-new-filter', filterDramaId.value, episode_number)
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
  if (editItem.value) {
    const fresh = items.value.find(row => row.id === editItem.value.id)
    if (fresh) editItem.value = fresh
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
    studioNewToastWarning('正在提交中，请稍候')
    return
  }
  if (!selectedModel.value) {
    studioNewToastError('请选择模型')
    return
  }
  if (!serviceAvailable.value) await loadFunshionOptions()
  if (!serviceAvailable.value) {
    studioNewToastError(keyConfigured.value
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
    void reload()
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
      await refreshLedger()
      if (res?.status === 'completed') {
        studioNewToastSuccess('视频生成完成')
        return
      }
      if (res?.status === 'failed') {
        filterStatus.value = 'failed'
        await reload()
        studioNewToastError(formatVideoGenerationError(res?.error_msg || res?.errorMsg || '视频生成失败'))
        return
      }
    } catch {
      // ignore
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
    loadFunshionOptions(),
    loadActiveTeamMembers(),
    loadVideoDramasLite(dramas).then(() => { dramasLoaded.value = true }),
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
.studio-page-split {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background:
    radial-gradient(circle at top right, rgba(76, 125, 255, 0.1), transparent 42%),
    radial-gradient(circle at top left, rgba(36, 180, 126, 0.08), transparent 35%),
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

.studio-newbie-desc {
  margin: 0;
  font-size: 13px;
  color: var(--text-3);
}

.studio-onboarding {
  margin: 0 20px 10px;
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.studio-onboarding-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--text-2);
}

.studio-onboarding-copy strong {
  color: var(--text-1);
  font-size: 14px;
}

.studio-onboarding-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.studio-quick-wrap {
  margin: 0 20px 10px;
  flex-shrink: 0;
  max-width: 520px;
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

.studio-split-right.has-preview {
  overflow: hidden;
}

.studio-preview-pane {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-1);
  scrollbar-gutter: stable;
}

.studio-preview-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.studio-preview-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.studio-preview-title {
  margin: 0 0 4px;
  font-size: 16px;
}

.studio-preview-meta {
  margin: 0;
  font-size: 12px;
}

.studio-preview-media-col {
  display: grid;
  gap: 10px;
}

.studio-preview-stage {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.studio-preview-main {
  flex: 1;
  min-width: 0;
}

.studio-preview-rail {
  flex: 0 0 150px;
  width: 150px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg-2, #1a1d26) 88%, transparent);
  position: sticky;
  top: 0;
}

.studio-preview-rail-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--text-3);
}

.studio-preview-rail-tip {
  margin: 0;
  font-size: 11px;
  line-height: 1.35;
  color: var(--text-3);
}

.studio-preview-rail :deep(.c2-upscale-actions),
.studio-preview-rail :deep(.c8-erase-actions),
.studio-preview-rail-primary,
.studio-preview-rail-secondary {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
}

.studio-preview-rail :deep(.btn),
.studio-preview-rail-primary .btn,
.studio-preview-rail-secondary .btn {
  width: 100%;
  justify-content: center;
  white-space: normal;
  line-height: 1.25;
  padding-left: 8px;
  padding-right: 8px;
}

.studio-preview-rail-primary .btn:disabled,
.studio-preview-rail .btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  filter: grayscale(0.35);
}

.studio-back-list-btn {
  font-weight: 700;
}

.studio-preview-rail-primary {
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 2px;
}

.studio-preview-rail-secondary {
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 2px;
}

.studio-preview-rail :deep(.c2-upscale-progress),
.studio-preview-rail :deep(.c8-erase-progress) {
  margin-top: 6px;
}

.studio-preview-rail :deep(.c2-upscale),
.studio-preview-rail :deep(.c8-erase) {
  width: 100%;
}

.studio-preview-media-block {
  display: grid;
  gap: 6px;
}

.studio-preview-media-label {
  font-size: 12px;
  font-weight: 650;
  color: var(--text-2);
}

.studio-preview-media-label.is-erase {
  color: #0284c7;
}

.studio-preview-media-label.is-upscale {
  color: #1d4ed8;
}

.studio-preview-media {
  border-radius: 14px;
  background: #000;
  margin: 0 auto;
  overflow: visible;
}

.studio-preview-media.ratio-portrait {
  max-width: min(100%, 320px);
}

.studio-preview-media.ratio-landscape {
  max-width: 100%;
}

.studio-preview-media.ratio-square {
  max-width: min(100%, 420px);
}

.studio-preview-player {
  width: 100%;
  display: block;
  max-height: min(36vh, 360px);
  height: auto;
  object-fit: contain;
  background: #000;
  border-radius: 14px;
}

.studio-preview-empty {
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  color: var(--text-3);
  text-align: center;
}

.studio-preview-refs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.studio-preview-refs img {
  width: 52px;
  height: 52px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid var(--border);
}

.studio-preview-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.studio-preview-upscale {
  margin-top: 10px;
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

.studio-detail-erase-pair {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 10px;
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
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.12);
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

.studio-split-feed.is-preview-mode {
  padding-top: 10px;
}

.studio-split-feed.is-strip {
  flex: 0 0 auto;
  flex-shrink: 0;
  max-height: 168px;
  min-height: 0;
  overflow-x: auto;
  overflow-y: hidden;
  border-top: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.08);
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

.studio-grid-strip {
  display: flex;
  flex-wrap: nowrap;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.studio-grid-strip .studio-card {
  flex: 0 0 108px;
  width: 108px;
}

.studio-grid-strip .studio-card-media {
  aspect-ratio: 2 / 3;
}

.studio-card {
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-1);
  border: 1px solid var(--border);
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.studio-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}

.studio-card.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px rgba(76, 125, 255, 0.25);
}

.studio-card-media {
  position: relative;
  background: #000;
  overflow: hidden;
}

.ratio-portrait { aspect-ratio: 2 / 3; }
.ratio-landscape { aspect-ratio: 3 / 2; }
.ratio-square { aspect-ratio: 1 / 1; }

.studio-card-body {
  padding: 8px 10px 10px;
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

  .studio-preview-stage {
    flex-direction: column;
  }

  .studio-preview-rail {
    flex: 0 0 auto;
    width: 100%;
    position: static;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .studio-preview-rail-label {
    width: 100%;
  }

  .studio-preview-rail :deep(.c2-upscale),
  .studio-preview-rail :deep(.c8-erase) {
    flex: 1 1 140px;
  }
}
</style>
