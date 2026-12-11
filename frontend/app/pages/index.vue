<template>
  <div ref="homePageEl" class="home-page">
    <section class="home-hero">
      <p class="home-kicker">AI 短剧创作工场</p>
      <h1 class="home-title">写描述，直接出片</h1>

      <div class="home-composer">
        <div class="home-composer-motion" aria-hidden="true">
          <span class="home-composer-glow home-composer-glow--a"></span>
          <span class="home-composer-glow home-composer-glow--b"></span>
          <span class="home-composer-glow home-composer-glow--c"></span>
          <span class="home-composer-rim"></span>
        </div>
        <VideoStudioComposer
          ref="composerRef"
          channel-submit-label="生成"
          :generating="generating"
          :dramas="dramas"
          :default-drama-id="defaultDramaId"
          :official-mode="isOfficialChannel"
          :jimeng-mode="isJimengChannel"
          :xyq-mode="isXyqChannel"
          :spark-hub-mode="isSparkHubChannel"
          :official-models="officialModels"
          :official-resolution-choices="officialResolutionChoices"
          :jimeng-models="jimengModels"
          :xyq-models="xyqModels"
          :spark-hub-models="sparkHubModels"
          :spark-hub-resolutions="sparkHubResolutions"
          :spark-hub-default-resolution="sparkHubDefaultResolution"
          :fixed-config-id="activeConfigId"
          :fixed-model="selectedModel"
          :ref-limits-override="channelRefLimits"
          :duration-min="activeDurationMin"
          :duration-max="activeDurationMax"
          :credit-cost-per-second="activeCreditCostPerSecond"
          :credit-cost-per-second-list="activeCreditCostPerSecondList"
          :reference-video-multiplier="activeReferenceVideoMultiplier"
          :force-adaptive-aspect="isOfficialChannel"
          :show-ref-mode-toggle="false"
          :submit-disabled="!!activeChannel.suspended"
          :submit-disabled-message="activeChannel.suspendMessage || ''"
          :drama-preference-scope="activeChannel.preferenceScope || 'video-studio'"
          @update:fixed-model="selectedModel = $event"
          @generate="onGenerate"
          @drama-created="onDramaCreatedFromComposer"
        />
      </div>
    </section>

    <section v-if="homeCampaigns.length" class="home-news">
      <h2>最近上新</h2>
      <div class="home-news-list">
        <NuxtLink
          v-for="item in homeCampaigns"
          :key="item.id"
          :to="`/campaigns/${item.id}`"
        >{{ item.title }}</NuxtLink>
      </div>
    </section>

    <section class="home-section home-tools">
      <div class="section-head">
        <div>
          <h2 class="section-title">创作工具</h2>
          <p class="section-desc">复刻 · 画布 · 剧本 · 配音 · 配乐 · 成片增强</p>
        </div>
      </div>
      <div class="home-tool-grid">
        <template v-for="tile in homeToolTiles" :key="tile.key">
          <button
            v-if="tile.action === 'infinite-canvas'"
            type="button"
            class="home-tool-tile"
            :style="{ '--tile-accent': tile.accent }"
            @click="onOpenInfiniteCanvas"
          >
            <span class="home-tool-tile-mark" aria-hidden="true" />
            <span class="home-tool-tile-label">{{ tile.label }}</span>
            <span class="home-tool-tile-desc">{{ tile.desc }}</span>
          </button>
          <NuxtLink
            v-else
            :to="tile.to"
            class="home-tool-tile"
            :style="{ '--tile-accent': tile.accent }"
          >
            <span class="home-tool-tile-mark" aria-hidden="true" />
            <span class="home-tool-tile-label">{{ tile.label }}</span>
            <span class="home-tool-tile-desc">{{ tile.desc }}</span>
          </NuxtLink>
        </template>
      </div>
    </section>

    <section v-if="discoverFeed.length" class="home-section home-discover">
      <div class="section-head">
        <div>
          <h2 class="section-title">发现更多</h2>
          <p class="section-desc">精选演示 · 点击播放</p>
        </div>
        <NuxtLink to="/projects" class="btn btn-sm">我的项目</NuxtLink>
      </div>
      <div class="discover-waterfall">
        <article
          v-for="(item, index) in discoverFeed"
          :key="item.key"
          class="discover-card"
          role="button"
          tabindex="0"
          :style="cardAspectStyle(item)"
          @mouseenter="playHover(item.key)"
          @mouseleave="stopHover(item.key)"
          @click="openPlayer(item, index)"
          @keydown.enter.prevent="openPlayer(item, index)"
          @keydown.space.prevent="openPlayer(item, index)"
        >
          <div class="discover-media">
            <img
              v-if="item.cover"
              class="discover-cover"
              :src="item.cover"
              :alt="demoTitle(item, index)"
              loading="lazy"
              decoding="async"
            />
            <video
              :ref="(el) => setVideoRef(item.key, el)"
              :src="item.video"
              :poster="item.cover || undefined"
              muted
              loop
              playsinline
              preload="none"
              @loadeddata="onDiscoverLoaded(item.key, $event)"
            />
            <div class="discover-shade" />
            <span class="discover-play" aria-hidden="true">▶</span>
            <span v-if="item.style" class="discover-tag">{{ item.style }}</span>
            <span v-else class="discover-tag">Demo</span>
            <h3 class="discover-title">{{ demoTitle(item, index) }}</h3>
          </div>
        </article>
      </div>
      <div ref="discoverSentinel" class="discover-sentinel" aria-hidden="true">
        <span v-if="discoverLoading" class="discover-loading">加载中…</span>
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="playerOpen"
        class="home-player-overlay"
        @click.self="closePlayer"
      >
        <div class="home-player-panel" role="dialog" aria-modal="true" :aria-label="playerTitle">
          <button type="button" class="home-player-close" aria-label="关闭" @click="closePlayer">×</button>
          <video
            v-if="playerSrc"
            ref="playerEl"
            class="home-player-video"
            :src="playerSrc"
            :poster="playerPoster || undefined"
            controls
            autoplay
            playsinline
          />
          <p class="home-player-caption">{{ playerTitle }}</p>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import VideoStudioComposer from '~/components/VideoStudioComposer.vue'
