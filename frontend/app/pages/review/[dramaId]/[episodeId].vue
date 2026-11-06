<template>
  <div class="mt-player-page">
    <div class="mt-player-top">
      <div class="mt-player-top-left">
        <button type="button" class="mt-btn mt-btn-ghost" @click="goBack">←</button>
        <strong>{{ fileLabel }}</strong>
        <select v-if="submissions.length" class="mt-search" style="min-width:auto;width:90px" :value="activeId" @change="onVersionChange">
          <option v-for="s in submissions" :key="s.id" :value="s.id">v{{ s.version }}</option>
        </select>
        <span v-if="active && !isLatest" class="mt-badge warn">不是最新版本</span>
      </div>
      <div class="mt-player-top-right">
        <span class="mt-badge" :class="active?.status || 'pending'" :style="statusStyle(active?.status)">{{ statusLabel(active?.status) }}</span>
        <select class="mt-search" style="min-width:auto;width:120px" :disabled="!active || saving" :value="active?.status || 'pending'" @change="onStatusSelect">
          <option v-for="s in statuses" :key="s.key" :value="s.key">{{ s.label }}</option>
        </select>
        <input v-model="colorMark" type="color" title="颜色标记" style="width:32px;height:32px;border:none;background:transparent" @change="saveColorMark">
        <button type="button" class="mt-btn" :class="{ active: compareMode }" :disabled="submissions.length < 2" @click="toggleCompare">对比</button>
        <button type="button" class="mt-btn" :disabled="!active" @click="exportOpinions">导出意见</button>
        <button type="button" class="mt-btn" :disabled="!active || flowBusy" @click="openFlowStart">发起流程</button>
        <button type="button" class="mt-btn" :disabled="!active?.video_url" @click="downloadActive">下载</button>
        <button type="button" class="mt-btn" :disabled="!active || shareBusy" @click="shareOpen = true">分享</button>
        <button type="button" class="mt-btn" :disabled="!active || saving" @click="moveToTrash">删除</button>
      </div>
    </div>

    <div v-if="flowOpen" class="mt-share-modal" @click.self="flowOpen = false">
      <div class="mt-share-dialog" style="max-width:440px">
        <h3 style="margin:0 0 12px;font-size:16px">发起审片流程</h3>
        <div class="mt-share-form-row">
          <label>模板</label>
          <select v-model.number="flowTemplateId" class="mt-search" style="min-width:180px">
            <option v-for="f in flowTemplates" :key="f.id" :value="f.id">{{ f.name }}{{ f.is_default ? '（默认）' : '' }}</option>
          </select>
        </div>
        <div class="mt-share-form-row" style="align-items:flex-start">
          <label>审批人</label>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:160px;overflow:auto;flex:1">
            <label v-for="m in opcMembers" :key="m.user_id" style="display:flex;gap:8px;align-items:center;font-size:13px">
              <input v-model="flowAssigneeIds" type="checkbox" :value="m.user_id">
              {{ m.display_name || m.username }}
            </label>
            <span v-if="!opcMembers.length" style="color:var(--mt-text-3)">暂无 OPC 成员</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
          <button type="button" class="mt-btn" @click="flowOpen = false">取消</button>
          <button type="button" class="mt-btn mt-btn-primary" :disabled="flowBusy" @click="startFlow">发起</button>
        </div>
      </div>
    </div>

    <div v-if="shareOpen" class="mt-share-modal" @click.self="shareOpen = false">
      <div class="mt-share-dialog" style="max-width:440px">
        <h3 style="margin:0 0 12px;font-size:16px">创建免登分享</h3>
        <div class="mt-share-form-row">
          <label>版本</label>
          <strong>v{{ active?.version }} · {{ fileLabel }}</strong>
        </div>
        <div class="mt-share-form-row">
          <label>权限</label>
          <select v-model="sharePermission" class="mt-search" style="min-width:140px">
            <option value="comment">可批注</option>
            <option value="view">仅查看</option>
          </select>
        </div>
        <div class="mt-share-form-row">
          <label>有效期</label>
          <select v-model="shareExpires" class="mt-search" style="min-width:140px">
            <option value="7">7 天</option>
            <option value="30">30 天</option>
            <option value="90">90 天</option>
            <option value="0">永久</option>
          </select>
        </div>
        <div class="mt-share-form-row">
          <label>密码</label>
          <input v-model="sharePassword" class="mt-search" style="min-width:140px" placeholder="可选">
        </div>
        <div class="mt-share-form-row">
          <label>水印</label>
          <input v-model="shareWatermark" class="mt-search" style="min-width:140px" placeholder="开启后显示的文字">
          <label style="display:flex;align-items:center;gap:4px;margin-left:8px"><input v-model="shareEnableWatermark" type="checkbox">启用</label>
        </div>
        <div class="mt-share-form-row">
          <label>选项</label>
          <label style="display:flex;align-items:center;gap:4px"><input v-model="shareAllowDownload" type="checkbox">允许下载</label>
          <label style="display:flex;align-items:center;gap:4px;margin-left:10px"><input v-model="shareAutoplay" type="checkbox">自动播放</label>
        </div>
        <div class="mt-share-form-row">
          <label>浏览上限</label>
          <input v-model="shareMaxViews" class="mt-search" style="min-width:140px" type="number" min="0" placeholder="0=不限">
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
          <button type="button" class="mt-btn" @click="shareOpen = false">取消</button>
          <button type="button" class="mt-btn mt-btn-primary" :disabled="shareBusy" @click="createAndCopyShare">
            {{ shareBusy ? '创建中…' : '创建并复制' }}
          </button>
        </div>
      </div>
    </div>

    <div class="mt-player-body">
      <div class="mt-player-stage">
        <p v-if="!bundle?.has_system_shots" class="mt-hint" style="margin:12px">
          {{ bundle?.system_shots_hint || '本集暂无系统生成素材（仅供对照，不参与审片）' }}
        </p>
        <div v-if="compareMode && compareTarget" class="mt-compare-row">
          <div class="mt-player-frame">
            <div class="mt-compare-label">当前 v{{ active?.version }}</div>
            <video :src="mediaUrl(active?.video_url)" controls />
          </div>
          <div class="mt-player-frame">
            <div class="mt-compare-label">对比
              <select class="mt-search" style="min-width:auto;width:80px;margin-left:6px" v-model="compareId">
                <option v-for="s in compareOptions" :key="s.id" :value="s.id">v{{ s.version }}</option>
              </select>
            </div>
            <video :src="mediaUrl(compareTarget.video_url)" controls />
          </div>
        </div>
        <div v-else-if="active" class="mt-player-frame" ref="frameRef">
          <video
            ref="videoRef"
            :src="mediaUrl(active.video_url)"
            @timeupdate="onTimeUpdate"
            @loadedmetadata="onMeta"
            @click="togglePlay"
          />
          <canvas
            ref="drawRef"
            class="mt-draw-layer"
            :class="{ active: drawEnabled }"
            @pointerdown="onDrawDown"
            @pointermove="onDrawMove"
            @pointerup="onDrawUp"
            @pointerleave="onDrawUp"
          />
        </div>
        <div v-else class="mt-empty">请先上传整集成片</div>

        <div v-if="active" class="mt-player-controls">
          <button type="button" class="mt-btn" @click="togglePlay">{{ playing ? '暂停' : '播放' }}</button>
          <button type="button" class="mt-btn" @click="stepFrame(-1)">‹</button>
          <button type="button" class="mt-btn" @click="stepFrame(1)">›</button>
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
                  <div class="mt-pin-card-meta">{{ c.author_name || '审片人' }}{{ c.resolved ? ' · 已解决' : '' }}</div>
                </div>
              </button>
            </div>
            <div
              class="mt-timeline-track"
              @pointerdown.prevent="onTimelinePointer"
            >
              <div class="mt-timeline-fill" :style="{ width: markerPct(currentTime) }" />
              <div class="mt-timeline-thumb" :style="{ left: markerPct(currentTime) }" />
            </div>
          </div>
          <button type="button" class="mt-btn" title="导出当前帧+圈点" @click="exportAnnotatedFrame">导出帧</button>
        </div>

        <div class="mt-shot-strip">
          <div class="mt-material-head">
            <span class="mt-material-title">本集素材</span>
            <span class="mt-material-sub">系统生成镜头，仅供对照，不参与审片</span>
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
              <span>镜{{ shot.storyboard_number }}{{ shot.has_video ? '' : ' · 无成片' }}</span>
            </button>
            <div v-if="!(bundle?.system_shots || []).length" style="color:var(--mt-text-3);font-size:12px;padding:8px">暂无本集素材</div>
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
          <button type="button" :class="{ active: sideTab === 'comments' }" @click="sideTab = 'comments'">批注</button>
          <button type="button" :class="{ active: sideTab === 'info' }" @click="sideTab = 'info'">文件信息</button>
        </div>

        <template v-if="sideTab === 'comments'">
          <div class="mt-comment-list">
            <div v-if="!rootComments.length" class="mt-empty" style="padding:24px 8px">暂无批注</div>
            <div
              v-for="c in rootComments"
              :key="c.id"
              class="mt-comment-item"
              :class="{ resolved: c.resolved, focused: activeCommentId === c.id }"
              :data-comment-id="c.id"
              @click="onCommentSelect(c)"
            >
              <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px;flex-wrap:wrap">
                <button type="button" class="mt-comment-time" @click="seekTo(c.time_sec)">{{ formatClock(c.time_sec) }}</button>
                <span v-if="c.drawing_json" class="mt-badge warn" style="font-size:10px">圈点</span>
                <span v-if="c.visibility === 'external'" class="mt-badge" style="font-size:10px">对外</span>
                <span v-for="t in (c.tags || [])" :key="t" class="mt-badge material" style="font-size:10px">{{ t }}</span>
              </div>
              <div style="font-size:13px;line-height:1.45;margin-bottom:6px">{{ c.body }}</div>
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                <span class="mt-comment-author">{{ c.author_name || '审片人' }}</span>
                <div style="display:flex;gap:6px">
                  <button type="button" class="mt-btn" style="padding:4px 8px" @click="startReply(c)">回复</button>
                  <button type="button" class="mt-btn" style="padding:4px 8px" @click="toggleResolved(c)">{{ c.resolved ? '重开' : '已解决' }}</button>
                  <button type="button" class="mt-btn" style="padding:4px 8px" @click="removeComment(c)">删除</button>
                </div>
              </div>
              <div v-for="r in repliesOf(c.id)" :key="r.id" class="mt-comment-reply">
                <div style="font-size:12px;color:var(--mt-text-2);margin-bottom:4px">{{ r.author_name || '审片人' }} · {{ formatClock(r.time_sec) }}</div>
                <div style="font-size:13px;line-height:1.4">{{ r.body }}</div>
              </div>
            </div>
          </div>

          <div class="mt-comment-composer">
            <div v-if="replyTo" style="font-size:12px;color:var(--mt-accent);margin-bottom:6px;display:flex;justify-content:space-between">
              <span>回复 #{{ replyTo.id }}</span>
              <button type="button" class="mt-btn" style="padding:2px 6px" @click="replyTo = null">取消</button>
            </div>
            <div class="mt-tool-row">
              <button type="button" class="mt-tool" :class="{ active: tool === 'pen' }" title="画笔" @click="setTool('pen')">✎</button>
              <button type="button" class="mt-tool" :class="{ active: tool === 'arrow' }" title="箭头" @click="setTool('arrow')">→</button>
              <button type="button" class="mt-tool" :class="{ active: tool === 'rect' }" title="矩形" @click="setTool('rect')">□</button>
              <button type="button" class="mt-tool" :class="{ active: tool === 'ellipse' }" title="圆形" @click="setTool('ellipse')">○</button>
              <button type="button" class="mt-tool" title="撤销一笔" :disabled="!draftStrokes.length" @click="undoDraftStroke">↶</button>
              <button type="button" class="mt-tool" title="清除圈点" @click="clearDraftDrawing">⌫</button>
              <input v-model="drawColor" type="color" title="颜色" style="width:32px;height:32px;border:none;background:transparent">
              <select v-model.number="lineWidth" class="mt-search" style="min-width:auto;width:64px" title="线宽">
                <option :value="1">细</option>
                <option :value="2">中</option>
                <option :value="4">粗</option>
              </select>
              <span style="margin-left:auto;color:var(--mt-text-3);font-size:12px;font-family:ui-monospace,monospace">{{ formatClock(currentTime) }}</span>
            </div>
            <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;align-items:center">
              <select v-model="draftVisibility" class="mt-search" style="min-width:auto;width:100px">
                <option value="internal">仅内部</option>
                <option value="external">对外可见</option>
              </select>
              <button
                v-for="t in commentTags"
                :key="t.id"
                type="button"
                class="mt-btn"
                :class="{ 'mt-btn-primary': draftTags.includes(t.name) }"
                style="padding:4px 8px"
                @click="toggleDraftTag(t.name)"
              >{{ t.name }}</button>
            </div>
            <textarea v-model="draft" class="mt-comment-input" placeholder="写批注…" @keydown.ctrl.enter.prevent="sendComment" />
            <div style="display:flex;justify-content:space-between;gap:8px">
              <span style="color:var(--mt-text-3);font-size:11px">Ctrl+Enter 发送</span>
              <button type="button" class="mt-btn mt-btn-primary" :disabled="saving || (!draft.trim() && !draftStrokes.length) || !active" @click="sendComment">发送</button>
            </div>
          </div>
        </template>

        <div v-else class="mt-comment-list">
          <div class="mt-info-row"><span>项目</span><strong>{{ bundle?.drama?.title }}</strong></div>
          <div class="mt-info-row"><span>分集</span><strong>第 {{ bundle?.episode?.episode_number }} 集</strong></div>
          <div class="mt-info-row"><span>版本</span><strong>v{{ active?.version || '—' }}</strong></div>
          <div class="mt-info-row"><span>状态</span><strong>{{ statusLabel(active?.status) }}</strong></div>
          <div class="mt-info-row"><span>时长</span><strong>{{ formatClock(active?.duration_sec || duration) }}</strong></div>
          <div class="mt-info-row"><span>本集素材</span><strong>{{ bundle?.system_shot_count || 0 }} / {{ bundle?.shot_count || 0 }}</strong></div>
          <div class="mt-info-row"><span>上传人</span><strong>{{ active?.uploaded_by_name || '—' }}</strong></div>
          <div class="mt-info-row"><span>上传时间</span><strong>{{ formatTime(active?.created_at) }}</strong></div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { reviewAPI } from '~/composables/useApi'

