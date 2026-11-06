<template>
  <Teleport to="body">
    <div v-if="open" class="voice-picker-overlay" @click.self="close">
      <div class="voice-picker-dialog card">
        <div class="voice-picker-head">
          <div>
            <h3 class="voice-picker-title">选择音色</h3>
            <p class="dim voice-picker-sub">
              最多选择 {{ max }} 个；含系统内置音色，亦可上传项目 MP3（须 3~10 秒，生成时取每段前 3 秒）
            </p>
          </div>
          <div class="voice-picker-head-actions">
            <button
              v-if="canManage"
              type="button"
              class="btn btn-sm btn-primary"
              :disabled="uploading"
              @click="triggerUpload"
            >
              {{ uploading ? '上传中…' : '上传音色' }}
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="close">关闭</button>
          </div>
          <input
            ref="fileInput"
            type="file"
            accept=".mp3,audio/mpeg,audio/mp3"
            hidden
            @change="onFileChange"
          >
        </div>

        <div v-if="!items.length" class="dim voice-picker-empty">
          {{ canManage ? '暂无可用音色。可等待系统音色加载，或上传 MP3 参考音频' : '暂无可用音色' }}
        </div>
        <div v-else class="voice-picker-grid">
          <button
            v-for="item in items"
            :key="item.id"
            type="button"
            class="voice-picker-card"
            :class="{
              selected: pendingIds.includes(item.id),
              disabled: !pendingIds.includes(item.id) && pendingIds.length >= max,
              system: item.isSystem,
            }"
            @click="toggle(item.id)"
          >
            <div class="voice-picker-card-head">
              <span class="voice-picker-name">
                <span v-if="item.isSystem" class="voice-picker-system-tag">系统</span>
                {{ item.name }}
              </span>
              <span v-if="item.duration" class="voice-picker-duration">{{ formatVoiceDuration(item.duration) }}</span>
            </div>
            <audio
              v-if="item.path"
              class="voice-picker-audio"
              :src="'/' + item.path"
              controls
              preload="none"
              @click.stop
            />
            <div v-if="item.description" class="dim voice-picker-desc">{{ item.description }}</div>
            <div class="voice-picker-card-foot">
              <span class="dim voice-picker-select-hint">
                {{ pendingIds.includes(item.id) ? '已选' : '点击选择' }}
              </span>
              <button
                v-if="canManage && !item.isSystem"
                type="button"
                class="btn btn-sm danger"
                @click.stop="removeVoice(item)"
              >
                删除
              </button>
            </div>
          </button>
        </div>

        <div class="voice-picker-foot">
          <span class="dim">{{ pendingIds.length ? `已选 ${pendingIds.length}/${max}` : '未选择音色' }}</span>
          <div class="voice-picker-actions">
            <button type="button" class="btn btn-sm" @click="close">取消</button>
            <button type="button" class="btn btn-primary btn-sm" @click="confirm">确认</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { assetAPI } from '~/composables/useApi'
import { formatVoiceDuration, voiceRefFromAsset, MAX_VOICE_REFS, isSystemVoiceAsset } from '~/utils/voice-refs.js'
import { normalizeMediaPath } from '~/utils/media-url.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  voices: { type: Array, default: () => [] },
  selected: { type: Array, default: () => [] },
  max: { type: Number, default: MAX_VOICE_REFS },
  /** 传入后可在弹窗内上传/删除项目音色 */
  dramaId: { type: [Number, String], default: null },
})

const emit = defineEmits(['close', 'confirm', 'change'])

const pendingIds = ref([])
const uploading = ref(false)
const fileInput = ref(null)

const canManage = computed(() => {
  const id = Number(props.dramaId)
  return Number.isFinite(id) && id > 0
})

const scopedDramaId = computed(() => {
  const id = Number(props.dramaId)
  return Number.isFinite(id) && id > 0 ? id : null
})

const items = computed(() => {
  const dramaId = scopedDramaId.value
  return (props.voices || [])
    .filter((v) => {
      if (isSystemVoiceAsset(v)) return true
      if (!dramaId) return true
      const rowDramaId = Number(v?.drama_id ?? v?.dramaId)
      // 无 drama_id 的非系统旧数据不展示，避免串到其他项目
      return Number.isFinite(rowDramaId) && rowDramaId === dramaId
    })
    .map(v => ({
      id: v.id,
      name: v.name || `音色#${v.id}`,
      duration: v.duration,
      description: v.description || '',
      path: normalizeMediaPath(v.local_path || v.localPath || v.url),
      isSystem: isSystemVoiceAsset(v),
    }))
    .filter(v => v.path)
    .sort((a, b) => {
      if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1
      return Number(b.id) - Number(a.id)
    })
})

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    pendingIds.value = (props.selected || [])
      .map(ref => ref.asset_id ?? ref.assetId)
      .filter(Boolean)
    if (scopedDramaId.value) {
      try {
        await reloadVoices()
      } catch {
        /* parent toast / empty list */
      }
    }
  },
)