import { homeCampaignAPI, videoAPI } from '~/composables/useApi'
import { formatVideoGenerationError } from '~/utils/image-generation-error.js'
import { publicVideoModelLabel } from '~/utils/seedance-display.js'
import { loadVideoDramasLite, STUDIO_SUBMIT_GRACE_SEC } from '~/utils/video-studio-page.js'
import {
  STUDIO_UNIFIED_DEFAULT_CHANNEL,
  getStudioUnifiedChannel,
} from '~/constants/studio-unified-channels.js'
import { HOME_TOOL_TILES } from '~/constants/home-tool-tiles.js'
import { openInfiniteCanvasHard } from '~/utils/open-infinite-canvas.js'
import { useAuth } from '~/composables/useAuth'

const { isAdmin, user } = useAuth()
const canSeeDouyinDownload = computed(() => isAdmin.value || user.value?.username === 'qiao1')
const homeCampaigns = ref([])
const homeToolTiles = computed(() => {
  const [weddingTile, ...restTiles] = HOME_TOOL_TILES
  const orderHallTile = {
    key: 'order-hall',
    to: '/order-hall',
    label: '接单大厅',
    desc: '短剧承制与剪辑接单：入驻评级、试稿定标、交付结算',
    accent: '#f97316',
  }
  const douyinTile = canSeeDouyinDownload.value
    ? [{
        key: 'douyin-download',
        to: '/tools/douyin-download',
        label: '下载抖音视频',
        desc: '粘贴分享链接，下载无水印原片',
        accent: '#f43f5e',
      }]
    : []
  if (!isAdmin.value) {
    return [weddingTile, orderHallTile, ...douyinTile, ...restTiles]
  }
  return [
    weddingTile,
    {
      key: 'enterprise-promo',
      to: '/enterprise-promo',
      label: '企业微短剧',
      desc: '挑一条现成片子，换上你的店名和产品',
      accent: '#09caf5',
    },
    orderHallTile,
    ...douyinTile,
    ...restTiles,
  ]
})

function onOpenInfiniteCanvas() {
  openInfiniteCanvasHard()
}

