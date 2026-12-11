<template>
  <div class="page remake-page">
    <header class="remake-hero">
      <h1 class="remake-title">一键复刻视频</h1>
      <p class="dim remake-sub">创意参考，爆款视频即刻成片</p>
      <div class="remake-steps">
        <span>添加链接/视频</span>
        <span class="remake-step-arrow">→</span>
        <span>上传参考图</span>
        <span class="remake-step-arrow">→</span>
        <span>一键成片</span>
      </div>
      <div v-if="coursePackBanner" class="remake-pack-banner">
        <strong>{{ coursePackBanner.title }}</strong>
        <span class="dim">{{ coursePackBanner.summary }}</span>
        <span class="remake-pack-tip">原片、参考图、说明已自动填好，确认后点「一键生成」即可</span>
        <div v-if="coursePackBanner.douyin" class="remake-pack-link-row">
          <code class="remake-pack-link">{{ coursePackBanner.douyin }}</code>
          <button type="button" class="btn btn-sm" @click="copyPackDouyin">复制抖音原链</button>
        </div>
      </div>
    </header>

    <!-- 中央大输入区（参考蝉镜中间区域） -->
    <section class="remake-composer" :class="{ ready: !!prepared }">
      <div class="remake-tabs">
        <button
          type="button"
          class="remake-tab"
          :class="{ active: inputMode === 'link' }"
          :disabled="busy"
          @click="inputMode = 'link'"
        >
          抖音链接
        </button>
        <button
          type="button"
          class="remake-tab"
          :class="{ active: inputMode === 'upload' }"
          :disabled="busy"
          @click="inputMode = 'upload'"
        >
          上传视频
        </button>
        <button
          type="button"
          class="remake-tab"
          :class="{ active: inputMode === 'long' }"
          :disabled="busy"
          @click="inputMode = 'long'"
        >
          长视频复刻
        </button>
      </div>

      <div v-if="inputMode === 'link'" class="remake-input-row">
        <textarea
          v-model="shareText"
          class="remake-main-input"
          rows="3"
          placeholder="粘贴抖音分享链接或口令，一键复刻爆款"
          :disabled="busy"
          @keydown.meta.enter="onPrepare"
          @keydown.ctrl.enter="onPrepare"
        />
      </div>
      <div v-else-if="inputMode === 'long'" class="remake-long-pane">
        <textarea
          v-model="longShareText"
          class="remake-main-input"
          rows="3"
          placeholder="粘贴抖音分享链接或口令，将解析下载后进入长视频转绘"
          :disabled="busy"
          @keydown.meta.enter="onLongPrepareLink"
          @keydown.ctrl.enter="onLongPrepareLink"
        />
        <p class="dim remake-or">或上传本地成片（≤5分钟）</p>
        <div class="remake-upload-zone" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="onDropVideo">
          <input ref="videoFileInput" type="file" accept="video/*" hidden :disabled="busy" @change="onVideoFilePick" />
          <button type="button" class="remake-upload-hit" :disabled="busy" @click="videoFileInput?.click()">
            <span class="remake-upload-plus">+</span>
            <span>{{ longUploading ? '处理中…' : '点击或拖拽上传长视频（≤5分钟）' }}</span>
          </button>
        </div>
        <p class="dim remake-long-hint">
          长视频走分镜分析转绘：切镜与台词 → 角色/场景资产 → 分段重画 → 拼接。支持抖音链接（第三方无水印解析）或本地上传。
        </p>
      </div>
      <div v-else class="remake-upload-zone" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false" @drop.prevent="onDropVideo">
        <input ref="videoFileInput" type="file" accept="video/*" hidden :disabled="busy" @change="onVideoFilePick" />
        <button type="button" class="remake-upload-hit" :disabled="busy" @click="videoFileInput?.click()">
          <span class="remake-upload-plus">+</span>
          <span>{{ uploadingVideo ? '上传中…' : '点击或拖拽上传视频' }}</span>
        </button>
      </div>

      <div class="remake-composer-foot">
        <p v-if="prepareError" class="remake-error">{{ prepareError }}</p>
        <button
          v-if="inputMode === 'link'"
          type="button"
          class="btn btn-primary remake-cta"
          :disabled="busy || !shareText.trim()"
          @click="onPrepare"
        >
          {{ preparing ? '处理中…' : '立即复刻' }}
        </button>
        <button
          v-if="inputMode === 'long'"
          type="button"
          class="btn btn-primary remake-cta"
          :disabled="busy || !longShareText.trim()"
          @click="onLongPrepareLink"
        >
          {{ longUploading ? '解析中…' : '用链接开始' }}
        </button>
        <NuxtLink v-if="inputMode === 'long'" to="/videos/repaint" class="btn remake-long-list">我的长视频任务</NuxtLink>
      </div>
    </section>

    <!-- 已就绪：角色 + 生成 -->
    <section v-if="prepared && inputMode !== 'long'" class="remake-ready card">
      <div class="remake-ready-grid">
        <video
          class="remake-preview-video"
          :src="mediaSrc(prepared.source_url)"
          controls
          playsinline
          preload="metadata"
        />
        <div class="remake-ready-side">
          <p class="remake-ready-title">{{ prepared.title || '视频' }}</p>
          <p class="dim">
            原片 {{ formatDuration(prepared.duration_sec) }}
            <template v-if="clipDurationSec && clipDurationSec < prepared.duration_sec">
              · 将生成前 {{ formatDuration(clipDurationSec) }}
            </template>
          </p>
          <p v-if="prepared.mode_hint" class="dim remake-trim-hint">{{ prepared.mode_hint }}</p>
          <div
            v-if="preparedPipeline === 'mid_ref'"
            class="remake-long-redirect remake-mid-hint"
          >
            <p>
              原片约 {{ formatDuration(prepared.duration_sec) }} → 按
              <strong>30 秒</strong>档位用 <strong>S 2.5 Flash</strong> 挂参直出
              （可略加快语速、轻度压缩冗余；
              <template v-if="Number(prepared.duration_sec) > 30">参考视频裁到前 30 秒；</template>
              无需网页分段）。若要更完整分段拼片，可改用长视频复刻。
            </p>
            <button type="button" class="btn btn-sm" :disabled="busy" @click="switchToLongFromPrepared">
              改用长视频复刻
            </button>
          </div>
          <div
            v-else-if="preparedPipeline === 'long_prompt'"
            class="remake-long-redirect"
          >
            <p>
              原片约 {{ formatDuration(prepared.duration_sec) }}，超过约 35 秒，挂参无法一次出完整片。
              请改用「长视频复刻」（切镜分析 → 反推提示词 → 分段生成 → 拼接）。
            </p>
            <button type="button" class="btn btn-sm" :disabled="busy" @click="switchToLongFromPrepared">
              改用长视频复刻出完整片
            </button>
          </div>

          <p class="remake-label">参考图 <span class="dim remake-label-hint">可多张：人物、产品、道具…</span></p>
          <div class="remake-chars">
            <div v-for="(img, i) in characterImages" :key="img.path" class="remake-char-wrap">
              <label class="remake-char">
                <img :src="mediaSrc(img.path)" :alt="img.label || `图${i + 1}`" />
                <span class="remake-char-badge">图{{ i + 1 }}</span>
                <button type="button" class="remake-char-remove" :disabled="busy" @click.stop="removeChar(i)">×</button>
              </label>
              <input
                v-model="img.label"
                class="remake-char-label"
                type="text"
                maxlength="40"
                :placeholder="`图${i + 1} 是什么（可选）`"
                :disabled="busy"
              />
            </div>
            <label v-if="characterImages.length < maxImages" class="remake-char remake-char-add">
              <input type="file" accept="image/*" multiple hidden :disabled="busy" @change="onCharPick" />
              <span>{{ uploadingChars ? '…' : '+' }}</span>
            </label>
          </div>

          <p class="remake-label">补充说明 <span class="dim remake-label-hint">可选</span></p>
          <textarea
            v-model="userNote"
            class="remake-note"
            rows="4"
            maxlength="800"
            :disabled="busy"
            placeholder="例如：&#10;图1 替换视频里的女主&#10;图2 替换手中的产品&#10;台词改成：今天给大家介绍这款面霜…"
          />

          <div class="remake-options">
            <p class="remake-label">
              出片确认
              <span class="dim remake-label-hint">
                跟随统一视频通道 ·
                固定 S 2.5 Flash · 480p
                · 480p
              </span>
            </p>
            <p v-if="upstreamChannelLabel" class="dim remake-options-channel">当前通道：{{ upstreamChannelLabel }}</p>
            <div class="remake-options-row">
              <label class="remake-options-field">
                <span>模型</span>
                <select v-model="selectedModel" :disabled="busy || !modelOptions.length">
                  <option v-for="m in modelOptions" :key="m.id" :value="m.id">
                    {{ m.label }}{{ m.id === defaultModel ? '（默认）' : '' }}
                  </option>
                </select>
              </label>
              <label class="remake-options-field">
                <span>分辨率</span>
                <select v-model="selectedResolution" :disabled="busy || !resolutionOptions.length">
                  <option v-for="r in resolutionOptions" :key="r" :value="r">
                    {{ r }}{{ r === defaultResolution ? '（默认）' : '' }}
                  </option>
                </select>
              </label>
            </div>
          </div>

          <div class="remake-actions">
            <button
              type="button"
              class="btn btn-primary"
              :disabled="!characterImages.length || busy"
              @click="onGenerate"
            >
              {{ generating ? '生成中…' : `确认生成 · ${selectedModelLabel} · ${selectedResolution}` }}
            </button>
            <button type="button" class="btn" :disabled="busy" @click="resetPrepared">重选视频</button>
          </div>
          <p v-if="generateError" class="remake-error">{{ generateError }}</p>
        </div>
      </div>

      <div v-if="task" class="remake-result">
        <p v-if="task.status === 'pending' || task.status === 'processing'" class="dim">正在生成，请稍候…</p>
        <p v-else-if="task.status === 'failed'" class="remake-error">{{ task.error_msg || '生成失败' }}</p>
        <template v-else-if="task.status === 'completed' && resultVideoUrl">
          <div class="remake-compare">
            <div class="remake-compare-col">
              <span class="remake-compare-label">原片</span>
              <video
                class="remake-result-video"
                :src="mediaSrc(prepared.source_url || currentSegment()?.url)"
                controls
                playsinline
                preload="metadata"
              />
            </div>
            <div class="remake-compare-col">
              <span class="remake-compare-label">成片</span>
              <video class="remake-result-video" :src="resultVideoUrl" controls playsinline autoplay />
            </div>
          </div>
          <div class="remake-actions">
            <a class="btn btn-primary" :href="resultVideoUrl" download target="_blank" rel="noopener">下载成片</a>
            <button type="button" class="btn" @click="resetAll">再复刻一条</button>
          </div>
        </template>
      </div>
    </section>

    <!-- 作品流：默认全站（含我的），可切「我的」 -->
    <section class="remake-feed">
      <div class="remake-feed-head">
        <h2>复刻作品</h2>
        <div class="remake-feed-tabs" role="tablist">
          <button
            type="button"
            class="remake-feed-tab"
            :class="{ active: feedScope === 'all' }"
            @click="setFeedScope('all')"
          >
            全站
          </button>
          <button
            type="button"
            class="remake-feed-tab"
            :class="{ active: feedScope === 'mine' }"
            @click="setFeedScope('mine')"
          >
            我的
          </button>
        </div>
      </div>
      <div v-if="feedLoading && !feedItems.length" class="dim remake-feed-empty">加载中…</div>
      <div v-else-if="!feedItems.length" class="dim remake-feed-empty">
        {{ feedScope === 'mine' ? '还没有你的复刻视频' : '暂无作品，来做第一条吧' }}
      </div>
      <div v-else class="remake-feed-grid">
        <article
          v-for="item in feedItems"
          :key="item.id"
          class="remake-feed-card"
          :class="feedStatusClass(item.status)"
        >
          <div class="remake-feed-compare">
            <button
              type="button"
              class="remake-feed-pane"
              :disabled="!feedSourceSrc(item)"
              :title="feedSourceSrc(item) ? '点击放大原片' : ''"
              @click="openFeedPreview(item, 'source')"
            >
              <span class="remake-feed-pane-label">原片</span>
              <video
                v-if="feedSourceSrc(item)"
                :src="feedSourceSrc(item)"
                playsinline
                muted
                preload="metadata"
              />
              <div v-else class="remake-feed-placeholder">
                <span>无原片</span>
              </div>
              <span v-if="feedSourceSrc(item)" class="remake-feed-zoom">放大</span>
            </button>
            <button
              type="button"
              class="remake-feed-pane"
              :disabled="!(item.status === 'completed' && feedVideoSrc(item))"
              :title="item.status === 'completed' && feedVideoSrc(item) ? '点击放大成片' : ''"
              @click="openFeedPreview(item, 'result')"
            >
              <span class="remake-feed-pane-label">成片</span>
              <video
                v-if="item.status === 'completed' && feedVideoSrc(item)"
                :src="feedVideoSrc(item)"
                playsinline
                muted
                preload="metadata"
              />
              <div v-else class="remake-feed-placeholder">
                <span>{{ feedStatusLabel(item.status) }}</span>
              </div>
              <span class="remake-feed-badge">{{ feedStatusLabel(item.status) }}</span>
              <span
                v-if="item.status === 'completed' && feedVideoSrc(item)"
                class="remake-feed-zoom"
              >放大</span>
            </button>
          </div>
          <div class="remake-feed-meta">
            <strong>{{ item.operator_name || '用户' }}</strong>
            <em v-if="item.duration_sec">{{ formatDuration(item.duration_sec) }}</em>
          </div>
        </article>
      </div>
    </section>

    <!-- 点击放大预览 -->
    <Teleport to="body">
      <div
        v-if="feedPreview.open"
        class="remake-lightbox"
        role="dialog"
        aria-modal="true"
        @click.self="closeFeedPreview"
        @keydown.esc.prevent="closeFeedPreview"
      >
        <div class="remake-lightbox-panel">
          <header class="remake-lightbox-head">
            <div class="remake-lightbox-tabs">
              <button
                type="button"
                class="remake-lightbox-tab"
                :class="{ active: feedPreview.side === 'source' }"
                :disabled="!feedPreview.source"
                @click="feedPreview.side = 'source'"
              >
                原片
              </button>
              <button
                type="button"
                class="remake-lightbox-tab"
                :class="{ active: feedPreview.side === 'result' }"
                :disabled="!feedPreview.result"
                @click="feedPreview.side = 'result'"
              >
                成片
              </button>
            </div>
            <button type="button" class="btn remake-lightbox-close" @click="closeFeedPreview">关闭</button>
          </header>
          <div class="remake-lightbox-body">
            <video
              v-if="feedPreviewActiveSrc"
              :key="feedPreviewActiveSrc"
              class="remake-lightbox-video"
              :src="feedPreviewActiveSrc"
              controls
              playsinline
              autoplay
            />
            <p v-else class="dim">暂无可播视频</p>
          </div>
          <p v-if="feedPreview.name" class="remake-lightbox-meta dim">
            {{ feedPreview.name }}
            <template v-if="feedPreview.duration"> · {{ formatDuration(feedPreview.duration) }}</template>
          </p>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { viralRemakeAPI, uploadAPI, videoAPI, repaintAPI } from '~/composables/useApi'
