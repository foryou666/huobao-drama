<template>
  <div class="mt-player-page">
    <div class="mt-player-top">
      <div class="mt-player-top-left">
        <strong>{{ fileLabel }}</strong>
        <span class="mt-badge">分享审片</span>
        <span v-if="bundle && !locked" class="mt-badge" :class="bundle.submission?.status || 'pending'">{{ statusLabel(bundle.submission?.status) }}</span>
      </div>
      <div class="mt-player-top-right">
        <span style="color:var(--mt-text-3);font-size:12px">{{ locked ? '需要密码' : (canComment ? '可播放 · 可批注' : '仅可查看') }}</span>
        <a v-if="!locked && bundle?.allow_download && submission?.video_url" class="mt-btn" :href="mediaUrl(submission.video_url)" target="_blank" rel="noopener">下载</a>
      </div>
    </div>

    <div v-if="error" class="mt-empty">{{ error }}</div>
    <div v-else-if="loading" class="mt-empty">加载中…</div>
    <div v-else-if="locked" class="mt-empty" style="max-width:360px;margin:80px auto;text-align:left">
      <h3 style="margin:0 0 12px">输入分享密码</h3>
      <input v-model="password" class="mt-search" style="width:100%;margin-bottom:12px" type="password" placeholder="密码" @keydown.enter.prevent="unlock">
      <button type="button" class="mt-btn mt-btn-primary" :disabled="saving" @click="unlock">进入审片</button>
    </div>
    <div v-else class="mt-player-body">
      <div class="mt-player-stage">
        <div v-if="submission" class="mt-player-frame" ref="frameRef">
          <video
            ref="videoRef"
            :src="mediaUrl(submission.video_url)"
            :autoplay="!!bundle?.enable_autoplay"
            @timeupdate="onTimeUpdate"
            @loadedmetadata="onMeta"
            @click="togglePlay"
          />
          <div v-if="watermarkText" class="mt-wm">{{ watermarkText }}</div>
          <canvas
            ref="drawRef"
            class="mt-draw-layer"
            :class="{ active: drawEnabled && canComment }"
            @pointerdown="onDrawDown"
            @pointermove="onDrawMove"
            @pointerup="onDrawUp"
            @pointerleave="onDrawUp"
          />
        </div>

        <div v-if="submission" class="mt-player-controls">
          <button type="button" class="mt-btn" @click="togglePlay">{{ playing ? '暂停' : '播放' }}</button>
          <button type="button" class="mt-btn" style="width:32px;padding:0" title="上一帧" @click="stepFrame(-1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6L9 12l5.5 6" /></svg>
          </button>
          <button type="button" class="mt-btn" style="width:32px;padding:0" title="下一帧" @click="stepFrame(1)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6L15 12l-5.5 6" /></svg>
          </button>
          <span class="mono" style="color:var(--mt-text-2);font-size:12px">{{ formatClock(currentTime) }} / {{ formatClock(duration) }}</span>
          <div class="mt-timeline" ref="timelineRef">
            <div class="mt-timeline-pins">
              <button
                v-for="(c, idx) in rootComments"
                :key="'pin-' + c.id"
                type="button"
                class="mt-pin"
                :class="{
                  resolved: c.resolved,
                  active: activeCommentId === c.id || Math.abs(currentTime - Number(c.time_sec || 0)) < 0.35,
                  drawing: !!c.drawing_json,
                }"
                :style="{ left: markerPct(c.time_sec) }"
                @click.stop="onPinClick(c)"
                @mouseenter="hoverPinId = c.id"
                @mouseleave="hoverPinId = null"
              >
                <span class="mt-pin-head">{{ idx + 1 }}</span>
                <span class="mt-pin-point" />
                <div v-if="hoverPinId === c.id" class="mt-pin-card">
                  <div class="mt-pin-card-time">{{ formatClock(c.time_sec) }}</div>
                  <div class="mt-pin-card-body">{{ c.body || (c.drawing_json ? '圈点批注' : '批注') }}</div>
                  <div class="mt-pin-card-meta">{{ c.author_name || '访客' }}{{ c.resolved ? ' · 已解决' : '' }}</div>
                </div>
              </button>
            </div>
            <div class="mt-timeline-track" @pointerdown.prevent="onTimelinePointer">
              <div class="mt-timeline-fill" :style="{ width: markerPct(currentTime) }" />
              <div class="mt-timeline-thumb" :style="{ left: markerPct(currentTime) }" />
            </div>
          </div>
          <button type="button" class="mt-btn" @click="exportAnnotatedFrame">导出帧</button>
        </div>

        <div v-if="(bundle?.system_shots || []).length" class="mt-shot-strip">
          <div class="mt-material-head">
            <span class="mt-material-title">本集素材</span>
            <span class="mt-material-sub">仅供对照，不参与审片</span>
          </div>
          <div class="mt-material-row">
            <button
              v-for="shot in bundle?.system_shots || []"
              :key="shot.storyboard_id"
              type="button"
              class="mt-shot-chip"
              :class="{ muted: !shot.has_video }"
              :disabled="!shot.has_video"
              @click="previewShot = shot"
            >
              <img v-if="shot.thumbnail_url" :src="mediaUrl(shot.thumbnail_url)" alt="">
              <span>镜{{ shot.storyboard_number }}</span>
            </button>
          </div>
        </div>
        <div v-if="previewShot?.video_url" style="padding:8px 12px;background:#0e1015;border-top:1px solid var(--mt-border)">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:12px;color:var(--mt-text-3)">
            <span>素材预览 · 镜{{ previewShot.storyboard_number }}</span>
            <button type="button" class="mt-btn" style="padding:2px 8px" @click="previewShot = null">关闭</button>
          </div>
          <video :src="mediaUrl(previewShot.video_url)" controls style="width:100%;max-height:180px;background:#000;border-radius:8px" />
        </div>
      </div>

      <aside class="mt-comment-side">
        <div class="mt-comment-tabs">
          <button type="button" class="active">批注</button>
        </div>
        <div class="mt-comment-list">
          <div v-if="!comments.length" class="mt-empty" style="padding:24px 8px">暂无批注</div>
          <div
            v-for="c in comments"
            :key="c.id"
            class="mt-comment-item"
            :class="{ resolved: c.resolved }"
          >
            <div class="mt-comment-head">
              <span class="mt-comment-avatar">{{ (c.author_name || '访客').slice(0, 1) }}</span>
              <div class="mt-comment-meta">
                <span class="mt-comment-author">{{ c.author_name || '访客' }}</span>
                <button type="button" class="mt-comment-time" @click="seekTo(c.time_sec)">{{ formatClock(c.time_sec) }}</button>
              </div>
            </div>
            <div class="mt-comment-body">{{ c.body }}</div>
            <div v-if="c.drawing_json || (c.tags || []).length" class="mt-comment-tags">
              <span v-if="c.drawing_json" class="mt-badge warn">圈点</span>
              <span v-for="t in (c.tags || [])" :key="t" class="mt-badge material">{{ t }}</span>
            </div>
          </div>
        </div>

        <div v-if="canComment" class="mt-comment-composer">
          <div class="mt-tool-row">
            <button type="button" class="mt-tool" :class="{ active: tool === 'pen' }" title="画笔" @click="setTool('pen')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.2-1.2L19 8l-3-3L5.2 15.8z" /><path d="M14.5 5.5l3 3" /></svg>
            </button>
            <button type="button" class="mt-tool" :class="{ active: tool === 'arrow' }" title="箭头" @click="setTool('arrow')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19L19 5" /><path d="M11.5 5H19v7.5" /></svg>
            </button>
            <button type="button" class="mt-tool" :class="{ active: tool === 'rect' }" title="矩形" @click="setTool('rect')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="6" width="16" height="12" rx="1.6" /></svg>
            </button>
            <button type="button" class="mt-tool" :class="{ active: tool === 'ellipse' }" title="圆形" @click="setTool('ellipse')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="12" rx="7.5" ry="6.5" /></svg>
            </button>
            <button type="button" class="mt-tool" title="撤销一笔" :disabled="!draftStrokes.length" @click="undoDraftStroke">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7L4.5 11.5 9 16" /><path d="M4.5 11.5h9a5 5 0 015 5V19" /></svg>
            </button>
            <button type="button" class="mt-tool" title="清除圈点" @click="clearDraftDrawing">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7.2" /><path d="M9.6 9.6l4.8 4.8M14.4 9.6l-4.8 4.8" /></svg>
            </button>
            <label class="mt-color-field" title="圈点颜色">
              <input v-model="drawColor" type="color">
              <span class="mt-color-dot" :style="{ background: drawColor }"></span>
            </label>
            <select v-model.number="lineWidth" class="mt-select" style="width:64px" title="线宽">
              <option :value="1">细</option>
              <option :value="2">中</option>
              <option :value="4">粗</option>
            </select>
          </div>
          <input v-model="guestName" class="mt-search" style="width:100%;margin-bottom:8px" placeholder="你的昵称（可选）">
          <textarea v-model="draft" class="mt-comment-input" placeholder="写批注…" @keydown.ctrl.enter.prevent="sendComment" />
          <div style="display:flex;justify-content:flex-end">
            <button
              type="button"
              class="mt-btn mt-btn-primary"
              :disabled="saving || (!draft.trim() && !draftStrokes.length)"
              @click="sendComment"
            >发送</button>
          </div>
        </div>
        <div v-else class="mt-comment-composer" style="color:var(--mt-text-3);font-size:12px">此链接仅可查看，不可批注</div>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { reviewAPI } from '~/composables/useApi'