const composerRef = ref(null)
const generating = ref(false)
const dramas = ref([])
const defaultDramaId = ref('')
const selectedChannelId = ref(STUDIO_UNIFIED_DEFAULT_CHANNEL)
const selectedModel = ref('')
const officialModels = ref([])
const officialResolutionChoices = ref(['480p', '720p', '1080p'])
const officialConfigId = ref(null)
const officialApiKeyConfigured = ref(false)
const jimengModels = ref([])
const xyqModels = ref([])
const sparkHubModels = ref([])
const sparkHubConfigId = ref(null)
const referenceVideoMultiplier = ref(0.7)
const vipReferenceVideoMultiplier = ref(1.625)
const discoverPool = ref([])
const discoverFeed = ref([])
const discoverPage = ref(0)
const discoverLoading = ref(false)
const discoverSentinel = ref(null)
const homePageEl = ref(null)
const videoEls = new Map()
const DISCOVER_PAGE_SIZE = 12
let discoverObserver = null

const playerOpen = ref(false)
const playerSrc = ref('')
const playerPoster = ref('')
const playerTitle = ref('')
const playerEl = ref(null)

const activeChannel = computed(() => getStudioUnifiedChannel(selectedChannelId.value))
const isOfficialChannel = computed(() => activeChannel.value.mode === 'official')
const isJimengChannel = computed(() => activeChannel.value.mode === 'jimeng')
const isXyqChannel = computed(() => activeChannel.value.mode === 'xyq')
const isSparkHubChannel = computed(() => activeChannel.value.mode === 'spark_hub')

const activeModelList = computed(() => {
  if (isOfficialChannel.value) return officialModels.value
  if (isJimengChannel.value) return jimengModels.value
  if (isXyqChannel.value) return xyqModels.value
  return sparkHubModels.value
})

const selectedModelMeta = computed(() =>
  activeModelList.value.find(item => item.id === selectedModel.value)
  || activeModelList.value[0]
  || null,
)

const channelRefLimits = computed(() => {
  const fromModel = selectedModelMeta.value?.ref_limits || selectedModelMeta.value?.refLimits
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
  const id = String(selectedModel.value || '')
  if (id.includes('2_5') || id.includes('2.5') || id.includes('2-5') || /seedance25/i.test(id)) {
    return { images: 30, videos: 10, audios: 10, max_total: 50 }
  }
  return { images: 9, videos: 3, audios: 3 }
})

const activeDurationMin = computed(() => {
  const n = Number(selectedModelMeta.value?.duration_min ?? selectedModelMeta.value?.durationMin)
  if (Number.isFinite(n) && n > 0) return n
  return 4
})

const activeDurationMax = computed(() => {
  const n = Number(selectedModelMeta.value?.duration_max ?? selectedModelMeta.value?.durationMax)
  if (Number.isFinite(n) && n > 0) return n
  const id = String(selectedModel.value || '')
  if (id.includes('2_5') || id.includes('2.5') || id.includes('2-5') || /seedance25/i.test(id)) return 30
  return 15
})

const sparkHubResolutions = computed(() => {
  const fromModel = selectedModelMeta.value?.resolutions
  if (Array.isArray(fromModel) && fromModel.length) return fromModel.map(String)
  return ['480p', '720p', '1080p']
})

const sparkHubDefaultResolution = computed(() =>
  String(selectedModelMeta.value?.default_resolution || '720p'),
)

const activeConfigId = computed(() => {
  if (isOfficialChannel.value) return officialConfigId.value
  if (isSparkHubChannel.value) return sparkHubConfigId.value
  return null
})

const activeCreditCostPerSecond = computed(() => {
  const meta = selectedModelMeta.value
  if (!meta) return null
  return meta.credit_cost_per_second ?? meta.credit_cost ?? null
})

const activeCreditCostPerSecondList = computed(() =>
  selectedModelMeta.value?.credit_cost_per_second_list ?? null,
)

const activeReferenceVideoMultiplier = computed(() => {
  const id = String(selectedModel.value || '')
  if (/vip/i.test(id) && !/fast/i.test(id)) return vipReferenceVideoMultiplier.value
  return referenceVideoMultiplier.value
})

function demoTitle(item, index) {
  const raw = String(item?.title || '').trim()
  if (raw && !/\.mp4$/i.test(raw) && !/^disc_/i.test(raw)) return raw
  if (item?.style) return String(item.style)
  return `精选片段 ${index + 1}`
}

function cardAspectStyle(item) {
  const ar = Number(item?.aspect_ratio)
  if (Number.isFinite(ar) && ar > 0.2 && ar < 4) return { '--ar': String(ar) }
  return { '--ar': '0.75' }
}

