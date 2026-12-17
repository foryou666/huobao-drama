<template>
  <div class="studio-page studio-page-split">
    <button
      type="button"
      class="happywan-promo-banner"
      @click="showMarketingModal = true"
    >
      <span class="happywan-promo-badge">{{ marketingCopy.badge || '限时优惠' }}</span>
      <p class="happywan-promo-text">{{ marketingBannerText }}</p>
      <span class="happywan-promo-cta">查看说明</span>
    </button>
    <div
      v-if="showMarketingModal"
      class="happywan-marketing-overlay"
      @click.self="showMarketingModal = false"
    >
      <div class="happywan-marketing-modal card" role="dialog" aria-labelledby="happywan-marketing-title">
        <header class="happywan-marketing-head">
          <h2 id="happywan-marketing-title" class="happywan-marketing-title">
            {{ marketingCopy.title }}
          </h2>
          <p v-if="marketingCopy.highlight" class="happywan-marketing-highlight">
            {{ marketingCopy.highlight }}
          </p>
        </header>
        <div class="happywan-marketing-body">
          <section
            v-for="(sec, idx) in marketingCopy.sections"
            :key="idx"
            class="happywan-marketing-section"
          >
            <h3>{{ sec.heading }}</h3>
            <p>{{ sec.body }}</p>
          </section>
          <section v-if="priceTable" class="happywan-marketing-section">
            <h3>{{ priceTable.title }}</h3>
            <div class="happywan-price-table-wrap">
              <table class="happywan-price-table">
                <thead>
                  <tr>
                    <th v-for="(col, ci) in priceTable.columns" :key="ci">{{ col }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, ri) in priceTable.rows" :key="ri">
                    <td v-for="(cell, ci) in row" :key="ci">{{ cell }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="priceTable.note" class="happywan-price-table-note">{{ priceTable.note }}</p>
          </section>
          <p v-if="superPromoEndsLabel" class="happywan-marketing-ends dim">
            超级版限时专享截止：{{ superPromoEndsLabel }}
          </p>
        </div>
        <footer class="happywan-marketing-foot">
          <button type="button" class="btn btn-primary" @click="showMarketingModal = false">
            我知道了
          </button>
        </footer>
      </div>
    </div>
    <div
      v-if="showMemberGateModal"
      class="happywan-marketing-overlay"
      @click.self="showMemberGateModal = false"
    >
      <div class="happywan-marketing-modal card happywan-member-gate-modal" role="dialog" aria-labelledby="happywan-member-gate-title">
        <header class="happywan-marketing-head">
          <h2 id="happywan-member-gate-title" class="happywan-marketing-title">需要开通会员</h2>
          <p class="happywan-marketing-highlight">基础版及以上会员可用</p>
        </header>
        <p class="happywan-member-gate-text">
          HappyWan 仅对基础版及以上会员开放。开通或续费后即可按当前展示积分提交生成。
        </p>
        <footer class="happywan-marketing-foot happywan-member-gate-foot">
          <button type="button" class="btn" @click="showMemberGateModal = false">稍后再说</button>
          <NuxtLink
            to="/recharge?tab=membership"
            class="btn btn-primary"
            @click="showMemberGateModal = false"
          >
            去开通／续费会员
          </NuxtLink>
        </footer>
      </div>
    </div>
    <header class="studio-header">
      <div class="studio-header-copy">
        <h1 class="studio-title">
          HappyWan
          <span class="happywan-title-tag">限时优惠</span>
        </h1>
        <StudioGuideButton title="HappyWan 使用说明">
          <p class="studio-guide-line">HappyWan 频道按秒计费，支持 480p / 720p / 1080p，时长 2–45 秒。有参考视频时按规则加价。点顶部广告条可查看价格说明。</p>
          <p class="studio-guide-line">{{ STUDIO_PROJECT_REF_GUIDE }}</p>
          <p class="studio-guide-line studio-guide-emphasize">仅基础会员及以上可提交；超级会员活动期内享专属更低价。成片后可 LTX / 火山去字幕，以及 SeedVR2 跑高清。</p>
        </StudioGuideButton>
        <StudioStatusDropdown
          :status="filterStatus"
          :count-for="statsForTab"
          @change="setStatus"
        />
      </div>
      <p v-if="isAdminUser" class="happywan-admin-ad" aria-hidden="true">
        happywan上线，全网最低价 0.09元/s
      </p>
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
          channel-submit-label="HappyWan"
          :generating="generating"
          :submit-replace-cta="memberSubmitCta"
          :dramas="dramas"
          :default-drama-id="filterDramaId"
          :spark-hub-mode="true"
          :spark-hub-models="sparkHubModels"
          :spark-hub-resolutions="sparkHubResolutions"
          :spark-hub-default-resolution="sparkHubDefaultResolution"
          :fixed-config-id="sparkHubConfigId"
          :fixed-model="selectedSparkHubModel"
          :ref-limits-override="channelRefLimits"
          :duration-min="sparkDurationMin"
          :duration-max="sparkDurationMax"
          :duration-options="sparkDurationOptions"
          :show-ref-mode-toggle="false"
          drama-preference-scope="video-happywan"
          require-episode
          @update:fixed-model="selectedSparkHubModel = $event"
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
            <p>还没有视频，在左侧输入描述并点击「HappyWan」</p>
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
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { toast } from 'vue-sonner'
import {
  studioNewToastError,
  studioNewToastSuccess,
  studioNewToastWarning,
} from '~/utils/studio-new-toast.js'
import { copyText } from '~/utils/copy-text.js'
import { paymentsAPI, videoAPI, videoUpscaleAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import { useTeam } from '~/composables/useTeam'
import StudioVideoCardMedia from '~/components/StudioVideoCardMedia.vue'
import StudioVideoDetailModal from '~/components/StudioVideoDetailModal.vue'
import StudioRunningHubSubtitleErase from '~/components/StudioRunningHubSubtitleErase.vue'
import StudioCenterToastHost from '~/components/StudioCenterToastHost.vue'
import { mediaDisplayUrl, videoPosterDisplayUrl, pickPlayableMediaSource } from '~/utils/media-url.js'
import { buildVideoDownloadFilename, downloadMediaFile } from '~/utils/download-media.js'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { STUDIO_PROJECT_REF_GUIDE } from '~/constants/video-channels.js'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { sanitizeUserFacingProviderError } from '~/utils/provider-error-sanitize.js'
import { publicVideoModelLabel } from '~/utils/seedance-display.js'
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

const VIDEO_LEDGER_CACHE_PREFIX = 'studio-video-ledger-happywan-v1'

const route = useRoute()
const { user } = useAuth()
const isAdminUser = computed(() => String(user.value?.role || '') === 'admin')
const { activeTeamMembers, loadActiveTeamMembers } = useTeam()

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
const sparkHubModels = ref([])
const selectedSparkHubModel = ref('')
const sparkHubConfigId = ref(null)
const showMarketingModal = ref(false)
const showMemberGateModal = ref(false)
/** null=未拉取；true/false=是否具备基础版及以上会员（管理员视为可用） */
const canUseHappyWan = ref(null)
/** 非会员：隐藏生成按钮，改为跳转开通会员 */
const memberSubmitCta = computed(() => {
  if (canUseHappyWan.value !== false) return null
  return {
    label: '仅会员可用，低至0.09元/s起',
    to: '/recharge?tab=membership',
  }
})
const DEFAULT_PRICE_TABLE = {
  title: '各档会员秒价一览（无参考视频 · 限时）',
  note: '下表为活动期内提交时实扣参考价；有参考视频通常按对应秒价 ×2。活动结束后恢复刊例价。',
  columns: ['会员档位', '480p', '720p', '1080p', '说明'],
  rows: [
    ['基础版（限时）', '约 ¥0.19/秒', '约 ¥0.42/秒', '约 ¥0.77/秒', '刊例再八折'],
    ['标准版（限时）', '约 ¥0.19/秒', '约 ¥0.42/秒', '约 ¥0.77/秒', '刊例再八折'],
    ['高级版（限时）', '约 ¥0.19/秒', '约 ¥0.42/秒', '约 ¥0.77/秒', '刊例再八折'],
    ['超级版（限时）', '约 ¥0.09/秒', '约 ¥0.20/秒', '约 ¥0.36/秒', '限时专享'],
  ],
}
const DEFAULT_MARKETING = {
  title: 'HappyWan 价格说明',
  badge: '限时优惠',
  banner: 'HappyWan 全新上线 · 会员最低约 0.09 元/秒 · 点击查看价格说明',
  highlight: '会员最低约 0.09 元/秒（超级版限时）；基础/标准/高级限时约 0.19 元/秒起',
  sections: [
    {
      heading: '适用对象',
      body: '本频道面向基础版及以上会员开放。未开通或已过期请先开通／续费，开通后即可按当前展示积分扣费生成。',
    },
    {
      heading: '限时秒价',
      body: '按秒计费，支持 480p / 720p / 1080p，时长 2–45 秒。活动期内基础/标准/高级在刊例上再享八折；超级版另有更低专属价。100 积分 = 1 元，提交前以页面显示积分为准。',
    },
    {
      heading: '超级版限时专享',
      body: '活动期内，超级版会员可享更低秒价：480p 约 0.09 元/秒，720p / 1080p 同步优惠。活动结束后各档恢复刊例价；具体截止时间以本页活动提示为准。',
    },
    {
      heading: '参考视频与其它说明',
      body: '若提交含参考视频，将按频道规则提高扣费（通常为对应秒价的 2 倍）。本频道优惠与其它通道活动相互独立，以本页与提交时扣费明细为准。',
    },
  ],
  price_table: DEFAULT_PRICE_TABLE,
}
const marketingCopy = ref({ ...DEFAULT_MARKETING })
const superPromoEndsAt = ref(null)
const marketingBannerText = computed(() => marketingCopy.value.banner || DEFAULT_MARKETING.banner)
const priceTable = computed(() => {
  const raw = marketingCopy.value?.price_table
  if (raw && Array.isArray(raw.columns) && Array.isArray(raw.rows) && raw.rows.length) return raw
  return DEFAULT_PRICE_TABLE
})
const superPromoEndsLabel = computed(() => {
  const raw = superPromoEndsAt.value
  if (!raw) return ''
  const t = Date.parse(raw)
  if (!Number.isFinite(t)) return ''
  try {
    return new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
  } catch {
    return String(raw)
  }
})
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
  return 15
})