definePageMeta({ layout: 'review' })

const route = useRoute()
const dramaId = computed(() => Number(route.params.dramaId))
const episodeId = computed(() => Number(route.params.episodeId))

const loading = ref(false)
const saving = ref(false)
const shareBusy = ref(false)
const shareOpen = ref(false)
const sharePermission = ref('comment')
const shareExpires = ref('30')
const sharePassword = ref('')
const shareAllowDownload = ref(true)
const shareEnableWatermark = ref(false)
const shareWatermark = ref('')
const shareAutoplay = ref(false)
const shareMaxViews = ref('')
const bundle = ref(null)
const activeId = ref(null)
const comments = ref([])
const draft = ref('')
const draftVisibility = ref('internal')
const draftTags = ref([])
const replyTo = ref(null)
const colorMark = ref('#7b61ff')
const compareMode = ref(false)
const compareId = ref(null)
const flowOpen = ref(false)
const flowBusy = ref(false)
const flowTemplates = ref([])
const flowTemplateId = ref(0)
const flowAssigneeIds = ref([])
const opcMembers = ref([])
const flowInstances = ref([])
const sideTab = ref('comments')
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
const drawColor = ref('#7b61ff')
const lineWidth = ref(2)
const drawEnabled = computed(() => ['pen', 'arrow', 'rect', 'ellipse'].includes(tool.value))
const draftStrokes = ref([])
let drawing = false
let currentStroke = null