function onDiscoverLoaded(_id, event) {
  const video = event?.target
  if (!video) return
  try {
    if (video.currentTime < 0.05) {
      const dur = Number(video.duration)
      video.currentTime = Number.isFinite(dur) && dur > 0.5 ? Math.min(0.45, dur * 0.12) : 0.35
    }
  } catch { /* ignore seek errors */ }
}

function setVideoRef(id, el) {
  if (el) videoEls.set(id, el)
  else videoEls.delete(id)
}

function playHover(id) {
  if (playerOpen.value) return
  const el = videoEls.get(id)
  if (!el) return
  el.muted = true
  el.play?.().catch(() => {})
}

function stopHover(id) {
  const el = videoEls.get(id)
  if (!el) return
  el.pause?.()
  try { el.currentTime = Math.min(0.35, el.duration || 0.35) } catch { /* ignore */ }
}

function openPlayer(item, index = 0) {
  if (!item?.video) return
  stopHover(item.key || item.id)
  playerSrc.value = item.video
  playerPoster.value = item.cover || ''
  playerTitle.value = demoTitle(item, index)
  playerOpen.value = true
}

function closePlayer() {
  const el = playerEl.value
  el?.pause?.()
  playerOpen.value = false
  playerSrc.value = ''
  playerPoster.value = ''
  playerTitle.value = ''
}

function onPlayerKeydown(e) {
  if (e.key === 'Escape' && playerOpen.value) closePlayer()
}

function appendDiscoverPage() {
  const pool = discoverPool.value
  if (!pool.length || discoverLoading.value) return
  discoverLoading.value = true
  const page = discoverPage.value
  const start = (page * DISCOVER_PAGE_SIZE) % pool.length
  const batch = []
  for (let i = 0; i < DISCOVER_PAGE_SIZE; i++) {
    const src = pool[(start + i) % pool.length]
    batch.push({
      ...src,
      key: `${src.id}__${page}_${i}`,
    })
  }
  discoverFeed.value = [...discoverFeed.value, ...batch]
  discoverPage.value = page + 1
  discoverLoading.value = false
}

function setupDiscoverObserver() {
  discoverObserver?.disconnect?.()
  const root = homePageEl.value
  const target = discoverSentinel.value
  if (!root || !target || typeof IntersectionObserver === 'undefined') return
  discoverObserver = new IntersectionObserver((entries) => {
    if (entries.some(entry => entry.isIntersecting)) appendDiscoverPage()
  }, { root, rootMargin: '240px 0px', threshold: 0 })
  discoverObserver.observe(target)
}

function pickDefaultModel(list, preferred) {
  if (!Array.isArray(list) || !list.length) {
    selectedModel.value = ''
    return
  }
  const current = String(selectedModel.value || '')
  if (current && list.some(item => item.id === current)) return
  const preferredId = String(preferred || '')
  if (preferredId && list.some(item => item.id === preferredId)) {
    selectedModel.value = preferredId
    return
  }
  const defaultOpt = list.find(item => item.default_option)
  selectedModel.value = defaultOpt?.id || list[0].id
}

