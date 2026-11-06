<template>
  <div class="studio-page sm-detail-page">
    <header class="studio-header">
      <div class="studio-header-copy">
        <button type="button" class="btn btn-ghost btn-sm sm-back" @click="navigateTo('/script-master')">← 项目列表</button>
        <h1 class="studio-title">{{ project?.title || '剧本项目' }}</h1>
        <p class="studio-desc">
          {{ project?.description || '剧本阅读与 AI 对话改稿' }}
          <span v-if="scriptSource === 'working'" class="sm-badge">含本地改稿</span>
        </p>
      </div>
      <div class="studio-header-actions">
        <button type="button" class="btn btn-sm btn-ghost" :disabled="loading" @click="load()">
          {{ loading ? '刷新中…' : '刷新剧本' }}
        </button>
        <button type="button" class="btn btn-sm btn-ghost" :disabled="!episodes.length" @click="openExport">
          导出
        </button>
        <button
          v-if="isAdmin"
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="resetting"
          @click="resetWorking"
        >
          {{ resetting ? '重置中…' : '丢弃本地改稿' }}
        </button>
        <button type="button" class="btn btn-sm" @click="chatOpen = true">打开 AI 对话</button>
      </div>
    </header>

    <p v-if="error" class="sm-error">{{ error }}</p>
    <p v-if="exportError" class="sm-error">{{ exportError }}</p>
    <div v-if="loading && !project" class="dim">加载中…</div>

    <template v-else-if="project">
      <div class="sm-workspace" :class="{ 'chat-open': chatOpen }">
        <aside class="card sm-episodes">
          <h2 class="sm-section-title">分集</h2>
          <div class="sm-ep-list">
            <button
              v-for="ep in episodes"
              :key="ep.id"
              type="button"
              class="sm-ep-item"
              :class="{ active: ep.id === activeEpisodeId }"
              @click="activeEpisodeId = ep.id"
            >
              <span class="sm-ep-title">{{ ep.title }}</span>
              <span class="dim">{{ ep.node_count }} 节点</span>
            </button>
            <p v-if="!episodes.length" class="dim">暂无分集</p>
          </div>
        </aside>

        <section class="card sm-script-panel" :class="{ flash: scriptFlash }">
          <div class="sm-script-tabs">
            <button type="button" class="sm-tab" :class="{ active: viewMode === 'script' }" @click="viewMode = 'script'">剧本</button>
            <button type="button" class="sm-tab" :class="{ active: viewMode === 'outline' }" @click="viewMode = 'outline'">大纲</button>
            <span v-if="lastEditHint" class="sm-edit-live">{{ lastEditHint }}</span>
          </div>
          <div ref="scriptBodyEl" class="sm-script-body">
            <div
              v-for="(line, idx) in activeLines"
              :key="`${activeEpisodeId}-${idx}-${line.slice(0, 12)}`"
              class="sm-script-line"
              :class="{ hit: idx === highlightLine }"
              :data-line-idx="idx"
            >{{ line || ' ' }}</div>
          </div>
        </section>
      </div>

      <!-- 右下角浮动 AI 对话，对齐 Laper 交互 -->
      <div v-if="!chatOpen" class="sm-chat-fab" @click="chatOpen = true">
        <span>AI 对话</span>
      </div>

      <aside v-else class="sm-chat-dock" aria-label="AI 对话改稿">
        <header class="sm-dock-head">
          <button type="button" class="sm-icon-btn" title="历史对话" :disabled="chatting" @click="openHistory">☰</button>
          <div class="sm-dock-title">
            <strong>{{ currentSessionTitle || '编剧大师' }}</strong>
            <span class="dim">{{ historyLoading || messagesLoading ? '加载中…' : '实时改稿' }}</span>
          </div>
          <button type="button" class="sm-icon-btn" title="新会话" :disabled="chatting" @click="newSession">＋</button>
          <button type="button" class="sm-icon-btn" title="收起" @click="chatOpen = false">—</button>
        </header>

        <div v-if="historyOpen" class="sm-history">
          <div class="sm-history-head">
            <strong>历史对话</strong>
            <div class="sm-history-actions">
              <button type="button" class="sm-icon-btn" title="新会话" :disabled="chatting" @click="newSession">＋</button>
              <button type="button" class="sm-icon-btn" title="返回对话" @click="historyOpen = false">‹</button>
            </div>
          </div>
          <div class="sm-history-list">
            <p v-if="historyLoading" class="dim sm-chat-empty">加载会话列表…</p>
            <p v-else-if="!sessions.length" class="dim sm-chat-empty">暂无历史会话</p>
            <button
              v-for="s in sessions"
              :key="s.id"
              type="button"
              class="sm-history-item"
              :class="{ active: s.id === chatSessionId }"
              :disabled="chatting || messagesLoading"
              @click="switchSession(s.id)"
            >
              <span class="sm-history-title">{{ s.title || '未命名会话' }}</span>
              <span class="dim">{{ s.msg_count || 0 }} 条 · {{ formatRelative(s.updated_at) }}</span>
            </button>
          </div>
        </div>

        <template v-else>
          <div ref="chatListEl" class="sm-dock-list">
            <div v-if="messagesLoading" class="dim sm-chat-empty">加载历史消息…</div>
            <div v-else-if="!messages.length && !streamingText && streamSettled" class="dim sm-chat-empty">
              直接吩咐即可，例如「把第 1 集开头再紧一点」。回复会逐字出现，改稿会同步刷新左侧剧本。
            </div>

            <div
              v-for="(msg, idx) in messages"
              :key="msg.id || idx"
              class="sm-bubble"
              :class="msg.role"
            >
              <div class="sm-bubble-text">{{ msg.content }}</div>
              <div v-if="msg.actions?.length" class="sm-actions">
                <span v-for="(act, i) in msg.actions" :key="i" class="sm-action-pill" :class="{ ok: act.ok }">
                  {{ act.ok ? '✓' : '·' }} {{ act.label }}
                </span>
              </div>
            </div>

            <div v-if="streamingText || (chatting && !streamSettled)" class="sm-bubble assistant live">
              <div class="sm-bubble-text">
                {{ streamingText || '正在思考…' }}<span v-if="!streamSettled" class="sm-cursor">▍</span>
              </div>
              <div v-if="liveActions.length" class="sm-actions">
                <span v-for="(act, i) in liveActions" :key="i" class="sm-action-pill ok">✓ {{ act.label }}</span>
              </div>
              <div v-if="toolHint" class="sm-tool-hint">{{ toolHint }}</div>
            </div>
          </div>

          <div class="sm-dock-quick">
            <button type="button" class="sm-quick" :disabled="chatting" @click="quickSend('整理当前集的剧本格式，明显错误直接改。')">整理格式</button>
            <button type="button" class="sm-quick" :disabled="chatting" @click="quickSend('总结当前集大纲，有问题直接指出并可小修。')">总结大纲</button>
          </div>

          <form class="sm-dock-form" @submit.prevent="sendChat">
            <textarea
              v-model="draft"
              class="sm-dock-input"
              rows="2"
              placeholder="聆听艺术家的安排，随时吩咐…"
              :disabled="chatting"
              @keydown.enter.exact.prevent="sendChat"
            />
            <div class="sm-dock-bar">
              <button type="button" class="sm-icon-btn" :disabled="!chatting" title="停止" @click="stopChat">■</button>
              <button type="submit" class="sm-send" :disabled="chatting || !draft.trim()" title="发送">↑</button>
            </div>
          </form>
        </template>
      </aside>
    </template>

    <!-- 对齐 Laper：目标 / 格式 / 样式 / 分集 / 场次编号 -->
    <div v-if="exportOpen" class="sm-modal-mask" @click.self="exportOpen = false">
      <div class="sm-modal" role="dialog" aria-label="导出剧本">
        <header class="sm-modal-head">
          <strong>导出</strong>
          <button type="button" class="sm-icon-btn" @click="exportOpen = false">×</button>
        </header>
        <div class="sm-modal-body">
          <label class="sm-field">
            <span>导出内容</span>
            <div class="sm-seg">
              <button type="button" :class="{ active: exportForm.target === 'script' }" @click="exportForm.target = 'script'">剧本</button>
              <button type="button" :class="{ active: exportForm.target === 'outline' }" @click="exportForm.target = 'outline'">大纲</button>
            </div>
          </label>

          <label v-if="exportForm.target === 'script'" class="sm-field">
            <span>格式风格</span>
            <div class="sm-seg">
              <button type="button" :class="{ active: exportForm.style === 'asian' }" @click="exportForm.style = 'asian'">中文剧本</button>
              <button type="button" :class="{ active: exportForm.style === 'hollywood' }" @click="exportForm.style = 'hollywood'">好莱坞</button>
            </div>
          </label>

          <label class="sm-field">
            <span>文件类型</span>
            <div class="sm-seg">
              <button type="button" :class="{ active: exportForm.format === 'txt' }" @click="exportForm.format = 'txt'">TXT</button>
              <button type="button" :class="{ active: exportForm.format === 'docx' }" @click="exportForm.format = 'docx'">DOCX</button>
              <button
                v-if="exportForm.target === 'script'"
                type="button"
                :class="{ active: exportForm.format === 'fdx' }"
                @click="exportForm.format = 'fdx'"
              >FDX</button>
            </div>
          </label>

          <label v-if="exportForm.target === 'script' && exportForm.style === 'asian'" class="sm-field sm-check">
            <input v-model="exportForm.includeSceneNumbers" type="checkbox" />
            <span>包含场次编号</span>
          </label>

          <div class="sm-field">
            <div class="sm-field-row">
              <span>选择分集</span>
              <div class="sm-mini-actions">
                <button type="button" class="sm-link" @click="selectAllEpisodes">全选</button>
                <button type="button" class="sm-link" @click="selectCurrentEpisode">仅当前集</button>
              </div>
            </div>
            <div class="sm-ep-checks">
              <label v-for="ep in episodes" :key="ep.id" class="sm-check">
                <input v-model="exportForm.episodeIds" type="checkbox" :value="ep.id" />
                <span>{{ ep.title }}</span>
              </label>
            </div>
          </div>
        </div>
        <footer class="sm-modal-foot">
          <button type="button" class="btn btn-ghost btn-sm" :disabled="exporting" @click="exportOpen = false">取消</button>
          <button type="button" class="btn btn-sm" :disabled="exporting || !exportForm.episodeIds.length" @click="confirmExport">
            {{ exporting ? '导出中…' : '导出下载' }}
          </button>
        </footer>
      </div>
    </div>
  </div>
