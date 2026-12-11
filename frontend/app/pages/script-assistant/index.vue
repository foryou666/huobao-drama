<template>
  <div class="sa-shell">
    <aside class="sa-sidebar">
      <div class="sa-sidebar-head">
        <strong>历史会话</strong>
        <button type="button" class="btn btn-sm btn-primary" :disabled="sending || isBlankComposer" @click="newThread">
          新对话
        </button>
      </div>
      <div class="sa-thread-list">
        <p v-if="!threads.length && !loadingThreads" class="sa-thread-empty dim">暂无历史，发一条消息开始</p>
        <button
          v-for="t in threads"
          :key="t.id"
          type="button"
          class="sa-thread-item"
          :class="{ active: t.id === activeThreadId }"
          @click="selectThread(t.id)"
        >
          <span class="sa-thread-title">{{ t.title || '新对话' }}</span>
          <span class="sa-thread-meta">{{ formatThreadTime(t.updated_at) }}</span>
          <button
            type="button"
            class="sa-thread-del"
            title="删除会话"
            :disabled="deletingThreadId === t.id"
            @click.stop="removeThread(t.id)"
          >×</button>
        </button>
      </div>
    </aside>

    <div class="sa-main">
      <header class="sa-hero">
        <h1 class="sa-title">剧本助手</h1>
        <span v-if="meta?.course?.enrolled" class="sa-pill on" :title="courseDayHint">
          第 {{ meta.course.current_day || '—' }} 天
        </span>
        <span v-if="linkedDramaLabel" class="sa-pill on sa-pill-clip" :title="linkedDramaLabel">
          {{ linkedDramaLabel }}
        </span>
        <span v-if="activeTitle" class="sa-pill sa-pill-clip">{{ activeTitle }}</span>
        <span v-if="meta && !meta.ready" class="sa-pill">{{ meta.detail || '检查中…' }}</span>
        <span
          v-if="meta?.token_usage"
          class="sa-pill sa-pill-usage"
          :title="tokenUsageTitle"
        >{{ tokenUsageLabel }}</span>
        <div class="sa-hero-actions">
          <NuxtLink v-if="meta?.course?.enrolled" to="/course" class="btn btn-sm btn-ghost">返回实战营</NuxtLink>
          <button type="button" class="btn btn-sm btn-ghost" :disabled="clearing || sending || !activeThreadId" @click="clearChat">
            {{ clearing ? '清空中…' : '清空本会话' }}
          </button>
        </div>
      </header>

      <section class="sa-chat card">
        <div ref="listRef" class="sa-list">
          <div v-if="loadingHistory" class="sa-empty dim">加载对话…</div>
          <div v-else-if="!messages.length && !sending" class="sa-empty">
            <p>每次打开都是新对话。上次内容在左侧「历史会话」里。</p>
            <p>可以问剧本，也可以上传图片让我分析构图、人物和服装。</p>
            <p>可以这样问：</p>
            <button
              v-for="q in suggestions"
              :key="q"
              type="button"
              class="sa-suggest"
              :disabled="sending || !meta?.ready"
              @click="useSuggestion(q)"
            >
              {{ q }}
            </button>
          </div>
          <article
            v-for="m in messages"
            :key="m.id"
            class="sa-bubble"
            :class="m.role"
          >
            <header>{{ m.role === 'user' ? '我' : '助手' }}</header>
            <div class="sa-content">{{ m.content }}</div>
            <div
              v-if="m.role === 'assistant' && (m.offer_generate_video || m.offer_generate_image || videoConfirmForId === m.id)"
              class="sa-offer-row"
            >
              <template v-if="videoConfirmForId === m.id">
                <div class="sa-video-confirm">
                  <p class="sa-video-confirm-title">确认生成参数</p>
                  <label class="sa-video-confirm-label">模型</label>
                  <select v-model="videoConfirm.model" class="sa-video-confirm-select">
                    <option
                      v-for="opt in videoModelOptions"
                      :key="opt.id"
                      :value="opt.id"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                  <label class="sa-video-confirm-label">画幅</label>
                  <div class="sa-video-confirm-chips">
                    <button
                      v-for="a in videoAspectOptions"
                      :key="a.id"
                      type="button"
                      class="sa-chip"
                      :class="{ active: videoConfirm.aspect_ratio === a.id }"
                      @click="videoConfirm.aspect_ratio = a.id"
                    >
                      {{ a.label }}
                    </button>
                  </div>
                  <label class="sa-video-confirm-label">分辨率</label>
                  <div class="sa-video-confirm-chips">
                    <button
                      v-for="r in videoResolutionOptions"
                      :key="r"
                      type="button"
                      class="sa-chip"
                      :class="{ active: videoConfirm.resolution === r }"
                      @click="videoConfirm.resolution = r"
                    >
                      {{ r }}
                    </button>
                  </div>
                  <div class="sa-video-confirm-actions">
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      :disabled="sending"
                      @click="submitVideoConfirm"
                    >
                      确认生成视频
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost"
                      :disabled="sending"
                      @click="cancelVideoConfirm"
                    >
                      取消
                    </button>
                  </div>
                </div>
              </template>
              <template v-else>
                <button
                  v-if="m.offer_generate_video"
                  type="button"
                  class="btn btn-sm btn-primary"
                  :disabled="sending"
                  @click="openVideoConfirm(m)"
                >
                  用上面的提示词生成视频
                </button>
                <button
                  v-if="m.offer_generate_image"
                  type="button"
                  class="btn btn-sm btn-primary"
                  :disabled="sending"
                  @click="confirmGenerateImage"
                >
                  用上面的提示词生成图片
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-ghost"
                  :disabled="sending"
                  @click="dismissGenerationOffer(m)"
                >
                  暂不
                </button>
              </template>
            </div>
            <div v-if="m.media?.length" class="sa-media">
              <div v-for="(media, mi) in m.media" :key="`${m.id}-${media.generation_id}-${mi}`" class="sa-media-item">
                <template v-if="media.status === 'completed' && displayMediaUrl(media.url)">
                  <img
                    v-if="media.kind === 'image'"
                    :src="displayMediaUrl(media.url)"
                    class="sa-media-image"
                    :alt="media.source === 'upload' || media.generation_id === 0 ? (media.title || '上传图片') : '生成图片'"
                    loading="lazy"
                  >
                  <video
                    v-else-if="media.kind === 'video'"
                    :src="displayMediaUrl(media.url)"
                    class="sa-media-video"
                    controls
                    playsinline
                  />
                  <div v-else class="sa-media-audio-wrap">
                    <p v-if="media.title" class="sa-media-audio-title">{{ media.title }}</p>
                    <audio
                      :src="displayMediaUrl(media.url)"
                      class="sa-media-audio"
                      controls
                      preload="none"
                    />
                  </div>
                </template>
                <p v-else-if="media.status === 'failed'" class="sa-media-status fail">
                  {{ media.error || '生成失败' }}
                </p>
                <div v-else class="sa-media-pending">
                  <div class="sa-media-spinner" aria-hidden="true" />
                  <p class="sa-media-status dim">
                    {{ media.kind === 'video' ? '视频生成中…' : media.kind === 'music' ? '背景音乐生成中…' : '图片生成中…' }}
                  </p>
                </div>
              </div>
            </div>
          </article>
          <article v-if="sending && !hasTempGeneratingBubble" class="sa-bubble assistant pending">
            <header>助手</header>
            <p class="dim">{{ pendingHint }}</p>
          </article>
        </div>

        <form class="sa-composer" @submit.prevent="send" @dragover.prevent @drop.prevent="onDropFiles">
          <div class="sa-composer-card">
            <div v-if="pendingFiles.length" class="sa-attach-row">
              <div
                v-for="(item, idx) in pendingPreviews"
                :key="`${item.name}-${idx}`"
                class="sa-attach-card"
                :class="{ image: item.preview }"
              >
                <img v-if="item.preview" :src="item.preview" class="sa-attach-thumb" :alt="item.name">
                <div v-else class="sa-attach-file">
                  <FileText :size="18" />
                  <span class="sa-file-name" :title="item.name">{{ item.name }}</span>
                </div>
                <button type="button" class="sa-attach-remove" :disabled="sending" title="移除" @click="removeFile(idx)">×</button>
              </div>
            </div>
            <div v-if="pendingImages.length && !draft.trim()" class="sa-quick-row">
              <button type="button" class="sa-quick-chip" :disabled="sending" @click="draft = '请分析这张图片里的人物、服装、构图，并给出分镜建议。'">
                解释这张图片
              </button>
            </div>
            <textarea
              v-model="draft"
              class="sa-input"
              rows="3"
              maxlength="16000"
              placeholder="问我任何问题，或上传图片让我分析…"
              :disabled="sending"
              @paste="onPaste"
              @keydown.enter.exact.prevent="send"
            />
            <div class="sa-composer-foot">
              <div class="sa-tools">
                <div class="sa-plus-wrap">
                  <button
                    type="button"
                    class="sa-icon-btn"
                    :class="{ on: plusOpen }"
                    :disabled="sending || !canAddFiles"
                    title="上传"
                    @click.stop="plusOpen = !plusOpen"
                  >
                    <Plus :size="18" />
                  </button>
                  <div v-if="plusOpen" class="sa-plus-menu" @click.stop>
                    <button type="button" class="sa-plus-item" :disabled="sending || !canAddFiles" @click="pickImages">
                      <ImageIcon :size="16" />
                      上传图片
                    </button>
                    <button type="button" class="sa-plus-item" :disabled="sending || !canAddFiles" @click="pickFiles">
                      <Paperclip :size="16" />
                      上传文件
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  class="sa-icon-btn"
                  :disabled="sending || !canAddFiles"
                  title="上传图片"
                  @click="pickImages"
                >
                  <ImageIcon :size="18" />
                </button>
                <button
                  v-if="meta?.course?.enrolled"
                  type="button"
                  class="sa-chip"
                  :class="{ on: includeCourse }"
                  :title="courseDayHint"
                  @click="includeCourse = !includeCourse"
                >
                  第{{ meta.course.current_day || '—' }}天课表
                </button>
                <label class="sa-project-pick" title="关联项目：人物/场景/道具/分镜/音色/成片文字清单（不挂参考图，历史缩短）">
                  <span class="dim">项目</span>
                  <select
                    v-model="selectedDramaId"
                    class="input sa-project-select"
                    :disabled="sending || loadingProjects"
                    @change="onDramaChange"
                  >
                    <option :value="0">不关联</option>
                    <option v-for="d in projectOptions" :key="d.id" :value="d.id">{{ d.title }}</option>
                  </select>
                </label>
                <label v-if="selectedDramaId" class="sa-project-pick" title="可选：带上某一集剧本">
                  <span class="dim">分集</span>
                  <select
                    v-model="selectedEpisodeId"
                    class="input sa-project-select"
                    :disabled="sending || loadingEpisodes"
                  >
                    <option :value="0">整剧设定</option>
                    <option v-for="ep in episodeOptions" :key="ep.id" :value="ep.id">
                      第{{ ep.episode_number }}集 {{ ep.title }}
                    </option>
                  </select>
                </label>
                <button
                  type="button"
                  class="sa-chip"
                  :class="{ on: produceOpen }"
                  :disabled="sending || produceBusy"
                  @click="produceOpen = !produceOpen"
                >
                  一键成片
                </button>
              </div>
              <div class="sa-send-wrap">
                <span class="dim sa-count">{{ draft.length }}/16000</span>
                <button
                  type="submit"
                  class="sa-send-btn"
                  :disabled="sending || !canSend"
                  :title="sending ? '发送中…' : '发送'"
                >
                  <ArrowUp :size="18" />
                </button>
              </div>
            </div>
            <input
              ref="imageInputRef"
              type="file"
              class="sa-file-input-hidden"
              :accept="acceptImageAttr"
              multiple
              :disabled="sending || !canAddFiles"
              @change="onFilePick"
            >
            <input
              ref="fileInputRef"
              type="file"
              class="sa-file-input-hidden"
              :accept="acceptFileAttr"
              multiple
              :disabled="sending || !canAddFiles"
              @change="onFilePick"
            >
          </div>
          <div v-if="produceOpen" class="sa-produce">
            <p class="sa-produce-hint dim">用当前输入框 / 附件 / 最近一条剧本走拆镜→批量生视频→拼接。请确认积分充足。</p>
            <div class="sa-produce-row">
              <label>
                镜头
                <input v-model.number="produceClipCount" class="input sa-produce-num" type="number" min="3" max="12" :disabled="produceBusy" />
              </label>
              <label>
                单镜秒
                <input v-model.number="produceDurationSec" class="input sa-produce-num" type="number" min="8" max="15" :disabled="produceBusy" />
              </label>
              <label>
                画幅
                <select v-model="produceAspect" class="input sa-produce-select" :disabled="produceBusy">
                  <option value="9:16">9:16 竖屏</option>
                  <option value="16:9">16:9 横屏</option>
                </select>
              </label>
              <label class="sa-toggle">
                <input v-model="produceDialogueLock" type="checkbox" :disabled="produceBusy" />
                台词硬锁
              </label>
              <button type="button" class="btn btn-sm btn-primary" :disabled="produceBusy" @click="startProduce">
                {{ produceBusy ? '成片中…' : '开始成片' }}
              </button>
            </div>
            <p v-if="produceError" class="sa-error">{{ produceError }}</p>
            <nav v-if="produceJob" class="sa-produce-pipe" aria-label="成片进度">
              <span
                v-for="step in produceSteps"
                :key="step.key"
                class="sa-pipe-step"
                :class="[`st-${step.status}`]"
              >{{ step.label }}</span>
            </nav>
            <p v-if="produceJob" class="sa-produce-status dim">
              {{ produceStatusText }}
              <NuxtLink
                v-if="produceDramaId"
                class="sa-produce-link"
                :to="`/drama/${produceDramaId}`"
              >打开项目</NuxtLink>
              <a
                v-if="produceMergedUrl"
                class="sa-produce-link"
                :href="produceMergedUrl"
                target="_blank"
                rel="noopener"
              >打开成片</a>
            </p>
          </div>
          <p v-if="error" class="sa-error">{{ error }}</p>
        </form>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowUp, FileText, Image as ImageIcon, Paperclip, Plus } from 'lucide-vue-next'