async function loadOfficialOptions() {
  try {
    const res = await videoAPI.officialOptions()
    officialConfigId.value = res?.config_id ?? null
    officialApiKeyConfigured.value = !!res?.api_key_configured || !!res?.configured
    officialResolutionChoices.value = Array.isArray(res?.resolutions) && res.resolutions.length
      ? res.resolutions.map(String)
      : ['480p', '720p', '1080p']
    officialModels.value = (res?.models || []).map(item => ({
      ...item,
      id: item.id,
      label: publicVideoModelLabel(item.id, item.label),
      credit_cost_per_second: item.credit_cost_per_second ?? item.credit_cost ?? null,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    pickDefaultModel(officialModels.value, res?.default_model)
  } catch {
    officialModels.value = []
    officialConfigId.value = null
    officialApiKeyConfigured.value = false
  }
}

async function loadJimengOptions() {
  try {
    const res = await videoAPI.jimengOptions()
    jimengModels.value = (res?.models || []).map(item => ({
      ...item,
      credit_cost_per_second: item.credit_cost_per_second ?? item.credit_cost ?? 50,
      credit_cost_per_second_list: item.credit_cost_per_second_list ?? null,
      discount_multiplier: item.discount_multiplier ?? null,
      duration_min: item.duration_min ?? item.durationMin ?? 4,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    const mult25 = Number(res?.reference_video_multiplier)
    if (Number.isFinite(mult25) && mult25 > 0) referenceVideoMultiplier.value = mult25
    const multVip = Number(res?.vip_reference_video_multiplier)
    if (Number.isFinite(multVip) && multVip > 1) vipReferenceVideoMultiplier.value = multVip
    pickDefaultModel(jimengModels.value, res?.default_model)
  } catch {
    jimengModels.value = []
  }
}

async function loadXyqOptions() {
  try {
    const res = await videoAPI.xyqOptions()
    xyqModels.value = (res?.models || []).map(item => ({
      ...item,
      credit_cost: item.credit_cost,
      credit_cost_flat: item.credit_cost_flat ?? item.credit_cost ?? 0,
      credit_cost_per_second: item.credit_cost_per_second ?? null,
      duration_min: item.duration_min ?? item.durationMin ?? 5,
      duration_max: item.duration_max ?? item.durationMax ?? 15,
      ref_limits: item.ref_limits || item.refLimits || null,
    }))
    const mult = Number(res?.reference_video_multiplier)
    if (Number.isFinite(mult) && mult > 0) referenceVideoMultiplier.value = mult
    pickDefaultModel(xyqModels.value, res?.default_model)
  } catch {
    xyqModels.value = []
  }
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
    pickDefaultModel(sparkHubModels.value, res?.default_model || 'doubao_seedance_2_fast')
  } catch {
    sparkHubModels.value = []
    sparkHubConfigId.value = null
  }
}

async function loadChannelOptions(channelId = selectedChannelId.value) {
  const ch = getStudioUnifiedChannel(channelId)
  if (ch.mode === 'official') await loadOfficialOptions()
  else if (ch.mode === 'jimeng') await loadJimengOptions()
  else if (ch.mode === 'xyq') await loadXyqOptions()
  else await loadSparkHubOptions()
}

async function loadStudioUpstreamOptions() {
  try {
    const res = await videoAPI.studioOptions()
    const nextId = String(res?.upstream_channel || STUDIO_UNIFIED_DEFAULT_CHANNEL)
    selectedChannelId.value = nextId
    selectedModel.value = ''
    await loadChannelOptions(nextId)
  } catch {
    selectedChannelId.value = STUDIO_UNIFIED_DEFAULT_CHANNEL
    await loadChannelOptions(STUDIO_UNIFIED_DEFAULT_CHANNEL)
  }
}

async function onDramaCreatedFromComposer(drama) {
  if (!drama?.id) return
  const id = String(drama.id)
  if (!dramas.value.some(d => String(d.id) === id)) {
    dramas.value = [drama, ...dramas.value]
  }
  defaultDramaId.value = id
}

async function onGenerate(payload) {
  if (generating.value) {
    toast.warning('正在提交中，请稍候')
    return
  }
  const ch = activeChannel.value
  if (ch.suspended) {
    toast.error(ch.suspendMessage || `${ch.label}已暂停新任务`)
    return
  }
  if (!selectedModel.value) {
    toast.error('请选择模型')
    return
  }

  generating.value = true
  try {
    let body = {
      ...payload,
      model: selectedModel.value,
      studio_submit_grace: true,
      submit_grace_sec: STUDIO_SUBMIT_GRACE_SEC,
    }

    if (ch.mode === 'official') {
      if (!officialConfigId.value) await loadOfficialOptions()
      if (!officialConfigId.value) {
        toast.error('视频服务尚未启用，请联系管理员')
        return
      }
      if (!officialApiKeyConfigured.value) {
        toast.error('视频服务尚未配置，请联系管理员')
        return
      }
      body = {
        ...body,
        official: true,
        config_id: officialConfigId.value,
        resolution: payload?.resolution || '480p',
      }
    } else if (ch.mode === 'jimeng') {
      if (!jimengModels.value.length) await loadJimengOptions()
      if (!jimengModels.value.length) {
        toast.error('视频服务尚未启用，请联系管理员')
        return
      }
      body = {
        ...body,
        jimeng: true,
        provider: 'jimeng_web',
      }
    } else if (ch.mode === 'xyq') {
      if (!xyqModels.value.length) await loadXyqOptions()
      if (!xyqModels.value.length) {
        toast.error('视频服务尚未启用，请联系管理员')
        return
      }
      body = {
        ...body,
        xyq: true,
        provider: 'xyq_web',
      }
    } else {
      if (!sparkHubConfigId.value) await loadSparkHubOptions()
      if (!sparkHubConfigId.value) {
        toast.error('视频服务尚未启用，请联系管理员')
        return
      }
      body = {
        ...body,
        spark_hub: true,
        config_id: sparkHubConfigId.value,
      }
    }

    const generation = await videoAPI.generate(body)
    toast.success('已提交，正在前往生成视频…')
    const q = { focus: String(generation?.id || '') }
    if (payload?.drama_id) q.drama_id = String(payload.drama_id)
    await navigateTo({ path: '/videos/studio', query: q })
  } catch (err) {
    toast.error(formatVideoGenerationError(err?.message || '生成失败'))
  } finally {
    generating.value = false
  }
}

async function loadHomeDemos() {
  try {
    const res = await fetch('/home-demos/manifest.json', { cache: 'no-cache' })
    if (!res.ok) return
    const data = await res.json()
    const list = Array.isArray(data.discover) ? data.discover : []
    // 隐藏他站宣传（LumenFlow 入门教程 / Wan3 上线广告等）
    const HIDDEN_DISCOVER_IDS = new Set([
      'disc_081f0ee90e514937b23948346f0e429e',
      'disc_2a0e7b66579d4b379945e4ece3359b91',
    ])
    discoverPool.value = list.filter((item) => {
      if (!item?.video) return false
      if (HIDDEN_DISCOVER_IDS.has(String(item.id || ''))) return false
      const title = String(item.title || '')
      if (/lumenflow/i.test(title)) return false
      if (/wan3.*demo|正式上线\s*lumenflow/i.test(title)) return false
      return true
    })
    discoverFeed.value = []
    discoverPage.value = 0
    appendDiscoverPage()
    await nextTick()
    setupDiscoverObserver()
  } catch {
    discoverPool.value = []
    discoverFeed.value = []
  }
}

async function loadHomeCampaigns() {
  try {
    const data = await homeCampaignAPI.list()
    homeCampaigns.value = Array.isArray(data?.items) ? data.items : []
  } catch {
    homeCampaigns.value = []
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onPlayerKeydown)
  void loadHomeCampaigns()
  void loadHomeDemos()
  void loadStudioUpstreamOptions()
  await loadVideoDramasLite(dramas)
  if (dramas.value.length && !defaultDramaId.value) {
    defaultDramaId.value = String(dramas.value[0].id)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onPlayerKeydown)
  discoverObserver?.disconnect?.()
  closePlayer()
})
</script>

<style scoped>
.home-page {
  /* 外层内容宽；创作框对齐即梦：约占栏宽 72%～75% */
  width: 100%;
  max-width: 1600px;
  margin: 0 auto;
  padding: 4px 48px 56px;
  display: flex;
  flex-direction: column;
  gap: 40px;
  overflow-x: hidden;
  overflow-y: auto;
  min-height: 0;
  box-sizing: border-box;
}
.home-hero {
  width: min(1120px, 74%);
  max-width: 1120px;
  margin: 0 auto;
  padding: 10px 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
}
.home-kicker {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-2);
}
.home-title {
  margin: 0 0 4px;
  font-size: clamp(26px, 3.6vw, 38px);
  font-weight: 720;
  letter-spacing: 0.01em;
  text-align: center;
  line-height: 1.2;
}
.home-composer {
  position: relative;
  width: 100%;
  isolation: isolate;
}
.home-composer-motion {
  display: none;
}
.home-composer :deep(.studio-composer) {
  position: relative;
  bottom: auto;
  z-index: 1;
  padding: 0;
  background: none;
}
.home-composer :deep(.composer-shell.card) {
  max-width: none;
  margin: 0;
  border-radius: 20px;
  border-color: color-mix(in srgb, var(--border) 80%, transparent);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
}

/* Jimeng-like flowing rim light — dark theme only */
html[data-theme="dark"] .home-composer {
  border-radius: 22px;
  padding: 1.5px;
  overflow: visible;
}
html[data-theme="dark"] .home-composer-motion {
  display: block;
  position: absolute;
  inset: 0;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}
html[data-theme="dark"] .home-composer-glow {
  position: absolute;
  display: block;
  border-radius: 50%;
  filter: blur(28px);
  opacity: 0.7;
  will-change: transform, opacity;
}
html[data-theme="dark"] .home-composer-glow--a {
  width: 58%;
  height: 140%;
  left: -12%;
  top: -30%;
  background: radial-gradient(circle, rgba(34, 211, 238, 0.55) 0%, rgba(34, 211, 238, 0) 68%);
  animation: home-composer-flow-a 9s ease-in-out infinite;
}
html[data-theme="dark"] .home-composer-glow--b {
  width: 52%;
  height: 130%;
  right: -10%;
  top: -20%;
  background: radial-gradient(circle, rgba(76, 157, 255, 0.5) 0%, rgba(76, 157, 255, 0) 70%);
  animation: home-composer-flow-b 11s ease-in-out infinite;
}
html[data-theme="dark"] .home-composer-glow--c {
  width: 46%;
  height: 120%;
  left: 28%;
  bottom: -40%;
  background: radial-gradient(circle, rgba(155, 123, 255, 0.42) 0%, rgba(255, 119, 43, 0.18) 42%, transparent 72%);
  animation: home-composer-flow-c 13s ease-in-out infinite;
}
html[data-theme="dark"] .home-composer-rim {
  position: absolute;
  inset: -35%;
  display: block;
  background: conic-gradient(
    from 0deg,
    rgba(34, 211, 238, 0.95),
    rgba(76, 157, 255, 0.15) 50deg,
    rgba(155, 123, 255, 0.85) 110deg,
    rgba(255, 255, 255, 0.35) 160deg,
    rgba(34, 211, 238, 0.1) 210deg,
    rgba(76, 157, 255, 0.9) 270deg,
    rgba(255, 119, 43, 0.55) 320deg,
    rgba(34, 211, 238, 0.95)
  );
  animation: home-composer-rim-spin 8s linear infinite;
  opacity: 0.85;
  filter: blur(6px);
}
html[data-theme="dark"] .home-composer :deep(.composer-shell.card) {
  border-color: rgba(255, 255, 255, 0.05);
  /* Slight translucency so soft glow washes the surface like Jimeng */
  background: rgba(17, 17, 17, 0.88);
  backdrop-filter: blur(18px);
  box-shadow:
    0 18px 48px rgba(0, 0, 0, 0.32),
    0 0 28px rgba(76, 157, 255, 0.08),
    inset 0 0 0 1px rgba(255, 255, 255, 0.04);
}

@keyframes home-composer-rim-spin {
  to { transform: rotate(360deg); }
}
@keyframes home-composer-flow-a {
  0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.55; }
  50% { transform: translate(18%, 12%) scale(1.12); opacity: 0.85; }
}
@keyframes home-composer-flow-b {
  0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.5; }
  50% { transform: translate(-16%, 10%) scale(1.08); opacity: 0.8; }
}
@keyframes home-composer-flow-c {
  0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.45; }
  50% { transform: translate(10%, -14%) scale(1.15); opacity: 0.75; }
}