function toggle(id) {
  const idx = pendingIds.value.indexOf(id)
  if (idx >= 0) {
    pendingIds.value.splice(idx, 1)
    return
  }
  if (pendingIds.value.length >= props.max) return
  pendingIds.value.push(id)
}

function close() {
  emit('close')
}

function confirm() {
  const picked = items.value
    .filter(item => pendingIds.value.includes(item.id))
    .map(item => {
      const asset = (props.voices || []).find(v => v.id === item.id)
      return voiceRefFromAsset(asset)
    })
    .filter(Boolean)
  emit('confirm', picked.slice(0, props.max))
  emit('close')
}

function triggerUpload() {
  fileInput.value?.click()
}

async function reloadVoices() {
  const dramaId = Number(props.dramaId)
  if (!Number.isFinite(dramaId) || dramaId <= 0) return
  const rows = await assetAPI.list({ drama_id: dramaId, type: 'voice' })
  const list = Array.isArray(rows) ? rows : (rows?.items || [])
  emit(
    'change',
    list.filter((row) => isSystemVoiceAsset(row) || Number(row?.drama_id ?? row?.dramaId) === dramaId),
  )
}

async function onFileChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || !canManage.value) return

  const name = window.prompt('请输入音色名称', file.name.replace(/\.mp3$/i, '') || '音色参考')
  if (!name?.trim()) return

  uploading.value = true
  try {
    const form = new FormData()
    form.append('file', file)
    form.append('type', 'voice')
    form.append('name', name.trim())
    form.append('drama_id', String(props.dramaId))
    await assetAPI.upload(form)
    toast.success('音色上传成功')
    await reloadVoices()
  } catch (err) {
    toast.error(err?.message || '上传失败')
  } finally {
    uploading.value = false
  }
}

async function removeVoice(item) {
  if (!canManage.value) return
  if (!window.confirm(`确定删除音色「${item.name}」？`)) return
  try {
    await assetAPI.del(item.id)
    pendingIds.value = pendingIds.value.filter(id => id !== item.id)
    toast.success('已删除')
    await reloadVoices()
  } catch (err) {
    toast.error(err?.message || '删除失败')
  }
}
</script>

<style scoped>
.voice-picker-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.voice-picker-dialog {
  width: min(720px, 100%);
  max-height: min(80vh, 720px);
  display: flex;
  flex-direction: column;
  padding: 16px;
}

.voice-picker-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.voice-picker-head-actions {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  flex-shrink: 0;
}

.voice-picker-title {
  margin: 0;
  font-size: 16px;
}

.voice-picker-sub {
  margin: 4px 0 0;
  font-size: 12px;
  max-width: 420px;
}

.voice-picker-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  overflow: auto;
  flex: 1;
  min-height: 180px;
  padding: 2px;
}

.voice-picker-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-2);
  text-align: left;
  cursor: pointer;
  color: inherit;
}

.voice-picker-card.selected {
  border-color: var(--primary);
  box-shadow: 0 0 0 1px var(--primary);
  background: color-mix(in srgb, var(--primary) 8%, var(--bg-2));
}

.voice-picker-card.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.voice-picker-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.voice-picker-name {
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.voice-picker-system-tag {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--primary) 35%, transparent);
  padding: 1px 6px;
  border-radius: 999px;
}

.voice-picker-card.system {
  border-color: color-mix(in srgb, var(--primary) 28%, var(--border));
}

.voice-picker-duration {
  font-size: 11px;
  color: var(--text-3);
  background: var(--bg-3);
  padding: 2px 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

.voice-picker-audio {
  width: 100%;
  height: 32px;
}

.voice-picker-desc {
  font-size: 11px;
  line-height: 1.4;
}

.voice-picker-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
}

.voice-picker-select-hint {
  font-size: 11px;
}

.voice-picker-empty {
  padding: 40px 16px;
  text-align: center;
}

.voice-picker-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.voice-picker-actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 640px) {
  .voice-picker-grid {
    grid-template-columns: 1fr;
  }
}
</style>