import { toast } from 'vue-sonner'
import {
  autoProduceAPI,
  dramaAPI,
  scriptAssistantAPI,
  type ScriptAssistantChatResult,
  type ScriptAssistantMessage,
  type ScriptAssistantThread,
} from '~/composables/useApi'
import { mediaDisplayUrl } from '~/utils/media-url.js'
import { extractScriptAssistantLocalFile } from '~/utils/script-assistant-extract.js'
import {
  readSaMessagesCache,
  readSaThreadsCache,
  removeSaMessagesCache,
  writeSaActiveThreadId,
  writeSaMessagesCache,
  writeSaThreadsCache,
} from '~/utils/script-assistant-cache.js'

useHead({ title: '剧本助手' })

const { user, ready: authReady, init: initAuth } = useAuth()
const userId = computed(() => Number(user.value?.id) || 0)
const pendingHint = ref('思考中…')
let mediaPollTimer: ReturnType<typeof setInterval> | null = null

function displayMediaUrl(raw?: string | null) {
  const fromHelper = mediaDisplayUrl(raw || '')
  if (fromHelper) return fromHelper
  const s = String(raw || '').trim()
  if (!s) return ''
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s
  return `/${s.replace(/^\/+/, '')}`
}

const hasTempGeneratingBubble = computed(() =>
  messages.value.some((m) => String(m.id).startsWith('tmp-a-')),
)