import { toast } from 'vue-sonner'

const route = useRoute()
const router = useRouter()
const inputMode = ref('link')
const shareText = ref('')
const longShareText = ref('')
const preparing = ref(false)
const prepareError = ref('')
const prepared = ref(null)
const selectedSegmentIndex = ref(0)
const characterImages = ref([])
const userNote = ref('')
const maxImages = 9
const uploadingChars = ref(false)
const uploadingVideo = ref(false)
const longUploading = ref(false)
const generating = ref(false)
const generateError = ref('')
const task = ref(null)
const modelOptions = ref([])
const resolutionsByModel = ref({})
const defaultModel = ref('')
const defaultResolution = ref('480p')
const selectedModel = ref('')
const selectedResolution = ref('480p')
const upstreamChannelLabel = ref('')
const resolutionOptions = computed(() => {
  const map = resolutionsByModel.value || {}
  const list = map[selectedModel.value] || map[defaultModel.value] || ['480p', '720p']
  return Array.isArray(list) && list.length ? list : ['480p']
})
const selectedModelLabel = computed(() => {
  const hit = modelOptions.value.find((m) => m.id === selectedModel.value)
  return hit?.label || 'S 2.0 Fast'
})
const preparedPipeline = computed(() => {
  const p = String(prepared.value?.pipeline || '').trim()
  if (p === 'mid_ref' || p === 'long_prompt' || p === 'short_ref') return p
  const dur = Number(prepared.value?.duration_sec) || 0
  if (dur > 35.05) return 'long_prompt'
  if (dur > 15.05) return 'mid_ref'
  return 'mid_ref'
})
function pickDefaultModelForPipeline(pipeline) {
  const list = modelOptions.value || []
  if (pipeline === 'mid_ref') {
    const flash = list.find((m) => /flash/i.test(m.label) || /flash/i.test(m.id))
    if (flash) return flash.id
    const v25 = list.find((m) => /2\.5/.test(m.label) || /2[_./]?5/.test(m.id))
    if (v25) return v25.id
  }
  return defaultModel.value || list[0]?.id || ''
}
watch(selectedModel, () => {
  const allowed = resolutionOptions.value
  if (!allowed.includes(selectedResolution.value)) {
    selectedResolution.value = allowed.includes(defaultResolution.value)
      ? defaultResolution.value
      : (allowed[0] || '480p')
  }
})
const dragging = ref(false)
const videoFileInput = ref(null)
const feedScope = ref('all')
const feedItems = ref([])
const feedLoading = ref(false)
const coursePackBanner = ref(null)
const feedPreview = ref({
  open: false,
  side: 'result',
  source: '',
  result: '',
  name: '',
  duration: 0,
})
const feedPreviewActiveSrc = computed(() => {
  const p = feedPreview.value
  if (!p.open) return ''
  if (p.side === 'source') return p.source || p.result || ''
  return p.result || p.source || ''
})
let pollTimer = null
let feedTimer = null
let pollActive = false
let previewKeyHandler = null