definePageMeta({ layout: 'review' })

const route = useRoute()
const token = computed(() => String(route.params.token || ''))

const loading = ref(true)
const saving = ref(false)
const error = ref('')
const locked = ref(false)
const password = ref('')
const bundle = ref(null)
const comments = ref([])
const draft = ref('')
const guestName = ref('')
const currentTime = ref(0)
const duration = ref(0)
const playing = ref(false)
const previewShot = ref(null)
const videoRef = ref(null)
const drawRef = ref(null)
const frameRef = ref(null)
const timelineRef = ref(null)
const hoverPinId = ref(null)
const activeCommentId = ref(null)
let timelineDragging = false

const tool = ref('pen')
const drawColor = ref('#09caf5')
const lineWidth = ref(2)
const draftStrokes = ref([])
let drawing = false
let currentStroke = null

const submission = computed(() => bundle.value?.submission || null)
const canComment = computed(() => !!bundle.value?.can_comment && !locked.value)
const watermarkText = computed(() => bundle.value?.watermark_text || '')
const drawEnabled = computed(() => canComment.value && ['pen', 'arrow', 'rect', 'ellipse'].includes(tool.value))
const fileLabel = computed(() => submission.value?.title || bundle.value?.share?.title || `第${bundle.value?.episode?.episode_number || '?'}集`)
const rootComments = computed(() => (comments.value || []).filter(c => !c.parent_id))