function hasPendingMedia(list: ScriptAssistantMessage[]) {
  return list.some((m) => (m.media || []).some((x) => x.status === 'pending' || x.status === 'processing'))
}

function stopMediaPoll() {
  if (mediaPollTimer) {
    clearInterval(mediaPollTimer)
    mediaPollTimer = null
  }
}

function startMediaPoll() {
  stopMediaPoll()
  if (!activeThreadId.value || !hasPendingMedia(messages.value)) return
  mediaPollTimer = setInterval(() => {
    if (!activeThreadId.value || sending.value) return
    if (!hasPendingMedia(messages.value)) {
      stopMediaPoll()
      return
    }
    void refreshMessagesQuiet(activeThreadId.value)
  }, 2500)
}

async function refreshMessagesQuiet(threadId: number) {
  try {
    const data = await scriptAssistantAPI.messages(threadId)
    if (activeThreadId.value !== threadId) return
    messages.value = (data.items || []).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      created_at: m.created_at,
      media: m.media || [],
    }))
    persistMessages()
    if (!hasPendingMedia(messages.value)) stopMediaPoll()
  } catch {
    /* ignore quiet poll errors */
  }
}

const meta = ref<{
  ready: boolean
  model: string
  detail: string
  course: {
    enrolled: boolean
    current_day: number | null
    current_day_title?: string | null
    calendar_day?: number | null
    max_content_day?: number | null
    incomplete_days?: number[]
    start_date: string | null
  }
  upload?: {
    max_files: number
    max_file_bytes: number
    max_chars: number
    accept: string
    accept_image?: string
    accept_file?: string
  }
  video_generate?: {
    channel_id: string
    channel_label: string
    models: Array<{
      id: string
      label: string
      resolutions: string[]
      default_resolution: string
      duration_min: number
      duration_max: number
      duration_default: number
    }>
    aspect_ratios: Array<{ id: string; label: string }>
    default_model: string
    default_aspect_ratio: string
    default_resolution: string
    default_duration: number
    last: {
      model: string | null
      aspect_ratio: string | null
      resolution: string | null
      duration: number | null
    } | null
    selected: {
      model: string
      aspect_ratio: string
      resolution: string
      duration: number
    }
  }
  token_usage?: {
    this_month?: { calls: number; total_tokens: number }
    all_time?: { calls: number; total_tokens: number }
  }
} | null>(null)

function formatTokensShort(n: number) {
  const v = Math.max(0, Math.floor(Number(n) || 0))
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 10_000) return `${(v / 1000).toFixed(1)}k`
  return v.toLocaleString('zh-CN')
}

const tokenUsageLabel = computed(() => {
  const m = meta.value?.token_usage?.this_month
  const total = Math.floor(Number(m?.total_tokens) || 0)
  const calls = Math.floor(Number(m?.calls) || 0)
  return `本月用量 ${formatTokensShort(total)}（${calls} 次）`
})

const tokenUsageTitle = computed(() => {
  const u = meta.value?.token_usage
  if (!u) return '剧本助手 Token 用量（仅统计，暂不限额）'
  const month = u.this_month || { calls: 0, total_tokens: 0 }
  const all = u.all_time || { calls: 0, total_tokens: 0 }
  return [
    `本月 ${month.calls || 0} 次 / ${Math.floor(month.total_tokens || 0).toLocaleString('zh-CN')} tokens`,
    `累计 ${all.calls || 0} 次 / ${Math.floor(all.total_tokens || 0).toLocaleString('zh-CN')} tokens`,
    '仅统计，暂不限额',
  ].join('\n')
})

const courseDayHint = computed(() => {
  const c = meta.value?.course
  if (!c?.enrolled || c.current_day == null) return ''
  const title = String(c.current_day_title || '').trim()
  const head = title
    ? `第 ${c.current_day} 天  ${title}`
    : `第 ${c.current_day} 天课表`
  if (c.calendar_day != null && c.calendar_day !== c.current_day) {
    return `${head}（全营日历第 ${c.calendar_day} 天）`
  }
  return head
})

const linkedDramaLabel = computed(() => {
  if (!selectedDramaId.value) return ''
  const drama = projectOptions.value.find((d) => d.id === selectedDramaId.value)
  const title = drama?.title || `项目#${selectedDramaId.value}`
  if (!selectedEpisodeId.value) return `项目 · ${title}`
  const ep = episodeOptions.value.find((e) => e.id === selectedEpisodeId.value)
  if (!ep) return `项目 · ${title}`
  return `项目 · ${title} · 第${ep.episode_number}集`
})

const threads = ref<ScriptAssistantThread[]>([])
const activeThreadId = ref<number | null>(null)
const activeTitle = ref('')
const messages = ref<ScriptAssistantMessage[]>([])
const draft = ref('')
const includeCourse = ref(true)
const selectedDramaId = ref(0)
const selectedEpisodeId = ref(0)
const projectOptions = ref<Array<{ id: number; title: string }>>([])
const episodeOptions = ref<Array<{ id: number; episode_number: number; title: string }>>([])
const loadingProjects = ref(false)
const loadingEpisodes = ref(false)
const pendingFiles = ref<File[]>([])
const loadingHistory = ref(false)
const loadingThreads = ref(true)
const sending = ref(false)
const clearing = ref(false)
const deletingThreadId = ref<number | null>(null)
const error = ref('')
const listRef = ref<HTMLElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const plusOpen = ref(false)
const pendingPreviewMap = ref<Record<string, string>>({})

const suggestions = [
  '帮我把这段对白改得更口语、更适合15秒竖屏。',
  '上传一张角色图，帮我拆服装和站位。',
  '生成一张竖屏短剧女主近景图：雨夜街头，冷色光。',
  '生成一条5秒竖屏视频：男主推开门走进雨夜。',
]