@media (prefers-reduced-motion: reduce) {
  html[data-theme="dark"] .home-composer-glow,
  html[data-theme="dark"] .home-composer-rim {
    animation: none;
  }
  html[data-theme="dark"] .home-composer-rim {
    opacity: 0.45;
  }
}
.home-composer :deep(.composer-toolbar) {
  flex-wrap: nowrap;
  align-items: flex-end;
}
.home-composer :deep(.composer-options) {
  flex: 1 1 auto;
  min-width: 0;
}
.home-composer :deep(.composer-submit) {
  flex: 0 0 auto;
  width: auto;
  align-self: flex-end;
}
.home-section {
  width: 100%;
  padding: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.home-tools {
  /* 与下方「发现更多」同宽：占满 home-page 内容栏 */
  width: 100%;
  max-width: none;
  margin: 0;
}
.home-tool-grid {
  display: grid;
  /* 9 块：上行 5、下行 4 */
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.home-tool-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  min-height: 118px;
  padding: 14px 12px 12px;
  border-radius: 16px;
  text-align: left;
  text-decoration: none;
  color: inherit;
  cursor: pointer;
  font: inherit;
  border: 1px solid color-mix(in srgb, var(--border) 85%, transparent);
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--tile-accent, var(--accent)) 12%, var(--bg-1)) 0%, var(--bg-1) 72%);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
.home-tool-tile:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--tile-accent, var(--accent)) 45%, var(--border));
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);
}
.home-tool-tile-mark {
  width: 22px;
  height: 5px;
  border-radius: 999px;
  background: var(--tile-accent, var(--accent));
  opacity: 0.9;
  flex: 0 0 auto;
}
.home-tool-tile-label {
  font-size: clamp(12px, 0.95vw, 15px);
  font-weight: 680;
  letter-spacing: 0.01em;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.home-tool-tile-desc {
  font-size: clamp(11px, 0.78vw, 12.5px);
  line-height: 1.45;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}
.section-title { margin: 0; font-size: 22px; font-weight: 700; }
.section-desc { margin: 4px 0 0; color: var(--text-2); font-size: 13px; }

.home-news {
  display: flex;
  align-items: center;
  gap: 22px;
  min-height: 28px;
}
.home-news h2 {
  margin: 0;
  flex: none;
  font-size: 13px;
  font-weight: 650;
  color: var(--text-2);
}
.home-news-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 26px;
  min-width: 0;
}
.home-news-list a {
  color: var(--text-1);
  text-decoration: none;
  font-size: 14px;
  font-weight: 650;
  line-height: 1.4;
}
.home-news-list a:hover {
  color: #e25b2a;
}