const submissions = computed(() => bundle.value?.submissions || [])
const statuses = computed(() => bundle.value?.statuses || [
  { key: 'pending', label: '待审' },
  { key: 'approved', label: '已通过' },
  { key: 'rejected', label: '已驳回' },
])
const commentTags = computed(() => bundle.value?.comment_tags || [])
const active = computed(() => submissions.value.find(s => s.id === activeId.value) || submissions.value[0] || null)
const isLatest = computed(() => !active.value || active.value.id === submissions.value[0]?.id)
const fileLabel = computed(() => active.value?.title || `第${bundle.value?.episode?.episode_number || '?'}集.mp4`)
const rootComments = computed(() => comments.value.filter(c => !c.parent_id))
const compareOptions = computed(() => submissions.value.filter(s => s.id !== active.value?.id))
const compareTarget = computed(() => submissions.value.find(s => s.id === compareId.value) || compareOptions.value[0] || null)

function repliesOf(parentId) {
  return comments.value.filter(c => c.parent_id === parentId)
}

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
  sideTab.value = 'comments'
  seekTo(c.time_sec)
  nextTick(() => {
    document.querySelector(`[data-comment-id="${c.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  })
}

function onCommentSelect(c) {
  activeCommentId.value = c.id
  seekTo(c.time_sec)
}

function formatTime(v) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 16).replace('T', ' ')
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function statusLabel(status) {
  const hit = statuses.value.find(s => s.key === status)
  if (hit) return hit.label
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  if (status === 'first_pass') return '一审通过'
  if (status === 'second_pass') return '二审通过'
  return '待审阅'
}

function statusStyle(status) {
  const hit = statuses.value.find(s => s.key === status)
  if (!hit?.color) return {}
  return { borderColor: hit.color, color: hit.color }
}

function goBack() {
  navigateTo(`/review/${dramaId.value}`)
}

function onVersionChange(e) {
  activeId.value = Number(e.target.value)
  colorMark.value = active.value?.color_mark || '#7b61ff'
  void loadComments()
  redrawAll()
}

function toggleCompare() {
  compareMode.value = !compareMode.value
  if (compareMode.value && !compareId.value && compareOptions.value[0]) {
    compareId.value = compareOptions.value[0].id
  }
}

function toggleDraftTag(name) {
  if (draftTags.value.includes(name)) draftTags.value = draftTags.value.filter(t => t !== name)
  else draftTags.value = [...draftTags.value, name]
}

function startReply(c) {
  replyTo.value = c
  activeCommentId.value = c.id
  seekTo(c.time_sec)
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
  const p = pointerPos(e)
  currentStroke = {
    tool: tool.value,
    color: drawColor.value,
    width: lineWidth.value,
    points: [p],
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
  if (!draftStrokes.value.length) return
  draftStrokes.value = draftStrokes.value.slice(0, -1)
  redrawAll()
}

function drawStroke(ctx, stroke, w, h) {
  if (!stroke?.points?.length) return
  ctx.strokeStyle = stroke.color || '#7b61ff'
  ctx.fillStyle = stroke.color || '#7b61ff'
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
    toast.error('无法截取视频帧（可能受跨域限制）')
    return
  }
  const overlay = drawRef.value
  if (overlay) ctx.drawImage(overlay, 0, 0, w, h)
  const a = document.createElement('a')
  a.href = out.toDataURL('image/png')
  a.download = `review-${formatClock(currentTime.value).replace(':', 'm')}s.png`
  a.click()
  toast.success('已导出标注帧')
}

async function loadComments() {
  if (!active.value?.id) {
    comments.value = []
    return
  }
  const res = await reviewAPI.comments(active.value.id)
  comments.value = res?.items || []
  redrawAll()
}

async function load() {
  loading.value = true
  try {
    const res = await reviewAPI.episode(dramaId.value, episodeId.value)
    bundle.value = res
    activeId.value = res?.latest_submission?.id || null
    comments.value = res?.comments || []
    colorMark.value = res?.latest_submission?.color_mark || '#7b61ff'
    await nextTick()
    syncCanvasSize()
    redrawAll()
    await applyQueryActions()
  } catch (err) {
    toast.error(err?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

async function applyQueryActions() {
  const q = route.query || {}
  if (q.compare === '1' && submissions.value.length >= 2) {
    compareMode.value = true
    if (!compareId.value && compareOptions.value[0]) compareId.value = compareOptions.value[0].id
  }
  if (q.flow === '1' && active.value?.id) {
    await openFlowStart()
  }
  if (q.compare === '1' || q.flow === '1') {
    const nextQuery = { ...q }
    delete nextQuery.compare
    delete nextQuery.flow
    navigateTo({ path: route.path, query: nextQuery }, { replace: true })
  }
}

async function onStatusSelect(e) {
  await setStatus(e.target.value)
}

async function setStatus(status) {
  if (!active.value?.id) return
  saving.value = true
  try {
    await reviewAPI.setStatus(active.value.id, { status, color_mark: colorMark.value })
    await load()
    toast.success(statusLabel(status))
  } catch (err) {
    toast.error(err?.message || '操作失败')
  } finally {
    saving.value = false
  }
}

async function saveColorMark() {
  if (!active.value?.id) return
  try {
    await reviewAPI.setStatus(active.value.id, {
      status: active.value.status || 'pending',
      color_mark: colorMark.value,
    })
    toast.success('颜色标记已保存')
  } catch (err) {
    toast.error(err?.message || '保存失败')
  }
}

function exportOpinions() {
  if (!active.value?.id) return
  const url = reviewAPI.exportComments(active.value.id, 'html')
  window.open(url, '_blank')
}

function downloadActive() {
  if (!active.value?.video_url) return
  window.open(mediaUrl(active.value.video_url), '_blank')
}

async function openFlowStart() {
  if (!active.value?.id) return
  flowBusy.value = true
  try {
    const [flowsRes, memRes, instRes] = await Promise.all([
      reviewAPI.flows(dramaId.value),
      reviewAPI.members(dramaId.value),
      reviewAPI.submissionFlows(active.value.id),
    ])
    flowTemplates.value = flowsRes?.items || []
    flowTemplateId.value = flowTemplates.value.find(f => f.is_default)?.id || flowTemplates.value[0]?.id || 0
    opcMembers.value = memRes?.opc_members || []
    flowAssigneeIds.value = opcMembers.value.slice(0, 3).map(m => m.user_id)
    flowInstances.value = instRes?.items || []
    flowOpen.value = true
  } catch (err) {
    toast.error(err?.message || '加载流程失败')
  } finally {
    flowBusy.value = false
  }
}

async function startFlow() {
  if (!active.value?.id) return
  if (!flowAssigneeIds.value.length) {
    toast.warning('请选择审批人')
    return
  }
  flowBusy.value = true
  try {
    await reviewAPI.startFlow(active.value.id, {
      template_id: flowTemplateId.value || null,
      assignee_ids: flowAssigneeIds.value.map(Number),
    })
    flowOpen.value = false
    toast.success('流程已发起，审批人将收到待办')
  } catch (err) {
    toast.error(err?.message || '发起失败')
  } finally {
    flowBusy.value = false
  }
}

async function sendComment() {
  if (!active.value?.id) return
  const body = draft.value.trim()
  const drawing_json = draftStrokes.value.length ? JSON.stringify(draftStrokes.value) : null
  if (!body && !drawing_json) return
  saving.value = true
  try {
    await reviewAPI.addComment(active.value.id, {
      time_sec: videoRef.value?.currentTime ?? currentTime.value,
      body,
      drawing_json,
      parent_id: replyTo.value?.id || null,
      visibility: draftVisibility.value,
      tags: draftTags.value,
    })
    draft.value = ''
    draftStrokes.value = []
    draftTags.value = []
    replyTo.value = null
    await loadComments()
  } catch (err) {
    toast.error(err?.message || '批注失败')
  } finally {
    saving.value = false
  }
}

async function toggleResolved(c) {
  try {
    await reviewAPI.resolveComment(c.id, !c.resolved)
    await loadComments()
  } catch (err) {
    toast.error(err?.message || '更新失败')
  }
}

async function removeComment(c) {
  if (!confirm('删除这条批注？')) return
  try {
    await reviewAPI.deleteComment(c.id)
    await loadComments()
  } catch (err) {
    toast.error(err?.message || '删除失败')
  }
}

async function createAndCopyShare() {
  if (!active.value?.id) return
  shareBusy.value = true
  try {
    const days = Number(shareExpires.value)
    const maxViews = Number(shareMaxViews.value)
    const res = await reviewAPI.createShare(active.value.id, {
      permission: sharePermission.value,
      expires_days: days > 0 ? days : null,
      password: sharePassword.value.trim() || null,
      allow_download: shareAllowDownload.value,
      enable_watermark: shareEnableWatermark.value,
      watermark_text: shareWatermark.value.trim() || null,
      enable_autoplay: shareAutoplay.value,
      max_view_count: maxViews > 0 ? maxViews : null,
    })
    const path = res?.item?.path
    if (!path) throw new Error('未返回链接')
    const url = `${window.location.origin}${path}`
    await navigator.clipboard.writeText(url)
    shareOpen.value = false
    sharePassword.value = ''
    toast.success('免登审片链接已复制')
  } catch (err) {
    toast.error(err?.message || '分享失败')
  } finally {
    shareBusy.value = false
  }
}

async function moveToTrash() {
  if (!active.value?.id) return
  if (!confirm(`将 v${active.value.version} 移入回收站？可在项目回收站恢复。`)) return
  saving.value = true
  try {
    await reviewAPI.deleteSubmission(active.value.id)
    toast.success('已移入回收站')
    await load()
    if (!active.value) goBack()
  } catch (err) {
    toast.error(err?.message || '删除失败')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  load()
  window.addEventListener('resize', syncCanvasSize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', syncCanvasSize)
})
watch([dramaId, episodeId], load)
</script>

<style scoped>
.mt-share-modal {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.55);
  display: grid;
  place-items: center;
  padding: 20px;
}
.mt-share-dialog {
  width: min(420px, 100%);
  background: var(--mt-bg-2);
  border: 1px solid var(--mt-border);
  border-radius: 12px;
  padding: 18px;
}
.mt-share-form-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
  font-size: 13px;
}
.mt-share-form-row label {
  width: 64px;
  color: var(--mt-text-3);
  flex-shrink: 0;
}
.mt-compare-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 8px 12px;
}
.mt-compare-row .mt-player-frame {
  min-height: 240px;
}
.mt-compare-row video {
  width: 100%;
  max-height: 360px;
  background: #000;
}
.mt-compare-label {
  font-size: 12px;
  color: var(--mt-text-3);
  margin-bottom: 6px;
  display: flex;
  align-items: center;
}
.mt-comment-reply {
  margin: 8px 0 0 12px;
  padding: 8px 10px;
  border-left: 2px solid var(--mt-accent);
  background: rgba(123, 97, 255, 0.08);
  border-radius: 0 8px 8px 0;
}
</style>