const busy = computed(() => preparing.value || uploadingChars.value || uploadingVideo.value || generating.value || longUploading.value)
const resultVideoUrl = computed(() => {
  const t = task.value
  if (!t) return ''
  return mediaSrc(t.display_video_url || t.local_path || t.video_url || '')
})
const clipDurationSec = computed(() => {
  const seg = currentSegment()
  const raw = Number(seg?.duration_sec) || 0
  return raw > 0 ? Math.round(raw) : 0
})

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return m > 0 ? `${m}分${r}秒` : `${s}秒`
}

function mediaSrc(pathOrUrl) {
  const raw = String(pathOrUrl || '')
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  if (raw.startsWith('/')) return raw
  return `/${raw}`
}

function extractUrl(text) {
  const raw = String(text || '').trim()
  const m = raw.match(/https?:\/\/[^\s]+/i)
  return (m?.[0] || raw).replace(/[，。；;\s]+$/g, '')
}

function normalizePath(p) {
  return String(p || '').replace(/^\/+/, '')
}

function currentSegment() {
  const segs = prepared.value?.segments || []
  if (!segs.length) return null
  return segs.find(s => s.index === selectedSegmentIndex.value) || segs[0]
}

function stopPoll() {
  pollActive = false
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

function stopFeedPoll() {
  if (feedTimer) {
    clearTimeout(feedTimer)
    feedTimer = null
  }
}

function feedVideoSrc(item) {
  return mediaSrc(item?.video_url || '')
}

function feedSourceSrc(item) {
  return mediaSrc(item?.source_url || '')
}

function feedStatusLabel(status) {
  const s = String(status || '')
  if (s === 'completed') return '已完成'
  if (s === 'failed' || s === 'cancelled' || s === 'canceled') return '失败'
  return '生成中'
}

function feedStatusClass(status) {
  const s = String(status || '')
  if (s === 'completed') return 'is-done'
  if (s === 'failed' || s === 'cancelled' || s === 'canceled') return 'is-fail'
  return 'is-busy'
}

function openFeedPreview(item, side = 'result') {
  const source = feedSourceSrc(item)
  const result = item?.status === 'completed' ? feedVideoSrc(item) : ''
  if (side === 'source' && !source) return
  if (side === 'result' && !result) return
  feedPreview.value = {
    open: true,
    side: side === 'source' ? 'source' : 'result',
    source,
    result,
    name: String(item?.operator_name || '用户'),
    duration: Number(item?.duration_sec) || 0,
  }
  if (typeof document !== 'undefined') {
    document.body.style.overflow = 'hidden'
    previewKeyHandler = (e) => {
      if (e.key === 'Escape') closeFeedPreview()
    }
    window.addEventListener('keydown', previewKeyHandler)
  }
}

function closeFeedPreview() {
  feedPreview.value = {
    open: false,
    side: 'result',
    source: '',
    result: '',
    name: '',
    duration: 0,
  }
  if (typeof document !== 'undefined') {
    document.body.style.overflow = ''
    if (previewKeyHandler) {
      window.removeEventListener('keydown', previewKeyHandler)
      previewKeyHandler = null
    }
  }
}

function scheduleFeedRefresh() {
  stopFeedPoll()
  const hasBusy = feedItems.value.some(item => {
    const s = String(item?.status || '')
    return s === 'pending' || s === 'processing'
  })
  const delay = hasBusy || generating.value ? 4000 : 20000
  feedTimer = setTimeout(() => { void loadFeed({ soft: true }) }, delay)
}

async function loadFeed(opts = {}) {
  if (!opts.soft) feedLoading.value = true
  try {
    const res = await viralRemakeAPI.feed({ scope: feedScope.value, limit: 24, offset: 0 })
    const data = res?.data || res || {}
    feedItems.value = Array.isArray(data.items) ? data.items : []
  } catch {
    if (!opts.soft) feedItems.value = []
  } finally {
    feedLoading.value = false
    scheduleFeedRefresh()
  }
}

function setFeedScope(scope) {
  if (feedScope.value === scope) return
  feedScope.value = scope === 'mine' ? 'mine' : 'all'
  void loadFeed()
}

async function applyPrepared(data, opts = {}) {
  if (!data?.source_path && !data?.segments?.length) {
    throw new Error('处理失败，请重试')
  }
  prepared.value = data
  selectedSegmentIndex.value = 0
  const pipeline = String(data?.pipeline || '').trim()
    || (Number(data?.duration_sec) > 35.05 ? 'long_prompt'
      : Number(data?.duration_sec) > 30.05 ? 'long_prompt' : 'mid_ref')
  const midModel = pickDefaultModelForPipeline(pipeline)
  if (midModel) {
    selectedModel.value = midModel
    const allowed = resolutionOptions.value
    if (!allowed.includes(selectedResolution.value)) {
      selectedResolution.value = allowed.includes(defaultResolution.value)
        ? defaultResolution.value
        : (allowed[0] || '480p')
    }
  }
  if (!opts.keepAssets) {
    characterImages.value = []
    userNote.value = ''
    coursePackBanner.value = null
  }
  task.value = null
  generateError.value = ''
  if (!opts.silent) toast.success(opts.toast || '已就绪，请上传参考图')
}

/** 训练营练习包：原片 + 参考图 + 说明一键预填 */
async function loadCoursePack(packId) {
  const id = String(packId || '').trim()
  if (!id) return
  preparing.value = true
  prepareError.value = ''
  try {
    const packRes = await viralRemakeAPI.coursePack(id)
    const pack = packRes?.data || packRes
    if (!pack?.source_path) throw new Error('练习包不存在')
    const prep = await viralRemakeAPI.prepare({
      video_path: normalizePath(pack.source_path),
      title: pack.title || '课程练习',
    })
    await applyPrepared(prep?.data || prep, {
      keepAssets: true,
      silent: true,
      toast: '练习包已就绪',
    })
    characterImages.value = (Array.isArray(pack.images) ? pack.images : []).map((img, i) => ({
      path: normalizePath(img.path),
      label: String(img.label || `参考图${i + 1}`),
    }))
    userNote.value = String(pack.user_note || '')
    coursePackBanner.value = {
      title: pack.title || '课程练习',
      summary: pack.summary || '',
      demo: pack.demo_result_path || '',
      douyin: String(pack.douyin_url || '').trim(),
    }
    toast.success('练习素材已自动填好，确认后即可生成')
    // 清掉 query，避免刷新重复加载；保留路径
    if (route.query.pack) {
      const q = { ...route.query }
      delete q.pack
      router.replace({ path: route.path, query: q })
    }
  } catch (e) {
    prepareError.value = e?.message || '练习包加载失败'
    toast.error(prepareError.value)
  } finally {
    preparing.value = false
  }
}

async function onPrepare() {
  prepareError.value = ''
  const url = extractUrl(shareText.value)
  if (!url) {
    prepareError.value = '请粘贴有效链接'
    return
  }
  preparing.value = true
  try {
    const res = await viralRemakeAPI.prepare({ url })
    await applyPrepared(res?.data || res)
  } catch (e) {
    prepareError.value = e?.message || '处理失败'
    toast.error(prepareError.value)
  } finally {
    preparing.value = false
  }
}

async function prepareUploadedFile(file) {
  if (!file) return
  uploadingVideo.value = true
  prepareError.value = ''
  try {
    const res = await uploadAPI.video(file)
    const path = normalizePath(res?.path || res?.url || '')
    if (!path) throw new Error('上传失败')
    preparing.value = true
    const prep = await viralRemakeAPI.prepare({
      video_path: path.startsWith('static/') ? path : `static/${path}`,
      title: file.name?.replace(/\.[^.]+$/, '') || '本地视频',
    })
    await applyPrepared(prep?.data || prep)
  } catch (e) {
    prepareError.value = e?.message || '上传失败'
    toast.error(prepareError.value)
  } finally {
    uploadingVideo.value = false
    preparing.value = false
    dragging.value = false
  }
}

async function onLongPrepareLink() {
  prepareError.value = ''
  const url = extractUrl(longShareText.value)
  if (!url) {
    prepareError.value = '请粘贴有效抖音链接'
    return
  }
  longUploading.value = true
  try {
    const job = await repaintAPI.createFromUrl(url, '长视频复刻')
    toast.success('已从抖音链接创建长视频任务')
    await router.push(`/videos/repaint/${job.id}`)
  } catch (e) {
    prepareError.value = e?.message || '解析抖音链接失败'
    toast.error(prepareError.value)
  } finally {
    longUploading.value = false
  }
}

/** 一键复刻里已下载的长片 → 转长视频复刻，避免只出前 15 秒 */
async function switchToLongFromPrepared() {
  const src = String(prepared.value?.source_path || '').replace(/^\/+/, '')
  if (!src.startsWith('static/')) {
    toast.error('原片路径无效，请改用上方「长视频复刻」重新粘贴链接')
    inputMode.value = 'long'
    return
  }
  longUploading.value = true
  prepareError.value = ''
  try {
    const job = await repaintAPI.createFromPath(src, prepared.value?.title || '长视频复刻')
    const id = job?.id || job?.data?.id
    if (!id) throw new Error('创建长视频任务失败')
    toast.success('已转入长视频复刻，可出完整时长')
    await router.push(`/videos/repaint/${id}`)
  } catch (e) {
    prepareError.value = e?.message || '转入长视频复刻失败'
    toast.error(prepareError.value)
  } finally {
    longUploading.value = false
  }
}

async function startLongRepaint(file) {
  if (!file || longUploading.value) return
  longUploading.value = true
  prepareError.value = ''
  try {
    const title = file.name?.replace(/\.[^.]+$/, '') || '长视频复刻'
    const job = await repaintAPI.create(file, title)
    toast.success('长视频任务已创建，进入转绘流程')
    await router.push(`/videos/repaint/${job.id}`)
  } catch (e) {
    prepareError.value = e?.message || '长视频上传失败'
    toast.error(prepareError.value)
  } finally {
    longUploading.value = false
    dragging.value = false
  }
}

function onVideoFilePick(e) {
  const file = e.target?.files?.[0]
  e.target.value = ''
  if (inputMode.value === 'long') void startLongRepaint(file)
  else void prepareUploadedFile(file)
}

function onDropVideo(e) {
  dragging.value = false
  const file = e.dataTransfer?.files?.[0]
  if (!file || !file.type.startsWith('video/')) return
  if (inputMode.value === 'long') void startLongRepaint(file)
  else void prepareUploadedFile(file)
}

async function onCharPick(e) {
  const files = Array.from(e.target?.files || [])
  e.target.value = ''
  if (!files.length) return
  const remain = maxImages - characterImages.value.length
  if (remain <= 0) {
    toast.warning(`最多上传 ${maxImages} 张参考图`)
    return
  }
  const picked = files.slice(0, remain)
  uploadingChars.value = true
  try {
    for (const file of picked) {
      const res = await uploadAPI.image(file)
      const path = normalizePath(res?.path || res?.url || '')
      if (!path) continue
      characterImages.value.push({
        path: path.startsWith('static/') ? path : path,
        label: '',
      })
    }
    if (files.length > remain) toast.warning(`最多 ${maxImages} 张，已截取前 ${remain} 张`)
  } catch (err) {
    toast.error(err?.message || '图片上传失败')
  } finally {
    uploadingChars.value = false
  }
}

function removeChar(i) {
  characterImages.value.splice(i, 1)
}

async function pollTask(id) {
  stopPoll()
  pollActive = true
  // 持续轮询到终态；不弹「生成超时」——进度在下方作品流可见
  while (pollActive) {
    try {
      const res = await videoAPI.get(id)
      const row = res?.data || res
      if (!row) break
      task.value = {
        id: row.id,
        status: row.status,
        error_msg: row.error_msg || row.errorMsg || '',
        display_video_url: row.display_video_url || '',
        local_path: row.local_path || row.localPath || '',
        video_url: row.video_url || row.videoUrl || '',
      }
      if (row.status === 'completed') {
        generating.value = false
        pollActive = false
        toast.success('复刻完成')
        void loadFeed({ soft: true })
        return
      }
      if (row.status === 'failed' || row.status === 'cancelled' || row.status === 'canceled') {
        generating.value = false
        pollActive = false
        generateError.value = row.error_msg || row.errorMsg || '生成失败'
        toast.error(generateError.value)
        void loadFeed({ soft: true })
        return
      }
    } catch { /* ignore */ }
    if (!pollActive) break
    void loadFeed({ soft: true })
    await new Promise((r) => { pollTimer = setTimeout(r, 4000) })
  }
  generating.value = false
}

async function onGenerate() {
  if (!prepared.value || !characterImages.value.length) {
    toast.warning('请先上传参考图')
    return
  }
  const seg = currentSegment()
  if (!seg?.path) {
    toast.error('视频未就绪')
    return
  }
  generateError.value = ''
  task.value = null
  generating.value = true
  try {
    const sourceDur = Math.round(Number(prepared.value?.duration_sec) || 0)
    const clipDur = Math.round(Number(seg.duration_sec) || 10)
    const isFlashLike = /flash|2\.5|2_5/i.test(String(selectedModel.value || ''))
    // Fast 裁到 15：需知情；Flash 裁到 30（略超原片）：后端 soft-trim，也可显式 allow
    const needsTrimConfirm = sourceDur > clipDur + 0.5 && !(isFlashLike && clipDur >= 30 && sourceDur <= 35)
    const res = await viralRemakeAPI.generate({
      video_path: normalizePath(seg.path),
      image_paths: characterImages.value.map(img => normalizePath(img.path)),
      image_labels: characterImages.value.map(img => String(img.label || '').trim()),
      user_note: String(userNote.value || '').trim(),
      // 15s/30s 附近对齐档位；略长/略短都按档位出，靠语速与内容压缩适配
      duration_sec: preparedPipeline.value === 'mid_ref'
        ? 30
        : Math.max(4, Math.min(15, Number(prepared.value?.duration_sec) >= 10 ? 15 : clipDur)),
      model: selectedModel.value || defaultModel.value || undefined,
      resolution: selectedResolution.value || defaultResolution.value || undefined,
      allow_trim: needsTrimConfirm || undefined,
    })
    const data = res?.data || res
    if (!data?.id) throw new Error('提交失败')
    task.value = { id: data.id, status: data.status || 'pending' }
    toast.success('已开始生成')
    feedScope.value = 'all'
    void loadFeed({ soft: true })
    void pollTask(data.id)
  } catch (e) {
    generating.value = false
    generateError.value = e?.message || '生成失败'
    toast.error(generateError.value)
  }
}

function resetPrepared() {
  stopPoll()
  prepared.value = null
  characterImages.value = []
  userNote.value = ''
  coursePackBanner.value = null
  task.value = null
  generateError.value = ''
  generating.value = false
}

function resetAll() {
  resetPrepared()
  shareText.value = ''
  prepareError.value = ''
  inputMode.value = 'link'
}

async function copyPackDouyin() {
  const link = String(coursePackBanner.value?.douyin || '').trim()
  if (!link) return
  try {
    await navigator.clipboard.writeText(link)
    toast.success('抖音原片链接已复制')
  } catch {
    toast.error('复制失败，请手动选择')
  }
}

async function loadUpstreamMeta() {
  try {
    const res = await viralRemakeAPI.meta()
    const data = res?.data || res || {}
    const upstream = data.upstream || {}
    modelOptions.value = Array.isArray(upstream.models) ? upstream.models : []
    resolutionsByModel.value = upstream.resolutions_by_model || {}
    defaultModel.value = String(upstream.default_model || data.default_model || '')
    defaultResolution.value = String(upstream.default_resolution || data.default_resolution || '480p')
    selectedModel.value = defaultModel.value || modelOptions.value[0]?.id || ''
    selectedResolution.value = defaultResolution.value || '480p'
    upstreamChannelLabel.value = String(upstream.channel_label || '')
  } catch {
    /* 无 meta 时仍可用默认文案 */
  }
}

onMounted(() => {
  void loadUpstreamMeta()
  void loadFeed()
  const packId = String(route.query.pack || '').trim()
  if (packId) void loadCoursePack(packId)
})
onBeforeUnmount(() => {
  stopPoll()
  stopFeedPoll()
  closeFeedPreview()
})
</script>

<style scoped>
.remake-page {
  max-width: 920px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.remake-hero {
  text-align: center;
}
.remake-title {
  font-family: var(--font-display);
  font-size: clamp(1.6rem, 3vw, 2rem);
  color: var(--text-0);
  margin: 0 0 8px;
  letter-spacing: 0.02em;
}
.remake-sub { margin: 0 0 14px; }
.remake-steps {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-2);
  font-size: 13px;
}
.remake-step-arrow { opacity: 0.5; }
.remake-pack-banner {
  margin: 16px auto 0;
  max-width: 560px;
  padding: 12px 14px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--accent) 12%, var(--bg-1));
  border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border));
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
  font-size: 13px;
}
.remake-pack-banner strong { color: var(--text-0); font-size: 14px; }
.remake-pack-tip { color: var(--accent); font-size: 12px; }
.remake-pack-link-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  flex-wrap: wrap;
}
.remake-pack-link {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--text-1);
  background: var(--bg-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remake-composer {
  position: relative;
  padding: 18px 18px 16px;
  border-radius: 18px;
  background: var(--bg-1);
  border: 1px solid transparent;
  background-image:
    linear-gradient(var(--bg-1), var(--bg-1)),
    linear-gradient(120deg, #7c5cff, #3aa0ff, #ff7ab8);
  background-origin: border-box;
  background-clip: padding-box, border-box;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.08);
}
.remake-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.remake-tab {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
}
.remake-tab.active {
  color: #fff !important;
  border-color: var(--accent);
  background: var(--accent);
}
html[data-theme="light"] .remake-tab:not(.active) {
  color: #1a1a1a;
  background: #fff;
}
html[data-theme="light"] .remake-tab.active {
  color: #fff !important;
  background: var(--accent);
}
.remake-main-input {
  width: 100%;
  min-height: 110px;
  resize: vertical;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-0);
  font-size: 15px;
  line-height: 1.55;
  padding: 8px 4px;
}
.remake-upload-zone {
  min-height: 140px;
  border: 1.5px dashed var(--border);
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-2);
}
.remake-upload-zone.dragging {
  border-color: var(--accent);
}
.remake-upload-hit {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  border: none;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  padding: 24px;
}
.remake-upload-plus {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1.5px dashed var(--border);
  display: grid;
  place-items: center;
  font-size: 22px;
  color: var(--text-1);
}
.remake-composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
}
.remake-cta {
  margin-left: auto;
  min-width: 120px;
  border-radius: 999px;
  color: #fff !important;
}
.remake-long-hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.5;
}
.remake-long-list {
  margin-left: auto;
}