.discover-waterfall {
  column-count: 5;
  column-gap: 14px;
  width: 100%;
}
.discover-card {
  break-inside: avoid;
  margin: 0 0 14px;
  cursor: pointer;
  min-width: 0;
}
.discover-media {
  position: relative;
  aspect-ratio: var(--ar, 0.75);
  border-radius: 16px;
  overflow: hidden;
  background: #0b0c10;
  border: 1px solid var(--border);
}
.discover-cover,
.discover-media video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  background: #111;
  pointer-events: none;
}
.discover-media video {
  opacity: 0;
  transition: opacity 0.18s ease;
}
.discover-card:hover .discover-media video {
  opacity: 1;
}
.discover-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 42%, rgba(0, 0, 0, 0.78) 100%);
  pointer-events: none;
}
.discover-tag {
  position: absolute;
  top: 10px;
  right: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  z-index: 1;
  max-width: 46%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.discover-play {
  position: absolute;
  left: 50%;
  top: 46%;
  transform: translate(-50%, -50%);
  width: 42px;
  height: 42px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 14px;
  z-index: 1;
  opacity: 0.92;
  transition: transform 0.15s ease, background 0.15s ease;
}
.discover-card:hover .discover-play {
  transform: translate(-50%, -50%) scale(1.06);
  background: rgba(0, 0, 0, 0.7);
}
.discover-title {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 11px;
  z-index: 1;
  margin: 0;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.3;
  color: #fff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: calc(100% - 24px);
}
.discover-sentinel {
  min-height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-2);
  font-size: 12px;
}
.discover-loading { opacity: 0.8; }