const maxFiles = computed(() => meta.value?.upload?.max_files || 5)
const maxFileBytes = computed(() => meta.value?.upload?.max_file_bytes || 8 * 1024 * 1024)
const acceptImageAttr = computed(() => meta.value?.upload?.accept_image || 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif')
const acceptFileAttr = computed(() => meta.value?.upload?.accept_file || '.txt,.md,.markdown,.docx,.json,.csv,.srt,.vtt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain')
const canAddFiles = computed(() => pendingFiles.value.length < maxFiles.value)
const canSend = computed(() => (!!draft.value.trim() || pendingFiles.value.length > 0) && !!meta.value?.ready)
const isBlankComposer = computed(() => !activeThreadId.value && !messages.value.length && !draft.value.trim() && !pendingFiles.value.length)
const pendingImages = computed(() => pendingFiles.value.filter((f) => isImageFile(f)))
const pendingPreviews = computed(() => pendingFiles.value.map((f) => ({
  name: f.name,
  preview: pendingPreviewMap.value[fileKey(f)] || '',
})))

function isImageFile(file: File) {
  return /^image\//i.test(file.type) || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(file.name)
}

function fileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`
}

function clearPreviewMap() {
  for (const url of Object.values(pendingPreviewMap.value)) {
    if (url) URL.revokeObjectURL(url)
  }
  pendingPreviewMap.value = {}
}

function pickImages() {
  plusOpen.value = false
  imageInputRef.value?.click()
}

function pickFiles() {
  plusOpen.value = false
  fileInputRef.value?.click()
}

function formatThreadTime(raw?: string) {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
}

function scrollBottom() {
  nextTick(() => {
    const el = listRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function persistThreads() {
  writeSaThreadsCache(userId.value, threads.value)
}

function persistActive() {
  writeSaActiveThreadId(userId.value, activeThreadId.value)
}

function resetToBlank() {
  stopMediaPoll()
  activeThreadId.value = null
  activeTitle.value = ''
  messages.value = []
  draft.value = ''
  pendingFiles.value = []
  clearPreviewMap()
  plusOpen.value = false
  error.value = ''
  loadingHistory.value = false
  writeSaActiveThreadId(userId.value, null)
}

function persistMessages() {
  if (!activeThreadId.value) return
  writeSaMessagesCache(userId.value, activeThreadId.value, {
    title: activeTitle.value,
    items: messages.value,
  })
}

function upsertThreadLocal(partial: Partial<ScriptAssistantThread> & { id: number }) {
  const idx = threads.value.findIndex((t) => t.id === partial.id)
  if (idx >= 0) {
    threads.value[idx] = { ...threads.value[idx], ...partial }
  } else {
    threads.value.unshift({
      id: partial.id,
      title: partial.title || '新对话',
      updated_at: partial.updated_at || new Date().toISOString(),
      created_at: partial.created_at || new Date().toISOString(),
      message_count: partial.message_count || 0,
      preview: partial.preview || '',
    })
  }
  threads.value.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
  persistThreads()
}

async function loadMeta() {
  try {
    meta.value = await scriptAssistantAPI.meta()
    if (!meta.value.course?.enrolled) includeCourse.value = false
  } catch (e: any) {
    meta.value = {
      ready: false,
      model: '',
      detail: e?.message || '加载失败',
      course: { enrolled: false, current_day: null, start_date: null },
    }
  }
}

async function loadProjects() {
  loadingProjects.value = true
  try {
    const data = await dramaAPI.listLite({ pageSize: 100 })
    projectOptions.value = (data.items || [])
      .map((d: any) => ({ id: Number(d.id), title: String(d.title || `项目#${d.id}`) }))
      .filter((d: { id: number }) => Number.isFinite(d.id) && d.id > 0)
  } catch {
    projectOptions.value = []
  } finally {
    loadingProjects.value = false
  }
}

async function loadEpisodesForDrama(dramaId: number) {
  selectedEpisodeId.value = 0
  episodeOptions.value = []
  if (!dramaId) return
  loadingEpisodes.value = true
  try {
    const data = await dramaAPI.get(dramaId)
    episodeOptions.value = (data.episodes || [])
      .map((ep: any) => ({
        id: Number(ep.id),
        episode_number: Number(ep.episode_number || 0),
        title: String(ep.title || ''),
      }))
      .filter((ep: { id: number }) => Number.isFinite(ep.id) && ep.id > 0)
  } catch {
    episodeOptions.value = []
  } finally {
    loadingEpisodes.value = false
  }
}

async function onDramaChange() {
  await loadEpisodesForDrama(Number(selectedDramaId.value) || 0)
}

async function loadThreads() {
  loadingThreads.value = true
  const cached = readSaThreadsCache(userId.value)
  if (cached?.length) threads.value = cached
  try {
    const data = await scriptAssistantAPI.threads()
    threads.value = data.items || []
    persistThreads()
  } catch (e: any) {
    if (!threads.value.length) error.value = e?.message || '加载会话失败'
  } finally {
    loadingThreads.value = false
  }
}

async function loadMessages(threadId: number | null, { preferCache = true } = {}) {
  loadingHistory.value = true
  error.value = ''
  if (preferCache && threadId) {
    const cached = readSaMessagesCache(userId.value, threadId)
    if (cached?.items?.length) {
      messages.value = cached.items.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        media: m.media || [],
      }))
      activeTitle.value = cached.title || ''
      scrollBottom()
    }
  }
  try {
    const data = await scriptAssistantAPI.messages(threadId)
    activeThreadId.value = data.thread_id
    activeTitle.value = data.title || activeTitle.value || '对话'
    messages.value = (data.items || []).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      created_at: m.created_at,
      media: m.media || [],
    }))
    persistActive()
    persistMessages()
    if (data.thread_id) {
      upsertThreadLocal({
        id: data.thread_id,
        title: activeTitle.value,
        updated_at: new Date().toISOString(),
        message_count: messages.value.length,
        preview: messages.value.length ? String(messages.value[messages.value.length - 1].content).slice(0, 80) : '',
      })
    }
    scrollBottom()
    startMediaPoll()
  } catch (e: any) {
    error.value = e?.message || '加载对话失败'
  } finally {
    loadingHistory.value = false
  }
}

async function bootstrap() {
  // 等登录态就绪再读本地缓存，避免 userId=0 串会话
  if (!authReady.value) {
    try { await initAuth() } catch { /* ignore */ }
  }
  if (!userId.value) {
    error.value = '请先登录后再使用剧本助手'
    loadingHistory.value = false
    loadingThreads.value = false
    return
  }
  await loadMeta()
  await Promise.all([loadThreads(), loadProjects()])
  // 每次进入页面都从空白新对话开始，不自动打开上次会话
  resetToBlank()
}

async function selectThread(id: number) {
  if (id === activeThreadId.value || sending.value) return
  activeThreadId.value = id
  persistActive()
  await loadMessages(id)
}

async function newThread() {
  if (sending.value || isBlankComposer.value) return
  resetToBlank()
  scrollBottom()
}

async function removeThread(id: number) {
  if (deletingThreadId.value || sending.value) return
  if (!confirm('确定删除这个会话？')) return
  deletingThreadId.value = id
  try {
    await scriptAssistantAPI.deleteThread(id)
    threads.value = threads.value.filter((t) => t.id !== id)
    removeSaMessagesCache(userId.value, id)
    persistThreads()
    if (activeThreadId.value === id) resetToBlank()
  } catch (e: any) {
    toast.error(e?.message || '删除失败')
  } finally {
    deletingThreadId.value = null
  }
}

function useSuggestion(q: string) {
  draft.value = q
  send()
}

function addPickedFiles(picked: File[]) {
  if (!picked.length) return
  const next = [...pendingFiles.value]
  for (const file of picked) {
    if (next.length >= maxFiles.value) {
      toast.error(`最多 ${maxFiles.value} 个文件`)
      break
    }
    if (file.size > maxFileBytes.value) {
      toast.error(`${file.name} 超过大小限制`)
      continue
    }
    if (next.some((f) => f.name === file.name && f.size === file.size)) continue
    next.push(file)
    const key = fileKey(file)
    if (isImageFile(file) && !pendingPreviewMap.value[key]) {
      pendingPreviewMap.value = { ...pendingPreviewMap.value, [key]: URL.createObjectURL(file) }
    }
  }
  pendingFiles.value = next
}