</template>

<script setup>
import { scriptMasterAPI } from '~/composables/useApi'

const route = useRoute()
const { isAdmin } = useAuth()

const loading = ref(false)
const savingMeta = ref(false)
const resetting = ref(false)
const error = ref('')
const project = ref(null)
const episodes = ref([])
const activeEpisodeId = ref('')
const viewMode = ref('script')
const editTitle = ref('')
const editDescription = ref('')
const scriptSource = ref('live')
const chatSessionId = ref('')

const chatOpen = ref(true)
const historyOpen = ref(false)
const sessions = ref([])
const historyLoading = ref(false)
const messagesLoading = ref(false)
const messages = ref([])
const draft = ref('')
const chatting = ref(false)
const streamSettled = ref(true)
const streamingText = ref('')
const toolHint = ref('')
const liveActions = ref([])
const lastEditHint = ref('')
const scriptFlash = ref(false)
const chatListEl = ref(null)
const scriptBodyEl = ref(null)
const highlightLine = ref(-1)
const exportOpen = ref(false)
const exporting = ref(false)
const exportError = ref('')
const exportForm = reactive({
  target: 'script',
  style: 'asian',
  format: 'txt',
  includeSceneNumbers: true,
  episodeIds: [],
})
let abortController = null
let flashTimer = null
let hintTimer = null
let highlightTimer = null
let historyLoadedFor = ''