.home-player-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(0, 0, 0, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
}
.home-player-panel {
  position: relative;
  width: min(920px, 100%);
  max-height: min(88vh, 920px);
  background: #111;
  border: 1px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
}
.home-player-close {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 2;
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.home-player-video {
  width: 100%;
  max-height: min(78vh, 820px);
  background: #000;
  display: block;
  outline: none;
}
.home-player-caption {
  margin: 0;
  padding: 12px 16px;
  font-size: 14px;
  color: var(--text-1);
}

@media (max-width: 1400px) {
  .discover-waterfall { column-count: 4; }
}
@media (max-width: 1100px) {
  .home-page { padding-left: 32px; padding-right: 32px; }
  .discover-waterfall { column-count: 3; }
  .home-tool-tile { min-height: 108px; padding: 12px 10px 10px; }
  .home-tool-tile-desc { -webkit-line-clamp: 2; }
}
@media (max-width: 860px) {
  .discover-waterfall { column-count: 2; }
  /* 窄屏仍保持一行，横向滑动 */
  .home-tool-grid {
    display: flex;
    gap: 10px;
    overflow-x: auto;
    padding-bottom: 4px;
    scrollbar-width: thin;
  }
  .home-tool-tile {
    flex: 0 0 clamp(132px, 28vw, 168px);
    min-height: 112px;
  }
}
@media (max-width: 720px) {
  .home-page { padding: 0 12px 36px; gap: 28px; }
  .home-news { gap: 8px 14px; }
  .discover-waterfall { column-count: 2; column-gap: 10px; }
  .discover-card { margin-bottom: 10px; }
  .home-composer :deep(.composer-toolbar) {
    flex-wrap: wrap;
  }
}
</style>