function mediaUrl(url) {
  if (!url) return ''
  const s = String(url)
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s
  return `/${s}`
}

function formatClock(sec) {
  const n = Math.max(0, Math.floor(Number(sec) || 0))
  const m = Math.floor(n / 60)
  const s = n % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function markerPct(sec) {
  const d = Math.max(Number(duration.value) || 0, 0.1)
  const t = Math.max(0, Number(sec) || 0)
  return `${Math.min(100, (t / d) * 100)}%`
}

function seekFromClientX(clientX) {
  const el = timelineRef.value?.querySelector?.('.mt-timeline-track') || timelineRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(rect.width, 1)))
  const d = Math.max(Number(duration.value) || 0, 0.1)
  seekTo(ratio * d)
}

function onTimelinePointer(e) {
  timelineDragging = true
  seekFromClientX(e.clientX)
  const move = (ev) => seekFromClientX(ev.clientX)
  const up = () => {
    timelineDragging = false
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
}

function onPinClick(c) {
  activeCommentId.value = c.id
  seekTo(c.time_sec)
}

function statusLabel(status) {
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  return '待审阅'
}

function onTimeUpdate() {
  currentTime.value = videoRef.value?.currentTime || 0
  playing.value = !videoRef.value?.paused
  redrawAll()
}

function onMeta() {
  duration.value = videoRef.value?.duration || 0
  syncCanvasSize()
  redrawAll()
}

function togglePlay() {
  const el = videoRef.value
  if (!el) return
  if (el.paused) el.play()
  else el.pause()
}

function stepFrame(dir) {
  if (!videoRef.value) return
  videoRef.value.currentTime = Math.max(0, (videoRef.value.currentTime || 0) + dir * (1 / 24))
}

function seekTo(sec) {
  if (!videoRef.value) return
  videoRef.value.currentTime = Math.max(0, Number(sec) || 0)
  redrawAll()
}

function setTool(next) {
  tool.value = tool.value === next ? '' : next
}

function syncCanvasSize() {
  const canvas = drawRef.value
  const video = videoRef.value
  if (!canvas || !video) return
  const rect = video.getBoundingClientRect()
  const frame = frameRef.value?.getBoundingClientRect()
  if (!frame) return
  canvas.width = Math.max(1, Math.round(rect.width))
  canvas.height = Math.max(1, Math.round(rect.height))
  canvas.style.width = `${rect.width}px`
  canvas.style.height = `${rect.height}px`
  canvas.style.left = `${rect.left - frame.left}px`
  canvas.style.top = `${rect.top - frame.top}px`
  canvas.style.right = 'auto'
  canvas.style.bottom = 'auto'
}

function pointerPos(e) {
  const canvas = drawRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return {
    x: (e.clientX - rect.left) / rect.width,
    y: (e.clientY - rect.top) / rect.height,
  }
}

function onDrawDown(e) {
  if (!drawEnabled.value) return
  drawing = true
  currentStroke = {
    tool: tool.value,
    color: drawColor.value,
    width: lineWidth.value,
    points: [pointerPos(e)],
  }
  drawRef.value?.setPointerCapture?.(e.pointerId)
}

function onDrawMove(e) {
  if (!drawing || !currentStroke) return
  const p = pointerPos(e)
  if (currentStroke.tool === 'pen') currentStroke.points.push(p)
  else currentStroke.points = [currentStroke.points[0], p]
  redrawAll(currentStroke)
}

function onDrawUp() {
  if (!drawing || !currentStroke) return
  drawing = false
  if (currentStroke.points.length >= 1) draftStrokes.value = [...draftStrokes.value, currentStroke]
  currentStroke = null
  redrawAll()
}

function clearDraftDrawing() {
  draftStrokes.value = []
  redrawAll()
}

function undoDraftStroke() {
  draftStrokes.value = draftStrokes.value.slice(0, -1)
  redrawAll()
}

function drawStroke(ctx, stroke, w, h) {
  if (!stroke?.points?.length) return
  ctx.strokeStyle = stroke.color || '#09caf5'
  ctx.fillStyle = stroke.color || '#09caf5'
  ctx.lineWidth = Math.max(1, Number(stroke.width) || 2)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const pts = stroke.points.map(p => ({ x: p.x * w, y: p.y * h }))
  if (stroke.tool === 'pen') {
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()
    return
  }
  const a = pts[0]
  const b = pts[pts.length - 1] || a
  if (stroke.tool === 'rect') {
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)
  } else if (stroke.tool === 'ellipse') {
    ctx.beginPath()
    ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else if (stroke.tool === 'arrow') {
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    const ang = Math.atan2(b.y - a.y, b.x - a.x)
    const len = 8 + ctx.lineWidth * 2
    ctx.beginPath()
    ctx.moveTo(b.x, b.y)
    ctx.lineTo(b.x - len * Math.cos(ang - 0.4), b.y - len * Math.sin(ang - 0.4))
    ctx.lineTo(b.x - len * Math.cos(ang + 0.4), b.y - len * Math.sin(ang + 0.4))
    ctx.closePath()
    ctx.fill()
  }
}

function redrawAll(extra = null) {
  const canvas = drawRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const t = currentTime.value
  for (const c of comments.value) {
    if (!c.drawing_json) continue
    if (Math.abs(Number(c.time_sec) - t) > 0.35) continue
    try {
      const strokes = JSON.parse(c.drawing_json)
      ;(strokes || []).forEach(s => drawStroke(ctx, s, canvas.width, canvas.height))
    } catch { /* ignore */ }
  }
  draftStrokes.value.forEach(s => drawStroke(ctx, s, canvas.width, canvas.height))
  if (extra) drawStroke(ctx, extra, canvas.width, canvas.height)
}

function exportAnnotatedFrame() {
  const video = videoRef.value
  if (!video) return
  syncCanvasSize()
  redrawAll()
  const w = video.videoWidth || drawRef.value?.width || 1280
  const h = video.videoHeight || drawRef.value?.height || 720
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')
  if (!ctx) return
  try {
    ctx.drawImage(video, 0, 0, w, h)
  } catch {
    toast.error('无法截取视频帧')
    return
  }
  if (drawRef.value) ctx.drawImage(drawRef.value, 0, 0, w, h)
  const a = document.createElement('a')
  a.href = out.toDataURL('image/png')
  a.download = `share-review-${formatClock(currentTime.value).replace(':', 'm')}s.png`
  a.click()
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const saved = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(`opc_share_pw_${token.value}`) : ''
    const res = await reviewAPI.publicBundle(token.value, saved || null)
    bundle.value = res
    locked.value = !!res?.locked
    comments.value = res?.comments || []
    if (!locked.value) {
      await nextTick()
      syncCanvasSize()
      redrawAll()
    }
  } catch (err) {
    error.value = err?.message || '分享链接无效或已失效'
  } finally {
    loading.value = false
  }
}

