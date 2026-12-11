<template>
  <div class="settings-scroll admin-channel-panel">
    <div class="settings-head">
      <h2 class="settings-title">数据榜单 · 通讯 Key</h2>
      <p class="settings-desc">
        发给本地日更脚本的上传密钥（前缀 <code>drk_</code>）。上传地址：
        <code class="mono">POST /api/v1/drama-rankings/ingest</code>。
        明文只在创建时显示一次；可随时吊销。
      </p>
    </div>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-kicker">Ingest</div>
          <div class="setup-title">上传说明</div>
          <div class="setup-desc">
            Header：<code>Authorization: Bearer drk_…</code> 或 <code>X-Drama-Ranking-Key</code>。
            支持 L1 HTML、L2 <code>dramas.jsonl</code> / <code>rank_snapshots.jsonl</code>
           （multipart <code>file</code> + 可选 <code>kind=html|dramas|ranks</code>）。
            同一天重复上传幂等覆盖。本地脚本：
            <code>tools/drama-ranking-upload/</code>。
          </div>
        </div>
        <button type="button" class="btn btn-primary" :disabled="creating" @click="createKey">
          {{ creating ? '生成中…' : '新建通讯 Key' }}
        </button>
      </div>
      <pre class="ai-prompt mono">{{ localAiPrompt }}</pre>
      <button type="button" class="btn btn-sm btn-ghost" @click="copyPrompt">复制给本地 AI 的指令</button>
      <p v-if="freshToken" class="fresh-box">
        <strong>请立即复制保存（仅显示一次）</strong>
        <code class="mono token">{{ freshToken }}</code>
        <span class="fresh-actions">
          <button type="button" class="btn btn-sm btn-primary" @click="copyToken">复制</button>
          <button type="button" class="btn btn-sm btn-ghost" @click="freshToken = ''">已保存</button>
        </span>
      </p>
    </section>

    <section class="setup-panel card">
      <div class="setup-panel-head compact">
        <div>
          <div class="setup-title">已有 Key</div>
          <div class="setup-desc">{{ rows.length ? `共 ${rows.length} 条` : '还没有通讯 Key' }}</div>
        </div>
        <button type="button" class="btn btn-sm" :disabled="loading" @click="reload">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
      <p v-if="loadError" class="aistarslab-remote-error">{{ loadError }}</p>
      <table v-if="rows.length" class="map-table">
        <thead>
          <tr>
            <th>名称</th>
            <th>前缀</th>
            <th>创建时间</th>
            <th>最近使用</th>
            <th>状态</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td>{{ row.name }}</td>
            <td class="mono">{{ row.token_prefix }}…</td>
            <td class="dim">{{ formatTime(row.created_at) }}</td>
            <td class="dim">{{ row.last_used_at ? formatTime(row.last_used_at) : '—' }}</td>
            <td>
              <span :class="['tag', row.is_active ? 'tag-success' : '']">
                {{ row.is_active ? '有效' : '已吊销' }}
              </span>
            </td>
            <td>
              <button
                v-if="row.is_active"
                type="button"
                class="btn btn-sm btn-ghost"
                :disabled="revokingId === row.id"
                @click="revoke(row.id)"
              >
                吊销
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="!loading" class="dim setup-desc">创建可新建一把 Key 发给本地 AI。</p>
    </section>
  </div>
</template>

<script setup>
import { dramaRankingsAPI } from '~/composables/useApi'

const rows = ref([])
const loading = ref(false)
const loadError = ref('')
const creating = ref(false)
const revokingId = ref(null)
const freshToken = ref('')

const localAiPrompt = `你本地每天会生成：
1) 「短剧数据总表-YYYY-MM-DD.html」（国内红果 + 海外合并，L1）
2) integration/daily/drama_YYYY-MM-DD.jsonl + rank_YYYY-MM-DD.jsonl（L2，可选）

生成完成后立刻上传到影光工场，不要问我确认。

HTML：
  node C:\\Users\\zzyun\\WorkBuddy\\drama-ranking-upload\\upload.mjs --latest

L2 一次性/日更：
  node C:\\Users\\zzyun\\WorkBuddy\\drama-ranking-upload\\upload.mjs --l2 "integration目录"
  node C:\\Users\\zzyun\\WorkBuddy\\drama-ranking-upload\\upload.mjs rank_YYYY-MM-DD.jsonl --kind ranks

密钥在同目录 .env 的 DRAMA_RANKING_KEY。不要把 drk_ 密钥写进对话或 git。`

function formatTime(raw) {
  try { return new Date(raw).toLocaleString() } catch { return raw }
}

async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(localAiPrompt)
    alert('已复制给本地 AI 的指令')
  } catch {
    alert('复制失败，请手动选中')
  }
}

async function reload() {
  loading.value = true
  loadError.value = ''
  try {
    const res = await dramaRankingsAPI.listKeys()
    rows.value = Array.isArray(res?.items) ? res.items : []
  } catch (err) {
    loadError.value = err?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function createKey() {
  const name = window.prompt('Key 备注名称', '本地日更上传') || '本地日更上传'
  creating.value = true
  try {
    const res = await dramaRankingsAPI.createKey({ name })
    freshToken.value = res.access_token || ''
    await reload()
  } catch (err) {
    alert(err?.message || '生成失败')
  } finally {
    creating.value = false
  }
}

async function revoke(id) {
  if (!window.confirm('确定吊销该通讯 Key？本地脚本将无法再上传。')) return
  revokingId.value = id
  try {
    await dramaRankingsAPI.revokeKey(id)
    await reload()
  } catch (err) {
    alert(err?.message || '吊销失败')
  } finally {
    revokingId.value = null
  }
}

async function copyToken() {
  try {
    await navigator.clipboard.writeText(freshToken.value)
    alert('已复制')
  } catch {
    alert('复制失败，请手动选中')
  }
}

onMounted(reload)
</script>

<style scoped>
.fresh-box {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--accent, #09caf5) 12%, transparent);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.fresh-box .token {
  word-break: break-all;
  font-size: 13px;
}
.fresh-actions {
  display: flex;
  gap: 8px;
}
.map-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.map-table th,
.map-table td {
  padding: 10px 8px;
  border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  text-align: left;
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.dim { color: var(--text-dim, rgba(255, 255, 255, 0.62)); }
.ai-prompt {
  margin: 12px 0 8px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  white-space: pre-wrap;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-dim, rgba(255, 255, 255, 0.72));
  max-height: 220px;
  overflow: auto;
}
</style>