watch(() => exportForm.target, (target) => {
  if (target === 'outline' && exportForm.format === 'fdx') exportForm.format = 'txt'
})

function openExport() {
  exportError.value = ''
  exportForm.target = viewMode.value === 'outline' ? 'outline' : 'script'
  exportForm.style = 'asian'
  exportForm.format = 'txt'
  exportForm.includeSceneNumbers = true
  exportForm.episodeIds = activeEpisodeId.value
    ? [activeEpisodeId.value]
    : episodes.value.map(ep => ep.id)
  exportOpen.value = true
}

function selectAllEpisodes() {
  exportForm.episodeIds = episodes.value.map(ep => ep.id)
}

function selectCurrentEpisode() {
  if (activeEpisodeId.value) exportForm.episodeIds = [activeEpisodeId.value]
}

async function confirmExport() {
  if (!exportForm.episodeIds.length) {
    exportError.value = '请至少选择一集'
    return
  }
  exporting.value = true
  exportError.value = ''
  try {
    const { blob, filename } = await scriptMasterAPI.exportProject(String(route.params.id), {
      target: exportForm.target,
      style: exportForm.style,
      format: exportForm.format,
      episode_ids: [...exportForm.episodeIds],
      include_scene_numbers: exportForm.includeSceneNumbers,
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    exportOpen.value = false
  } catch (err) {
    exportError.value = err?.message || '导出失败'
  } finally {
    exporting.value = false
  }
}

const currentSessionTitle = computed(() => {
  const hit = sessions.value.find(s => s.id === chatSessionId.value)
  return hit?.title || ''
})

const activeEpisode = computed(() =>
  episodes.value.find(ep => ep.id === activeEpisodeId.value) || episodes.value[0] || null,
)

const activeBody = computed(() => {
  const ep = activeEpisode.value
  if (!ep) return '暂无内容'
  if (viewMode.value === 'outline') return ep.outline || '暂无大纲'
  return ep.script_text || '暂无剧本文本'
})

const activeLines = computed(() => {
  const text = activeBody.value || ''
  return text.length ? text.split('\n') : ['暂无内容']
})

function formatRelative(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const diff = Date.now() - d.getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min} 分钟前`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} 小时前`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day} 天前`
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' })
}

function applyScriptPayload(data, { fromEdit = false } = {}) {
  if (!data) return
  if (Array.isArray(data.episodes)) {
    // 强制新引用，确保左侧正文响应式刷新
    episodes.value = data.episodes.map((ep) => ({ ...ep }))
  }
  const focusId = data.focus_episode_id || data.active_episode_id || ''
  if (fromEdit) {
    if (focusId) activeEpisodeId.value = focusId
    if (data.focus_view === 'outline') viewMode.value = 'outline'
    else if (data.focus_view === 'script' || data.tool_name === 'edit_script') viewMode.value = 'script'
  } else if (data.active_episode_id) {
    activeEpisodeId.value = data.active_episode_id
  }
  if (data.source) scriptSource.value = data.source
  if (data.chat_session_id) chatSessionId.value = data.chat_session_id
  if (fromEdit) {
    markScriptEdited()
    scrollScriptToAnchor(data.anchor_text || '')
  }
}

function markScriptEdited() {
  liveActions.value = [{ label: '已修改剧本节点', ok: true }]
  lastEditHint.value = '剧本已实时更新'
  scriptFlash.value = true
  clearTimeout(flashTimer)
  clearTimeout(hintTimer)
  flashTimer = setTimeout(() => { scriptFlash.value = false }, 1200)
  hintTimer = setTimeout(() => { lastEditHint.value = '' }, 2800)
}

function scrollScriptToAnchor(anchor) {
  nextTick(() => {
    const el = scriptBodyEl.value
    if (!el) return
    const needle = String(anchor || '').trim()
    let idx = -1
    if (needle) {
      const lines = activeLines.value
      idx = lines.findIndex((line) => line.includes(needle.slice(0, Math.min(24, needle.length))))
      if (idx < 0 && needle.length > 8) {
        const short = needle.slice(0, 8)
        idx = lines.findIndex((line) => line.includes(short))
      }
    }
    highlightLine.value = idx
    clearTimeout(highlightTimer)
    if (idx >= 0) {
      const target = el.querySelector(`[data-line-idx="${idx}"]`)
      if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' })
      highlightTimer = setTimeout(() => { highlightLine.value = -1 }, 2200)
    } else {
      // 无锚点时也轻微滚动一下，给用户“动了”的反馈
      const before = el.scrollTop
      el.scrollTo({ top: Math.max(0, before + 1), behavior: 'instant' in el ? 'instant' : 'auto' })
      requestAnimationFrame(() => {
        el.scrollTo({ top: before, behavior: 'smooth' })
      })
    }
  })
}

function scrollChat() {
  nextTick(() => {
    const el = chatListEl.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

async function loadSessions() {
  const id = String(route.params.id || '')
  if (!id) return
  historyLoading.value = true
  try {
    const data = await scriptMasterAPI.chatSessions(id)
    sessions.value = Array.isArray(data?.items) ? data.items : []
    if (data?.bound_session_id && !chatSessionId.value) {
      chatSessionId.value = data.bound_session_id
    }
    if (!chatSessionId.value && sessions.value[0]?.id) {
      chatSessionId.value = sessions.value[0].id
    }
  } catch (err) {
    // soft-fail: history optional
    if (!sessions.value.length) error.value = err?.message || '加载会话列表失败'
  } finally {
    historyLoading.value = false
  }
}

async function loadMessages(sessionId = chatSessionId.value, { force = false } = {}) {
  const id = String(route.params.id || '')
  if (!id) return
  const sid = String(sessionId || '').trim()
  if (!sid) {
    messages.value = []
    historyLoadedFor = ''
    return
  }
  if (!force && historyLoadedFor === sid && messages.value.length) return
  messagesLoading.value = true
  try {
    const data = await scriptMasterAPI.chatMessages(id, { session_id: sid, limit: 80 })
    if (data?.session_id) chatSessionId.value = data.session_id
    messages.value = Array.isArray(data?.messages) ? data.messages : []
    historyLoadedFor = sid
    scrollChat()
  } catch (err) {
    error.value = err?.message || '加载历史消息失败'
    messages.value = []
    historyLoadedFor = ''
  } finally {
    messagesLoading.value = false
  }
}

async function openHistory() {
  historyOpen.value = true
  await loadSessions()
}

async function switchSession(sessionId) {
  const id = String(route.params.id || '')
  if (!id || !sessionId || chatting.value) return
  chatSessionId.value = sessionId
  historyOpen.value = false
  streamingText.value = ''
  toolHint.value = ''
  liveActions.value = []
  try {
    await scriptMasterAPI.setCurrentChatSession(id, sessionId)
  } catch { /* ignore bind errors */ }
  await loadMessages(sessionId, { force: true })
}

async function load(opts = {}) {
  const id = String(route.params.id || '')
  if (!id) return
  loading.value = true
  error.value = ''
  try {
    const data = await scriptMasterAPI.projectScript(id, { live: !!opts.live })
    project.value = data.project || null
    applyScriptPayload(data)
    if (!activeEpisodeId.value) activeEpisodeId.value = episodes.value[0]?.id || ''
    editTitle.value = project.value?.title || ''
    editDescription.value = project.value?.description || ''
    if (data.chat_session_id) chatSessionId.value = data.chat_session_id
    await loadSessions()
    if (chatOpen.value) await loadMessages(chatSessionId.value, { force: true })
  } catch (err) {
    error.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function resetWorking() {
  const id = String(route.params.id || '')
  if (!id) return
  resetting.value = true
  error.value = ''
  try {
    const data = await scriptMasterAPI.resetWorkingScript(id)
    applyScriptPayload({ ...data, source: 'live' })
  } catch (err) {
    error.value = err?.message || '重置失败'
  } finally {
    resetting.value = false
  }
}

async function newSession() {
  const id = String(route.params.id || '')
  if (!id) return
  try {
    const created = await scriptMasterAPI.newChatSession(id)
    chatSessionId.value = created?.session?.id || ''
    messages.value = []
    streamingText.value = ''
    toolHint.value = ''
    liveActions.value = []
    historyLoadedFor = chatSessionId.value || ''
    historyOpen.value = false
    await loadSessions()
  } catch (err) {
    error.value = err?.message || '创建会话失败'
  }
}

function stopChat() {
  abortController?.abort()
  abortController = null
  chatting.value = false
  streamSettled.value = true
  toolHint.value = ''
}

function quickSend(text) {
  draft.value = text
  sendChat()
}

async function sendChat() {
  const id = String(route.params.id || '')
  const text = draft.value.trim()
  if (!id || !text || chatting.value) return
  chatOpen.value = true
  historyOpen.value = false

  messages.value.push({ role: 'user', content: text, actions: [] })
  draft.value = ''
  chatting.value = true
  streamSettled.value = false
  streamingText.value = ''
  toolHint.value = ''
  liveActions.value = []
  error.value = ''
  scrollChat()

  abortController = new AbortController()
  const tools = []
  const actions = []
  try {
    await scriptMasterAPI.chatStream(
      id,
      {
        message: text,
        session_id: chatSessionId.value || undefined,
        episode_id: activeEpisodeId.value || undefined,
      },
      {
        onDelta: (delta) => {
          streamingText.value += delta
          scrollChat()
        },
        onTool: (name, phase) => {
          if (name && !tools.includes(name)) tools.push(name)
          const writing = /edit_|switch_/.test(name)
          toolHint.value = phase === 'start'
            ? (writing ? `正在改写：${name}…` : `正在调用 ${name}…`)
            : ''
          scrollChat()
        },
        onScript: (payload) => {
          applyScriptPayload({ ...payload, source: 'working' }, { fromEdit: true })
          if (!actions.some(a => a.label === '已修改剧本节点')) {
            actions.push({ label: '已修改剧本节点', ok: true })
          }
          liveActions.value = [...actions]
          scrollChat()
        },
        onDone: (data) => {
          if (data?.session_id) chatSessionId.value = data.session_id
          const finalText = (data?.text || streamingText.value || '').trim() || '（无文本回复）'
          if (data?.mutated && !actions.some(a => a.label === '已修改剧本节点')) {
            actions.push({ label: '已修改剧本节点', ok: true })
          }
          messages.value.push({
            role: 'assistant',
            content: finalText,
            tools: data?.tools || tools,
            actions: [...actions],
          })
          streamingText.value = ''
          toolHint.value = ''
          liveActions.value = []
          streamSettled.value = true
          historyLoadedFor = chatSessionId.value || historyLoadedFor
          if (data?.script) {
            applyScriptPayload(
              { ...data.script, source: data.mutated ? 'working' : scriptSource.value },
              { fromEdit: !!data.mutated },
            )
          }
          loadSessions().catch(() => {})
          scrollChat()
        },
        onError: (message) => {
          error.value = message
          streamSettled.value = true
          if (streamingText.value.trim()) {
            messages.value.push({
              role: 'assistant',
              content: streamingText.value.trim(),
              tools,
              actions: [...actions],
            })
            streamingText.value = ''
            liveActions.value = []
          }
        },
      },
      abortController.signal,
    )
  } catch (err) {
    if (err?.name !== 'AbortError') error.value = err?.message || '对话失败'
    streamSettled.value = true
  } finally {
    chatting.value = false
    abortController = null
    toolHint.value = ''
  }
}

onMounted(() => load())
watch(() => route.params.id, () => {
  messages.value = []
  sessions.value = []
  chatSessionId.value = ''
  historyLoadedFor = ''
  historyOpen.value = false
  load()
})
watch(chatOpen, (open) => {
  if (open) {
    loadSessions().then(() => loadMessages(chatSessionId.value)).catch(() => {})
  } else {
    historyOpen.value = false
  }
})
</script>

<style scoped>
.sm-detail-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: relative;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}
.sm-detail-page > .studio-header,
.sm-detail-page > .sm-error,
.sm-detail-page > .dim {
  flex-shrink: 0;
}
.sm-back { margin-bottom: 6px; }
.sm-badge {
  margin-left: 8px;
  font-size: 11px;
  color: var(--accent-text);
  background: var(--accent-bg);
  border-radius: 999px;
  padding: 2px 8px;
}
.sm-workspace {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 12px;
  flex: 1;
  min-height: 0;
  transition: padding-right .2s ease;
}
.sm-workspace.chat-open {
  padding-right: min(420px, 42vw);
}
.sm-episodes,
.sm-script-panel {
  padding: 12px;
  min-height: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.sm-ep-list {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-bottom: 40px;
}
.sm-section-title {
  margin: 0 0 10px;
  font-size: 14px;
  flex-shrink: 0;
}
.sm-ep-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  border-radius: 10px;
  padding: 10px;
  cursor: pointer;
}
.sm-ep-item:hover,
.sm-ep-item.active {
  background: var(--bg-hover);
  border-color: var(--border-0);
}
.sm-ep-item.active { border-color: var(--accent); }
.sm-ep-title { font-size: 13px; line-height: 1.4; }
.sm-script-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  flex-shrink: 0;
}
.sm-tab {
  border: 1px solid var(--border-0);
  background: transparent;
  color: var(--text-1);
  border-radius: 999px;
  padding: 4px 12px;
  cursor: pointer;
}
.sm-tab.active {
  background: var(--accent-bg);
  color: var(--accent-text);
  border-color: transparent;
}
.sm-edit-live {
  margin-left: auto;
  font-size: 12px;
  color: #2e7d32;
}
.sm-script-body {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: 14px;
  line-height: 1.75;
  flex: 1;
  overflow: auto;
  padding: 8px 4px;
}
.sm-script-line {
  min-height: 1.75em;
  padding: 0 6px;
  border-radius: 4px;
  transition: background-color .35s ease;
}
.sm-script-line.hit {
  background: color-mix(in srgb, #ffecb3 85%, transparent);
  outline: 1px solid color-mix(in srgb, #ffb300 45%, transparent);
}
.sm-script-panel.flash {
  outline: 2px solid color-mix(in srgb, #43a047 55%, transparent);
  outline-offset: -2px;
}
.sm-error { color: #e57373; }

.sm-chat-fab {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 40;
  background: #111;
  color: #fff;
  border-radius: 999px;
  padding: 12px 18px;
  cursor: pointer;
  box-shadow: 0 10px 30px rgba(0,0,0,.25);
  font-size: 13px;
}

.sm-chat-dock {
  position: fixed;
  right: 18px;
  bottom: 18px;
  width: min(400px, calc(100vw - 24px));
  height: min(640px, calc(100vh - 100px));
  z-index: 50;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--bg-1, #fff) 92%, transparent);
  backdrop-filter: blur(10px);
  border: 1px solid var(--border-0, #e5e5e5);
  border-radius: 18px;
  box-shadow: 0 18px 50px rgba(0,0,0,.18);
  overflow: hidden;
}
.sm-dock-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border-0, #eee);
}
.sm-dock-title {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.sm-dock-title strong {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sm-dock-title .dim { font-size: 11px; }
.sm-history {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-0, #fff);
}
.sm-history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 14px 8px;
}
.sm-history-head strong { font-size: 16px; }
.sm-history-actions { display: flex; gap: 2px; }
.sm-history-list {
  flex: 1;
  overflow: auto;
  padding: 4px 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sm-history-item {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  text-align: left;
  border: none;
  background: transparent;
  color: inherit;
  border-radius: 12px;
  padding: 12px 12px;
  cursor: pointer;
}
.sm-history-item:hover,
.sm-history-item.active {
  background: var(--bg-hover, #f3f3f3);
}
.sm-history-title {
  font-size: 14px;
  line-height: 1.4;
  font-weight: 500;
}
.sm-history-item .dim { font-size: 12px; }
.sm-icon-btn {
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.sm-icon-btn:hover { background: var(--bg-hover, #f3f3f3); }
.sm-dock-list {
  flex: 1;
  overflow: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sm-chat-empty {
  font-size: 13px;
  line-height: 1.65;
  padding: 8px 4px;
}
.sm-bubble {
  max-width: 100%;
  font-size: 13px;
  line-height: 1.7;
}
.sm-bubble.user {
  align-self: flex-end;
  background: color-mix(in srgb, var(--accent-bg, #e8f5e9) 80%, transparent);
  border-radius: 14px 14px 4px 14px;
  padding: 10px 12px;
}
.sm-bubble.assistant {
  align-self: stretch;
  color: var(--text-1);
}
.sm-bubble-text {
  white-space: pre-wrap;
  word-break: break-word;
}
.sm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.sm-action-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  border-radius: 999px;
  padding: 3px 10px;
  background: var(--bg-hover, #f4f4f4);
  color: var(--text-2);
}
.sm-action-pill.ok {
  background: #e8f5e9;
  color: #2e7d32;
}
.sm-tool-hint {
  margin-top: 6px;
  font-size: 11px;
  color: var(--text-2);
}
.sm-cursor {
  display: inline-block;
  margin-left: 1px;
  animation: sm-blink 1s step-end infinite;
}
@keyframes sm-blink { 50% { opacity: 0; } }

.sm-dock-quick {
  display: flex;
  gap: 8px;
  padding: 0 12px 8px;
}
.sm-quick {
  border: 1px solid var(--border-0, #ddd);
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
}
.sm-quick:hover:not(:disabled) { background: var(--bg-hover, #f5f5f5); }
.sm-quick:disabled { opacity: .5; cursor: default; }

.sm-dock-form {
  border-top: 1px solid var(--border-0, #eee);
  padding: 10px 12px 12px;
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px;
  align-items: end;
}
.sm-dock-input {
  grid-column: 1 / -1;
  width: 100%;
  resize: none;
  border: 1px solid var(--border-0, #ddd);
  border-radius: 12px;
  padding: 10px 12px;
  background: var(--bg-0, #fff);
  color: inherit;
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.sm-dock-bar {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.sm-send {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 999px;
  background: #1b5e20;
  color: #fff;
  font-size: 16px;
  cursor: pointer;
}
.sm-send:disabled { opacity: .45; cursor: default; }

@media (max-width: 900px) {
  .sm-workspace,
  .sm-workspace.chat-open {
    grid-template-columns: 1fr;
    padding-right: 0;
  }
  .sm-episodes {
    min-height: 0;
    max-height: 220px;
    height: auto;
  }
  .sm-chat-dock {
    width: calc(100vw - 16px);
    right: 8px;
    bottom: 8px;
    height: min(70vh, 560px);
  }
}

.sm-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: rgba(0,0,0,.35);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.sm-modal {
  width: min(440px, 100%);
  max-height: min(86vh, 720px);
  overflow: auto;
  background: var(--bg-0, #fff);
  color: inherit;
  border-radius: 16px;
  border: 1px solid var(--border-0, #e5e5e5);
  box-shadow: 0 20px 50px rgba(0,0,0,.2);
}
.sm-modal-head,
.sm-modal-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 14px 16px;
}
.sm-modal-head { border-bottom: 1px solid var(--border-0, #eee); }
.sm-modal-foot {
  border-top: 1px solid var(--border-0, #eee);
  justify-content: flex-end;
}
.sm-modal-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sm-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}
.sm-field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sm-mini-actions { display: flex; gap: 10px; }
.sm-link {
  border: none;
  background: none;
  color: #2e7d32;
  cursor: pointer;
  font-size: 12px;
  padding: 0;
}
.sm-seg {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sm-seg button {
  border: 1px solid var(--border-0, #ddd);
  background: transparent;
  color: inherit;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}
.sm-seg button.active {
  background: #1b5e20;
  border-color: #1b5e20;
  color: #fff;
}
.sm-ep-checks {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 180px;
  overflow: auto;
  padding: 4px 0;
}
.sm-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}
</style>