function onFilePick(ev: Event) {
  const input = ev.target as HTMLInputElement
  const picked = Array.from(input.files || [])
  input.value = ''
  addPickedFiles(picked)
}

function onDropFiles(ev: DragEvent) {
  if (sending.value || !canAddFiles.value) return
  addPickedFiles(Array.from(ev.dataTransfer?.files || []))
}

function removeFile(idx: number) {
  const file = pendingFiles.value[idx]
  if (file) {
    const key = fileKey(file)
    const url = pendingPreviewMap.value[key]
    if (url) URL.revokeObjectURL(url)
    const nextMap = { ...pendingPreviewMap.value }
    delete nextMap[key]
    pendingPreviewMap.value = nextMap
  }
  pendingFiles.value = pendingFiles.value.filter((_, i) => i !== idx)
}

function onPaste(ev: ClipboardEvent) {
  const items = Array.from(ev.clipboardData?.items || [])
  const files = items
    .filter((item) => item.kind === 'file' && /^image\//i.test(item.type))
    .map((item) => item.getAsFile())
    .filter((f): f is File => !!f)
  if (!files.length) return
  ev.preventDefault()
  addPickedFiles(files)
}

async function ensureThread(): Promise<number | null> {
  if (activeThreadId.value) return activeThreadId.value
  const created = await scriptAssistantAPI.createThread()
  upsertThreadLocal(created)
  activeThreadId.value = created.id
  activeTitle.value = created.title
  persistActive()
  return created.id
}

function looksLikeGenerateIntent(text: string) {
  return /生成|出图|出视频|文生图|文生视频|画一张|做.*视频|配乐|背景音乐|BGM|bgm|做.*音乐|画一|画个|来一张|给我一张|用上面的提示词/.test(text)
}

const SA_VIDEO_PREFS_KEY = 'sa_video_prefs_v1'
const videoConfirmForId = ref<string | number | null>(null)
const videoConfirm = reactive({
  model: '',
  aspect_ratio: '9:16',
  resolution: '720p',
  duration: 15,
})

const videoModelOptions = computed(() => meta.value?.video_generate?.models || [])
const videoAspectOptions = computed(() => meta.value?.video_generate?.aspect_ratios || [
  { id: '9:16', label: '竖屏 9:16' },
  { id: '16:9', label: '横屏 16:9' },
])
const videoResolutionOptions = computed(() => {
  const models = videoModelOptions.value
  const hit = models.find((m) => m.id === videoConfirm.model)
  return hit?.resolutions?.length ? hit.resolutions : ['480p', '720p']
})

watch(() => videoConfirm.model, () => {
  const allowed = videoResolutionOptions.value
  if (allowed.length && !allowed.includes(videoConfirm.resolution)) {
    const hit = videoModelOptions.value.find((m) => m.id === videoConfirm.model)
    videoConfirm.resolution = (hit?.default_resolution && allowed.includes(hit.default_resolution))
      ? hit.default_resolution
      : allowed[0]
  }
})

function readLocalVideoPrefs(): { model?: string; aspect_ratio?: string; resolution?: string; duration?: number } | null {
  try {
    const raw = localStorage.getItem(SA_VIDEO_PREFS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function writeLocalVideoPrefs(prefs: { model: string; aspect_ratio: string; resolution: string; duration: number }) {
  try {
    localStorage.setItem(SA_VIDEO_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* ignore */
  }
}

function hydrateVideoConfirmFromPrefs() {
  const vg = meta.value?.video_generate
  const local = readLocalVideoPrefs()
  const selected = vg?.selected
  const models = vg?.models || []
  const modelIds = new Set(models.map((m) => m.id))
  let model = String(local?.model || selected?.model || vg?.default_model || models[0]?.id || '')
  if (model && !modelIds.has(model) && models[0]) model = models[0].id
  const modelOpt = models.find((m) => m.id === model)
  const aspects = (vg?.aspect_ratios || []).map((a) => a.id)
  let aspect = String(local?.aspect_ratio || selected?.aspect_ratio || vg?.default_aspect_ratio || '9:16')
  if (aspects.length && !aspects.includes(aspect)) aspect = aspects[0]
  const resAllowed = modelOpt?.resolutions || ['480p', '720p']
  let resolution = String(local?.resolution || selected?.resolution || vg?.default_resolution || '720p')
  if (!resAllowed.includes(resolution)) {
    resolution = (modelOpt?.default_resolution && resAllowed.includes(modelOpt.default_resolution))
      ? modelOpt.default_resolution
      : resAllowed[0]
  }
  let duration = Number(local?.duration || selected?.duration || vg?.default_duration || 15)
  if (!Number.isFinite(duration) || duration < 4) duration = 15
  videoConfirm.model = model
  videoConfirm.aspect_ratio = aspect
  videoConfirm.resolution = resolution
  videoConfirm.duration = Math.min(15, Math.max(4, Math.floor(duration)))
}

function dismissGenerationOffer(m: ScriptAssistantMessage) {
  m.offer_generate_video = false
  m.offer_generate_image = false
  if (videoConfirmForId.value === m.id) videoConfirmForId.value = null
}

async function openVideoConfirm(m: ScriptAssistantMessage) {
  if (sending.value) return
  await loadMeta()
  hydrateVideoConfirmFromPrefs()
  videoConfirmForId.value = m.id
}

function cancelVideoConfirm() {
  videoConfirmForId.value = null
}

async function submitVideoConfirm() {
  if (sending.value) return
  const prefs = {
    model: videoConfirm.model,
    aspect_ratio: videoConfirm.aspect_ratio,
    resolution: videoConfirm.resolution,
    duration: videoConfirm.duration || 15,
  }
  writeLocalVideoPrefs(prefs)
  for (const m of messages.value) {
    if (m.offer_generate_video) m.offer_generate_video = false
    if (m.offer_generate_image) m.offer_generate_image = false
  }
  videoConfirmForId.value = null
  draft.value = '请用上面的提示词直接生成一条约15秒视频'
  await send({ videoOverrides: prefs })
}

async function confirmGenerateImage() {
  if (sending.value) return
  videoConfirmForId.value = null
  for (const m of messages.value) {
    if (m.offer_generate_video) m.offer_generate_video = false
    if (m.offer_generate_image) m.offer_generate_image = false
  }
  draft.value = '请用上面的提示词直接生成图片'
  await send()
}

function optimisticMediaKind(text: string): 'image' | 'video' | 'music' {
  if (/配乐|背景音乐|BGM|bgm|音乐/.test(text)) return 'music'
  if (/视频|短片|成片|文生视频/.test(text)) return 'video'
  return 'image'
}

async function send(opts?: {
  videoOverrides?: { model?: string; aspect_ratio?: string; resolution?: string; duration?: number }
}) {
  const text = draft.value.trim()
  const files = [...pendingFiles.value]
  if ((!text && !files.length) || sending.value || !meta.value?.ready) return
  error.value = ''
  sending.value = true
  const videoOverrides = opts?.videoOverrides || null
  const maybeGenerate = looksLikeGenerateIntent(text)
  pendingHint.value = maybeGenerate ? '正在生成，请稍候…' : '思考中…'
  stopMediaPoll()
  const tempId = `tmp-${Date.now()}`
  const tempAssistantId = `tmp-a-${Date.now()}`
  const display = [
    text || (files.some((f) => isImageFile(f)) ? '请分析这些图片。' : '请根据附件内容给出建议。'),
    files.length ? `（附件：${files.map((f) => f.name).join('、')}）` : '',
  ].filter(Boolean).join('\n')
  messages.value.push({ id: tempId, role: 'user', content: display })
  if (maybeGenerate) {
    const kind = optimisticMediaKind(text)
    messages.value.push({
      id: tempAssistantId,
      role: 'assistant',
      content: kind === 'music' ? '好的，正在为你生成背景音乐。' : kind === 'video' ? '好的，正在为你生成视频。' : '好的，正在为你生成图片。',
      media: [{
        kind,
        status: 'processing',
        generation_id: 0,
      }],
    })
  }
  draft.value = ''
  pendingFiles.value = []
  clearPreviewMap()
  plusOpen.value = false
  scrollBottom()
  persistMessages()
  try {
    const threadId = await ensureThread()
    let res: ScriptAssistantChatResult
    if (files.length) {
      const attachments: Array<{ filename: string; text: string }> = []
      const leftover: File[] = []
      for (const file of files) {
        if (isImageFile(file)) {
          leftover.push(file)
          continue
        }
        try {
          attachments.push(await extractScriptAssistantLocalFile(file))
        } catch {
          leftover.push(file)
        }
      }
      if (leftover.length) {
        const form = new FormData()
        form.append('message', text)
        if (threadId) form.append('thread_id', String(threadId))
        if (meta.value.course?.current_day != null) {
          form.append('course_day', String(meta.value.course.current_day))
        }
        form.append('include_course_context', includeCourse.value ? '1' : '0')
        if (selectedDramaId.value) form.append('drama_id', String(selectedDramaId.value))
        if (selectedEpisodeId.value) form.append('episode_id', String(selectedEpisodeId.value))
        if (videoOverrides) form.append('video_overrides', JSON.stringify(videoOverrides))
        for (const file of leftover) form.append('files', file, file.name || 'file')
        for (const a of attachments) {
          form.append('attachment_texts', JSON.stringify(a))
        }
        res = await scriptAssistantAPI.chatWithFiles(form)
      } else {
        res = await scriptAssistantAPI.chat({
          message: text || '请根据附件内容给出建议。',
          thread_id: threadId,
          course_day: meta.value.course?.current_day,
          include_course_context: includeCourse.value,
          drama_id: selectedDramaId.value || null,
          episode_id: selectedEpisodeId.value || null,
          attachments,
          video_overrides: videoOverrides || undefined,
        })
      }
    } else {
      res = await scriptAssistantAPI.chat({
        message: text,
        thread_id: threadId,
        course_day: meta.value.course?.current_day,
        include_course_context: includeCourse.value,
        drama_id: selectedDramaId.value || null,
        episode_id: selectedEpisodeId.value || null,
        video_overrides: videoOverrides || undefined,
      })
    }
    activeThreadId.value = res.thread_id
    if (res.title) activeTitle.value = res.title
    // 用服务端消息替换临时气泡
    messages.value = messages.value.filter((m) => m.id !== tempAssistantId)
    messages.value.push({
      id: res.assistant_message_id || `a-${Date.now()}`,
      role: 'assistant',
      content: res.reply,
      media: res.media || [],
      offer_generate_video: !!res.offer_generate_video,
      offer_generate_image: !!res.offer_generate_image,
    })
    upsertThreadLocal({
      id: res.thread_id,
      title: activeTitle.value || '对话',
      updated_at: new Date().toISOString(),
      message_count: messages.value.length,
      preview: res.reply.slice(0, 80),
    })
    persistActive()
    persistMessages()
    scrollBottom()
    startMediaPoll()
    void refreshMessagesQuiet(res.thread_id)
    void loadMeta()
  } catch (e: any) {
    error.value = e?.message || '发送失败'
    messages.value = messages.value.filter((m) => m.id !== tempId && m.id !== tempAssistantId)
    draft.value = text
    pendingFiles.value = files
    for (const file of files) {
      if (isImageFile(file) && !pendingPreviewMap.value[fileKey(file)]) {
        pendingPreviewMap.value = {
          ...pendingPreviewMap.value,
          [fileKey(file)]: URL.createObjectURL(file),
        }
      }
    }
    persistMessages()
    // 网关超时常见：后台可能已写好带媒体的回复，拉一次会话兜底
    if (activeThreadId.value && maybeGenerate) {
      try {
        await refreshMessagesQuiet(activeThreadId.value)
        if (messages.value.some((m) => (m.media || []).length)) {
          error.value = ''
          draft.value = ''
          pendingFiles.value = []
          startMediaPoll()
        }
      } catch {
        /* ignore */
      }
    }
  } finally {
    sending.value = false
    pendingHint.value = '思考中…'
  }
}

async function clearChat() {
  if (clearing.value || !activeThreadId.value) return
  if (!confirm('确定清空当前会话的对话记录？')) return
  clearing.value = true
  error.value = ''
  try {
    await scriptAssistantAPI.clear(activeThreadId.value)
    messages.value = []
    activeTitle.value = '新对话'
    upsertThreadLocal({
      id: activeThreadId.value,
      title: '新对话',
      updated_at: new Date().toISOString(),
      message_count: 0,
      preview: '',
    })
    persistMessages()
    toast.success('已清空')
  } catch (e: any) {
    toast.error(e?.message || '清空失败')
  } finally {
    clearing.value = false
  }
}

const produceOpen = ref(false)
const produceBusy = ref(false)
const produceError = ref('')
const produceClipCount = ref(5)
const produceDurationSec = ref(15)
const produceAspect = ref<'9:16' | '16:9'>('9:16')
const produceDialogueLock = ref(true)
const produceJobId = ref('')
const produceJob = ref<any>(null)
let producePollTimer: ReturnType<typeof setInterval> | null = null

const produceSteps = computed(() => {
  const steps = produceJob.value?.steps
  if (Array.isArray(steps) && steps.length) return steps
  return [
    { key: 'import', label: '导入', status: 'pending' },
    { key: 'extract', label: '资产', status: 'pending' },
    { key: 'storyboard', label: '拆镜', status: 'pending' },
    { key: 'videos', label: '生视频', status: 'pending' },
    { key: 'compose', label: '合成', status: 'pending' },
    { key: 'merge', label: '拼接', status: 'pending' },
  ]
})
const produceDramaId = computed(() => produceJob.value?.drama_id || produceJob.value?.dramaId || '')
const produceMergedUrl = computed(() => {
  const r = produceJob.value?.result
  return r?.merged_url || r?.mergedUrl || ''
})
const produceStatusText = computed(() => {
  const s = produceJob.value?.status
  if (s === 'queued') return '排队中'
  if (s === 'running') return '进行中'
  if (s === 'completed') return '已完成'
  if (s === 'failed') return produceJob.value?.error || '失败'
  return ''
})

function stopProducePoll() {
  if (producePollTimer) {
    clearInterval(producePollTimer)
    producePollTimer = null
  }
}

async function collectProduceScript() {
  const chunks: string[] = []
  for (const file of pendingFiles.value) {
    try {
      const extracted = await extractScriptAssistantLocalFile(file)
      if (extracted?.text) chunks.push(extracted.text)
    } catch {
      /* skip unreadable attachments */
    }
  }
  if (draft.value.trim()) chunks.push(draft.value.trim())
  let text = chunks.join('\n\n').trim()
  if (text.length >= 20) return text
  const users = messages.value
    .filter((m) => m.role === 'user' && String(m.content || '').trim())
    .map((m) => String(m.content).trim())
  const last = users[users.length - 1] || ''
  if (last.length >= 20) return last
  return users.join('\n\n').trim()
}

async function refreshProduceJob() {
  if (!produceJobId.value) return
  try {
    const job = await autoProduceAPI.get(produceJobId.value)
    produceJob.value = job
    const running = job?.status === 'queued' || job?.status === 'running'
    produceBusy.value = running
    if (!running) {
      stopProducePoll()
      if (job?.status === 'completed') toast.success('一键成片完成')
      if (job?.status === 'failed') toast.error(job.error || '一键成片失败')
    }
  } catch (err: any) {
    stopProducePoll()
    produceBusy.value = false
    produceError.value = err?.message || '查询成片任务失败'
  }
}

async function startProduce() {
  produceError.value = ''
  const script = await collectProduceScript()
  if (!script || script.length < 20) {
    produceError.value = '请先在输入框粘贴剧本（至少约 20 字），或上传剧本文件'
    produceOpen.value = true
    return
  }
  const firstLine = script.split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '剧本成片'
  const title = firstLine.slice(0, 24)
  produceBusy.value = true
  try {
    const job = await autoProduceAPI.create({
      title,
      script_text: script,
      clip_count: Number(produceClipCount.value) || 5,
      duration_sec: Number(produceDurationSec.value) || 15,
      aspect_ratio: produceAspect.value,
      dialogue_lock: produceDialogueLock.value,
    })
    produceJobId.value = job.id
    produceJob.value = job
    toast.success('已开始成片')
    stopProducePoll()
    producePollTimer = setInterval(() => { void refreshProduceJob() }, 2500)
  } catch (err: any) {
    produceBusy.value = false
    produceError.value = err?.message || '创建成片任务失败'
    toast.error(produceError.value)
  }
}

function onDocClick(ev: MouseEvent) {
  const target = ev.target as HTMLElement | null
  if (!target?.closest?.('.sa-plus-wrap')) plusOpen.value = false
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  void bootstrap()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  clearPreviewMap()
  stopMediaPoll()
  stopProducePoll()
})
</script>

<style scoped>
/* 统一走 studio 主题变量；气泡文字强制继承主题前景色，避免黑底黑字 / 白底白字 */
.sa-shell {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(200px, 260px) minmax(0, 1fr);
  gap: 0;
  width: 100%;
  overflow: hidden;
  color: var(--text-0, #f7f7f7);
}

.sa-sidebar {
  min-height: 0;
  width: 260px;
  flex: 0 0 260px;
  border-right: 1px solid var(--border);
  background: var(--bg-1, #111);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--text-0, #f7f7f7);
}

.sa-sidebar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 12px;
  border-bottom: 1px solid var(--border, #2a3142);
}

.sa-thread-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sa-thread-empty {
  margin: 16px 8px;
  font-size: 13px;
}

.sa-thread-item {
  position: relative;
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-0, #f7f7f7);
  text-align: left;
  border-radius: 10px;
  padding: 10px 28px 10px 10px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sa-thread-item:hover {
  background: var(--accent-bg, rgba(76, 157, 255, 0.14));
}

.sa-thread-item.active {
  border-color: var(--border-strong, rgba(255, 255, 255, 0.14));
  background: var(--accent-bg, rgba(76, 157, 255, 0.14));
}

.sa-thread-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--text-0, #f7f7f7);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sa-thread-meta {
  font-size: 11px;
  color: var(--text-3, #737373);
}

.sa-thread-del {
  position: absolute;
  top: 6px;
  right: 6px;
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--text-3, #737373);
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  padding: 2px 4px;
  opacity: 0;
}

.sa-thread-item:hover .sa-thread-del,
.sa-thread-item.active .sa-thread-del {
  opacity: 1;
}

.sa-main {
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 16px 16px;
}

.sa-hero {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  min-height: 36px;
  flex-wrap: wrap;
}
.sa-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--text-0, #f7f7f7);
  white-space: nowrap;
}
.sa-hero-actions {
  display: flex;
  gap: 4px;
  flex-wrap: nowrap;
  margin-left: auto;
  flex-shrink: 0;
}
.sa-pill {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  color: var(--text-2, #a8a8a8);
  background: var(--bg-2, #1c1c1c);
  white-space: nowrap;
}
.sa-pill-clip {
  max-width: 22ch;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sa-pill.on {
  color: var(--accent-text, #5ddcff);
  border-color: transparent;
  background: var(--accent-bg, rgba(76, 157, 255, 0.14));
}
.sa-pill-usage {
  color: var(--text-2, #a8a8a8);
  cursor: help;
}
.sa-offer-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.sa-video-confirm {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-2, #1c1c1c);
}
.sa-video-confirm-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-0, #f7f7f7);
}
.sa-video-confirm-label {
  font-size: 12px;
  color: var(--text-2, #a8a8a8);
}
.sa-video-confirm-select {
  appearance: none;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-1, #141414);
  color: var(--text-0, #f7f7f7);
  padding: 8px 10px;
  font-size: 13px;
}
.sa-video-confirm-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sa-chip {
  appearance: none;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-1, #d4d4d4);
  border-radius: 999px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
}
.sa-chip.active {
  color: var(--accent-text, #5ddcff);
  border-color: transparent;
  background: var(--accent-bg, rgba(76, 157, 255, 0.14));
}
.sa-video-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}
.sa-chat {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
  color: var(--text-0, #f7f7f7);
}
.sa-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sa-empty {
  margin: auto;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  color: var(--text-3, #737373);
}
.sa-suggest {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg-2, #1c1c1c);
  color: var(--text-0, #f7f7f7);
  border-radius: 10px;
  padding: 10px 12px;
  max-width: 420px;
  text-align: left;
  cursor: pointer;
  line-height: 1.4;
}
.sa-suggest:hover:not(:disabled) {
  border-color: var(--border-strong);
  background: var(--bg-hover, #222);
}
.sa-bubble {
  max-width: min(92%, 640px);
  border-radius: 14px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  background: var(--bg-2, #1c1c1c);
  color: var(--text-0, #f7f7f7);
}
.sa-bubble.user {
  align-self: flex-end;
  background: var(--accent-bg, rgba(76, 157, 255, 0.14));
  border-color: transparent;
  color: var(--text-0, #f7f7f7);
}
.sa-bubble.assistant {
  align-self: flex-start;
  background: var(--bg-2, #1c1c1c);
  color: var(--text-0, #f7f7f7);
}
.sa-bubble.pending {
  color: var(--text-2, #a8a8a8);
}
.sa-bubble header {
  font-size: 11px;
  color: var(--text-3, #737373);
  margin-bottom: 4px;
}
.sa-content {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: inherit;
  line-height: 1.55;
  font-size: 14px;
  color: var(--text-0, #f7f7f7);
  -webkit-text-fill-color: var(--text-0, #f7f7f7);
}
.sa-media {
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sa-media-item {
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--border, #2a3142);
  background: #0b0e14;
}
.sa-media-image,
.sa-media-video {
  display: block;
  width: 100%;
  max-height: 420px;
  object-fit: contain;
  background: #000;
}
.sa-media-audio-wrap {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.sa-media-audio-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.sa-media-audio {
  width: 100%;
}
.sa-media-status {
  margin: 0;
  padding: 12px;
  font-size: 13px;
}
.sa-media-status.fail {
  color: #ff8e8e;
}
.sa-media-pending {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 14px;
  min-height: 72px;
}
.sa-media-spinner {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--accent, #09caf5) 30%, transparent);
  border-top-color: var(--accent, #09caf5);
  animation: sa-spin 0.8s linear infinite;
  flex: 0 0 auto;
}
@keyframes sa-spin {
  to { transform: rotate(360deg); }
}
.sa-composer {
  border-top: 0;
  padding: 8px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 0 0 auto;
  background: transparent;
  color: var(--text-0, #f7f7f7);
}
.sa-composer-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 8px;
  border: 1px solid var(--border, #e6e8eb);
  border-radius: 20px;
  background: var(--bg-0, #fff);
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.06);
}
.sa-attach-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 2px 2px 6px;
}
.sa-attach-card {
  position: relative;
  display: flex;
  align-items: center;
  max-width: 180px;
  min-height: 56px;
  padding: 6px 28px 6px 8px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-2, #f6f7f9);
}
.sa-attach-card.image {
  padding: 0;
  width: 72px;
  height: 72px;
  max-width: 72px;
  overflow: hidden;
}
.sa-attach-thumb {
  display: block;
  width: 72px;
  height: 72px;
  object-fit: cover;
}
.sa-attach-file {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--text-1);
}
.sa-file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}
.sa-attach-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  cursor: pointer;
  font-size: 12px;
  line-height: 18px;
  padding: 0;
}
.sa-quick-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.sa-quick-chip {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg-2, #f6f7f9);
  color: var(--text-0);
  border-radius: 999px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
.sa-file-input-hidden {
  position: absolute;
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
}
.sa-input {
  width: 100%;
  resize: none;
  min-height: 52px;
  max-height: 180px;
  border-radius: 0;
  border: 0;
  background: transparent;
  color: var(--text-0, #f7f7f7);
  -webkit-text-fill-color: var(--text-0, #f7f7f7);
  caret-color: var(--text-0, #f7f7f7);
  padding: 4px 4px 2px;
  font: inherit;
  line-height: 1.5;
  outline: none;
  box-shadow: none;
}
.sa-input::placeholder {
  color: var(--text-3, #8b8f97);
  -webkit-text-fill-color: var(--text-3, #8b8f97);
  opacity: 1;
}
.sa-composer-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sa-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}
.sa-plus-wrap {
  position: relative;
}
.sa-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-1);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.sa-icon-btn:hover:not(:disabled),
.sa-icon-btn.on {
  background: var(--bg-2, #f3f4f6);
}
.sa-icon-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.sa-plus-menu {
  position: absolute;
  left: 0;
  bottom: calc(100% + 8px);
  min-width: 148px;
  padding: 6px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-0, #fff);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sa-plus-item {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--text-0);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}
.sa-plus-item:hover:not(:disabled) {
  background: var(--bg-2, #f3f4f6);
}
.sa-chip {
  appearance: none;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-1);
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
}
.sa-chip.on {
  border-color: color-mix(in srgb, var(--accent, #09caf5) 55%, var(--border));
  color: var(--accent-text, #05a3c5);
  background: color-mix(in srgb, var(--accent, #09caf5) 10%, transparent);
}
.sa-project-pick {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
.sa-project-select {
  max-width: 148px;
  padding: 4px 8px;
  font-size: 12px;
}
.sa-send-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}
.sa-count {
  font-size: 11px;
}
.sa-send-btn {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: #111;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.sa-send-btn:disabled {
  opacity: 0.28;
  cursor: not-allowed;
}
.sa-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--text-2, #a8a8a8);
  margin-right: auto;
}
.sa-error {
  margin: 0;
  color: var(--error, #ff6b81);
  font-size: 13px;
}
.sa-produce {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-2, #1c1c1c);
}
.sa-produce-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
}
.sa-produce-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.sa-produce-row label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
}
.sa-produce-num,
.sa-produce-select {
  width: 72px;
  padding: 4px 8px;
  font-size: 12px;
}
.sa-produce-select { width: 108px; }
.sa-produce-pipe {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sa-pipe-step {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-3, #2a2a2a);
  color: var(--text-2);
}
.sa-pipe-step.st-running { color: #fff; background: var(--accent); }
.sa-pipe-step.st-done { color: #fff; background: var(--success, #2d7a48); }
.sa-pipe-step.st-error { color: #fff; background: var(--error); }
.sa-produce-status {
  margin: 0;
  font-size: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.sa-produce-link {
  color: var(--accent-text, #5ddcff);
  text-decoration: none;
}

@media (max-width: 900px) {
  .sa-shell {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
    overflow-y: auto;
  }
  .sa-sidebar {
    width: 100%;
    flex: 0 0 auto;
    max-height: 180px;
    border-right: 0;
    border-bottom: 1px solid var(--border);
  }
  .sa-thread-list {
    flex-direction: row;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .sa-thread-item {
    min-width: 160px;
  }
  .sa-title { font-size: 20px; }
  .sa-file-hint { display: none; }
}
</style>

<style>
/* 必须非 scoped。写在 scoped 里的 :global(html) 会被编译成作用在整个 html 上，站内跳转后深色字会漏到别的页。 */
html[data-theme="light"] .sa-shell,
html[data-theme="light"] .sa-sidebar,
html[data-theme="light"] .sa-chat,
html[data-theme="light"] .sa-composer,
html[data-theme="light"] .sa-title {
  color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-bubble,
html[data-theme="light"] .sa-bubble.assistant {
  background: var(--bg-0, #ffffff);
  border-color: var(--border, #dbe4f0);
  color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-bubble.user {
  background: var(--accent-bg, rgba(76, 125, 255, 0.12));
  color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-content {
  color: var(--text-0, #0a0a0a);
  -webkit-text-fill-color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-input {
  background: transparent;
  color: var(--text-0, #0a0a0a);
  -webkit-text-fill-color: var(--text-0, #0a0a0a);
  caret-color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-composer-card,
html[data-theme="light"] .sa-plus-menu {
  background: #fff;
  border-color: #e6e8eb;
}
html:not([data-theme="light"]) .sa-composer-card,
html:not([data-theme="light"]) .sa-plus-menu {
  background: #1c1c1c;
  border-color: #2c2e33;
  box-shadow: none;
}
html:not([data-theme="light"]) .sa-send-btn {
  background: #f4f4f5;
  color: #111;
}
html:not([data-theme="light"]) .sa-attach-card,
html:not([data-theme="light"]) .sa-quick-chip {
  background: #262626;
}
html[data-theme="light"] .sa-suggest {
  background: var(--bg-0, #ffffff);
  color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-pill {
  background: var(--bg-2, #eef3f9);
  color: var(--text-2, #1a1a1a);
}
html[data-theme="light"] .sa-thread-item,
html[data-theme="light"] .sa-thread-title {
  color: var(--text-0, #0a0a0a);
}
html[data-theme="light"] .sa-produce {
  background: var(--bg-1, #f8fbff);
}
</style>