const sparkDurationOptions = computed(() => {
  const list = selectedSparkHubPricing.value?.duration_options
  return Array.isArray(list) && list.length ? list.map(n => Number(n)).filter(n => Number.isFinite(n) && n > 0) : null
})

const sparkHubResolutions = computed(() => {
  const list = selectedSparkHubPricing.value?.resolutions
  return Array.isArray(list) && list.length ? list.map(String) : ['720p']
})

const sparkHubDefaultResolution = computed(() =>
  String(selectedSparkHubPricing.value?.default_resolution || sparkHubResolutions.value[0] || '720p'),
)

function modelLabel(model) {
  const key = String(model || '').trim()
  const fromApi = sparkHubModels.value.find(item => item.id === key)
  return publicVideoModelLabel(key, fromApi?.label || AIGCCC_MODEL_LABELS[key] || '')
}

function modelTagLabel(item) {
  return modelLabel(item?.model)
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
    if (sparkHubModels.value.some(m => String(m.id) === mid)) {
      selectedSparkHubModel.value = mid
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
    q.providers = 'linglu'
    q.models = 'happywan'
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
  setLastStudioEpisodeNumber('video-happywan-filter', filterDramaId.value, null)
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
    setLastStudioEpisodeNumber('video-happywan-filter', filterDramaId.value, episode_number)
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

function isSparkHubMiniModel(item) {
  const id = String(item?.id || '').toLowerCase()
  const label = String(item?.label || '').toLowerCase()
  // minimax-h3 含有 mini 这三个字母，不是 Seedance Mini
  if (id.includes('minimax') || label.includes('minimax')) return false
  return id.includes('mini') || label.includes('mini')
}

async function loadSparkHubOptions() {
  try {
    const res = await videoAPI.happyWanOptions()
    sparkHubConfigId.value = res?.config_id ?? null
    if (res?.marketing && typeof res.marketing === 'object') {
      marketingCopy.value = {
        ...DEFAULT_MARKETING,
        ...res.marketing,
        sections: Array.isArray(res.marketing.sections) && res.marketing.sections.length
          ? res.marketing.sections
          : DEFAULT_MARKETING.sections,
        price_table: res.marketing.price_table && Array.isArray(res.marketing.price_table.rows)
          ? res.marketing.price_table
          : DEFAULT_PRICE_TABLE,
      }
    }
    superPromoEndsAt.value = res?.super_promo?.ends_at || null
    sparkHubModels.value = (res?.models || []).map(item => ({
      id: item.id,
      label: publicVideoModelLabel(item.id, item.label || 'HappyWan'),
      credit_cost: item.credit_cost,
      credit_cost_480p: item.credit_cost_480p,
      credit_cost_720p: item.credit_cost_720p,
      credit_cost_768p: item.credit_cost_768p,
      credit_cost_1080p: item.credit_cost_1080p,
      credit_cost_2k: item.credit_cost_2k,
      credit_cost_4k: item.credit_cost_4k,
      resolutions: item.resolutions,
      default_resolution: item.default_resolution,
      credit_cost_matrix: item.credit_cost_matrix || null,
      credit_cost_matrix_list: item.credit_cost_matrix_list || null,
      credit_cost_flat: item.credit_cost_flat ?? null,
      credit_cost_per_second: item.credit_cost_per_second ?? null,
      description: item.description,
      default_option: item.default_option,
      duration_min: item.duration_min ?? item.durationMin ?? 2,
      duration_max: item.duration_max ?? item.durationMax ?? 45,
      duration_default: item.duration_default ?? item.durationDefault ?? 5,
      duration_options: item.duration_options || null,
      aspect_ratios: item.aspect_ratios || null,
      billing_unit: item.billing_unit || 'second',
      image_required: !!item.image_required,
      ref_limits: item.ref_limits || item.refLimits || null,
      promo_badge: item.promo_badge || '限时优惠',
    }))
    if (sparkHubModels.value.length) {
      selectedSparkHubModel.value = sparkHubModels.value[0]?.id || 'happywan'
    }
  } catch {
    sparkHubModels.value = []
    sparkHubConfigId.value = null
  }
}

async function refreshMembershipGate() {
  if (isAdminUser.value) {
    canUseHappyWan.value = true
    return true
  }
  try {
    const memRes = await paymentsAPI.channel10Membership()
    const membership = memRes?.membership
    const ok = !!membership?.is_member
    canUseHappyWan.value = ok
    return ok
  } catch {
    canUseHappyWan.value = false
    return false
  }
}

async function onGenerate(payload) {
  if (generating.value) {
    studioNewToastWarning('正在提交中，请稍候')
    return
  }
  const allowed = await refreshMembershipGate()
  if (!allowed) {
    showMemberGateModal.value = true
    return
  }
  if (!selectedSparkHubModel.value) {
    studioNewToastError('请选择模型')
    return
  }
  if (!sparkHubConfigId.value) {
    await loadSparkHubOptions()
  }
  if (!sparkHubConfigId.value) {
    studioNewToastError('未配置灵鹿 API Key，请管理员在设置里填写')
    return
  }
  if (selectedSparkHubPricing.value?.image_required) {
    const refs = Array.isArray(payload?.content_refs) ? payload.content_refs : []
    const urls = Array.isArray(payload?.reference_image_urls) ? payload.reference_image_urls : []
    const hasImage = !!(payload?.image_url || payload?.first_frame_url)
      || urls.some(url => String(url || '').trim())
      || refs.some(ref => String(ref?.type || '').toLowerCase() === 'image' && String(ref?.url || '').trim())
    if (!hasImage) {
      studioNewToastError('该模型至少需要 1 张参考图')
      return
    }
  }
  generating.value = true
  try {
    const generation = await videoAPI.generate({
      ...payload,
      spark_hub: false,
      linglu: true,
      special_offer: false,
      happywan_offer: true,
      channel: 'happywan',
      config_id: sparkHubConfigId.value,
      model: selectedSparkHubModel.value || 'happywan',
      studio_submit_grace: true,
      submit_grace_sec: STUDIO_SUBMIT_GRACE_SEC,
    })
    generating.value = false
    studioNewToastSuccess('任务已提交')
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
  const cached = restoreVideoLedgerCache(videoLedgerCacheKey())
  if (cached?.items?.length) {
    items.value = cached.items.map(normalizeItem)
    stats.value = cached.stats || stats.value
    pagination.value = cached.pagination || pagination.value
    finalizeVideoLedgerItems(items.value)
  } else {
    loading.value = true
  }
  void loadSparkHubOptions()
  void refreshMembershipGate()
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

/* 仅管理员可见，截图打广告用 */
.happywan-admin-ad {
  flex: 1 1 160px;
  margin: 0;
  padding: 0 8px;
  text-align: center;
  color: #000;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
  user-select: none;
  pointer-events: none;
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

.happywan-promo-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  margin: 0 0 10px;
  padding: 10px 14px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(105deg, #1a237e 0%, #4a148c 55%, #6a1b9a 100%);
  color: #fff;
  box-shadow: 0 8px 24px rgba(74, 20, 140, 0.28);
  text-align: left;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.happywan-promo-banner:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 28px rgba(74, 20, 140, 0.36);
}

.happywan-promo-badge {
  flex: 0 0 auto;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: #1a237e;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.happywan-promo-text {
  margin: 0;
  flex: 1 1 auto;
  font-size: 13px;
  line-height: 1.45;
  font-weight: 600;
}

.happywan-promo-cta {
  flex: 0 0 auto;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.55);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.happywan-title-tag {
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(90deg, #ff6d00, #f50057);
  vertical-align: middle;
}

.happywan-marketing-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(10, 12, 20, 0.55);
}

.happywan-marketing-modal {
  width: min(560px, 100%);
  max-height: min(86vh, 720px);
  overflow: auto;
  padding: 20px 22px 16px;
}

.happywan-marketing-head {
  margin-bottom: 14px;
}

.happywan-marketing-title {
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 700;
}

.happywan-marketing-highlight {
  margin: 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(245, 0, 87, 0.1);
  color: #c2185b;
  font-size: 13px;
  font-weight: 600;
}

.happywan-marketing-section {
  margin: 0 0 12px;
}

.happywan-marketing-section h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 700;
}

.happywan-marketing-section p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-2);
}

.happywan-marketing-ends {
  margin: 8px 0 0;
  font-size: 12px;
}

.happywan-price-table-wrap {
  overflow-x: auto;
  margin-top: 6px;
  border-radius: 10px;
  border: 1px solid var(--border);
}

.happywan-price-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.happywan-price-table th,
.happywan-price-table td {
  padding: 8px 10px;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px solid var(--border);
}

.happywan-price-table th {
  background: rgba(255, 255, 255, 0.04);
  font-weight: 700;
}

.happywan-price-table tr:last-child td {
  border-bottom: none;
}

.happywan-price-table-note {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-3);
}

.happywan-member-gate-text {
  margin: 0 0 4px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-2);
}

.happywan-member-gate-foot {
  gap: 10px;
}

.happywan-marketing-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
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

  .happywan-promo-banner {
    flex-wrap: wrap;
  }
}
</style>