async function unlock() {
  saving.value = true
  error.value = ''
  try {
    const res = await reviewAPI.unlockPublic(token.value, password.value)
    if (res?.locked) throw new Error('密码错误')
    bundle.value = res
    locked.value = false
    comments.value = res?.comments || []
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`opc_share_pw_${token.value}`, password.value)
    }
    await nextTick()
    syncCanvasSize()
    redrawAll()
  } catch (err) {
    toast.error(err?.message || '密码错误')
  } finally {
    saving.value = false
  }
}

async function sendComment() {
  if (!canComment.value) return
  const body = draft.value.trim()
  const drawing_json = draftStrokes.value.length ? JSON.stringify(draftStrokes.value) : null
  if (!body && !drawing_json) return
  saving.value = true
  try {
    const saved = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(`opc_share_pw_${token.value}`) : ''
    await reviewAPI.publicComment(token.value, {
      time_sec: videoRef.value?.currentTime ?? currentTime.value,
      body,
      drawing_json,
      author_name: guestName.value.trim() || null,
      password: saved || password.value || null,
    })
    draft.value = ''
    draftStrokes.value = []
    const res = await reviewAPI.publicBundle(token.value, saved || password.value || null)
    comments.value = res?.comments || []
    redrawAll()
  } catch (err) {
    toast.error(err?.message || '批注失败')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  if (typeof localStorage !== 'undefined') {
    guestName.value = localStorage.getItem('opc_review_guest_name') || ''
  }
  load()
  window.addEventListener('resize', syncCanvasSize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', syncCanvasSize)
})
watch(guestName, (v) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem('opc_review_guest_name', v || '')
})
watch(token, load)
</script>

<style scoped>
.mt-wm {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: grid;
  place-items: center;
  font-size: 28px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.18);
  transform: rotate(-18deg);
  user-select: none;
  z-index: 2;
}
</style>