.remake-ready { padding: 18px; }
.remake-ready-grid {
  display: grid;
  grid-template-columns: minmax(0, 280px) 1fr;
  gap: 18px;
}
@media (max-width: 720px) {
  .remake-ready-grid { grid-template-columns: 1fr; }
}
.remake-preview-video,
.remake-result-video {
  width: 100%;
  max-height: 420px;
  border-radius: 12px;
  background: #000;
  object-fit: contain;
}
.remake-ready-title {
  margin: 0 0 6px;
  font-weight: 650;
  color: var(--text-0);
}
.remake-label {
  margin: 14px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-1);
}
.remake-label-hint {
  font-weight: 400;
  margin-left: 6px;
}
.remake-seg-list, .remake-chars, .remake-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-start;
}
.remake-actions { margin-top: 14px; }
.remake-trim-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--accent);
}
.remake-mute-hint {
  margin: 10px 0 0;
  font-size: 12px;
  line-height: 1.5;
}
.remake-compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
@media (max-width: 640px) {
  .remake-compare { grid-template-columns: 1fr; }
}
.remake-compare-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.remake-compare-label {
  font-size: 12px;
  color: var(--text-2);
}
.remake-feed {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.remake-feed-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.remake-feed-head h2 {
  margin: 0;
  font-size: 1.1rem;
  color: var(--text-0);
}
.remake-feed-tabs {
  display: flex;
  gap: 6px;
}
.remake-feed-tab {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
  cursor: pointer;
}
.remake-feed-tab.active {
  color: #fff;
  border-color: var(--accent);
  background: var(--accent);
}
.remake-feed-empty {
  padding: 28px 12px;
  text-align: center;
}
.remake-feed-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}
.remake-feed-card {
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-1);
}
.remake-feed-compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px;
  background: var(--border);
}
.remake-feed-pane {
  position: relative;
  aspect-ratio: 9 / 16;
  background: var(--bg-2);
  border: 0;
  padding: 0;
  margin: 0;
  display: block;
  width: 100%;
  cursor: pointer;
  color: inherit;
}
.remake-feed-pane:disabled {
  cursor: default;
}
.remake-feed-pane:not(:disabled):hover .remake-feed-zoom {
  opacity: 1;
}
.remake-feed-pane video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  background: #000;
  pointer-events: none;
}
.remake-feed-pane-label {
  position: absolute;
  left: 8px;
  bottom: 8px;
  z-index: 1;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(20, 24, 32, 0.78);
  color: #fff !important;
}
.remake-feed-zoom {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 1;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(20, 24, 32, 0.78);
  color: #fff !important;
  opacity: 0.95;
  pointer-events: none;
}
.remake-feed-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--text-2);
  font-size: 13px;
}
.remake-feed-card.is-busy .remake-feed-placeholder {
  color: var(--accent);
}
.remake-feed-badge {
  position: absolute;
  left: 8px;
  top: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: rgba(20, 24, 32, 0.78);
  color: #fff !important;
}
.remake-feed-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  font-size: 12px;
}
.remake-feed-meta strong {
  color: var(--text-1);
  font-weight: 500;
}
.remake-feed-meta em {
  color: var(--text-2);
  font-style: normal;
}
.remake-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  padding: 20px 12px;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(4px);
}
.remake-lightbox-panel {
  width: min(420px, 100%);
  max-height: min(92vh, 920px);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 16px;
  background: var(--bg-1);
  border: 1px solid var(--border);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
}
.remake-lightbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.remake-lightbox-tabs {
  display: inline-flex;
  gap: 6px;
}
.remake-lightbox-tab {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-2);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
  cursor: pointer;
}
.remake-lightbox-tab.active {
  color: #fff;
  border-color: var(--accent);
  background: var(--accent);
}
.remake-lightbox-tab:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.remake-lightbox-close {
  flex-shrink: 0;
}
.remake-lightbox-body {
  min-height: 240px;
  display: grid;
  place-items: center;
  background: #000;
  border-radius: 12px;
  overflow: hidden;
}
.remake-lightbox-video {
  width: 100%;
  max-height: min(78vh, 760px);
  display: block;
  background: #000;
  object-fit: contain;
}
.remake-lightbox-meta {
  margin: 0;
  font-size: 12px;
  text-align: center;
}
.remake-seg-btn {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  border-radius: 999px;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 12px;
}
.remake-seg-btn.active {
  border-color: var(--accent);
  color: var(--text-0);
}
.remake-char-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 88px;
}
.remake-char {
  position: relative;
  width: 88px;
  height: 110px;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--bg-2);
  cursor: pointer;
  display: block;
}
.remake-char img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.remake-char-badge {
  position: absolute;
  left: 4px;
  bottom: 4px;
  background: rgba(0,0,0,0.7);
  color: #fff;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
}
.remake-char-label {
  width: 100%;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-1);
  border-radius: 6px;
  font-size: 11px;
  padding: 4px 6px;
}
.remake-char-remove {
  position: absolute;
  right: 2px;
  top: 2px;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: rgba(0,0,0,0.65);
  color: #fff;
  cursor: pointer;
}
.remake-char-add {
  display: grid;
  place-items: center;
  color: var(--text-2);
  border-style: dashed;
  font-size: 20px;
  width: 88px;
  height: 110px;
  margin-top: 0;
}
.remake-note {
  width: 100%;
  resize: vertical;
  min-height: 88px;
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-0);
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.5;
}
.remake-long-redirect {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--warning, #c47d0e) 35%, var(--border));
  background: color-mix(in srgb, var(--warning, #c47d0e) 10%, var(--bg-1));
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}
.remake-long-redirect p {
  margin: 0;
  flex: 1;
  min-width: 200px;
  font-size: 13px;
  color: var(--text-1);
  line-height: 1.45;
}
.remake-options {
  margin-top: 14px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-1);
}
.remake-options-channel {
  margin: 0 0 10px;
  font-size: 12px;
}
.remake-options-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.remake-options-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 160px;
  flex: 1;
  font-size: 12px;
  color: var(--text-1);
}
.remake-options-field select {
  border: 1px solid var(--border);
  background: var(--bg-2);
  color: var(--text-0);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
}
.remake-result { margin-top: 18px; }
.remake-error {
  margin: 0;
  color: var(--error);
  font-size: 13px;
}
.remake-or {
  margin: 8px 0 10px;
  font-size: 12px;
  text-align: center;
}
.remake-page :deep(.btn-primary) {
  color: #fff !important;
}

</style>
