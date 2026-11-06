<template>
  <div class="open-page">
    <header class="open-head">
      <div>
        <div class="kicker">Open Platform</div>
        <h1>开放平台</h1>
        <p class="desc">
          WorkBuddy 连接器支持 <strong>OAuth 一键授权</strong>（推荐）。
          也可生成 Access Key（<code>yg_</code>）供本地 Agent / 调试直连 MCP 与 OpenAPI。
        </p>
      </div>
      <button class="btn btn-primary" :disabled="creating" @click="createKey">
        {{ creating ? '生成中…' : '生成 Access Key' }}
      </button>
    </header>

    <section class="card howto">
      <div class="section-title">WorkBuddy 接入（OAuth）</div>
      <ol>
        <li>部署后确保公网可访问：MCP、`/oauth/*`、`/.well-known/*`。</li>
        <li>将仓库 <code>workbuddy-connector/</code> 打 zip，在开放平台提交「连接器」审核。</li>
        <li>用户在 WorkBuddy 搜索「影光工场」→ 连接 → 浏览器登录影光账号授权。</li>
        <li>对话里自然语言出片：创建会话 → 轮询进展 → 拿成片与画布链接。</li>
      </ol>
      <p class="mono dim">MCP：{{ mcpUrl }}</p>
      <p class="mono dim">OAuth：{{ origin }}/oauth/authorize</p>
      <p class="mono dim">OpenAPI：{{ origin }}/api/v1/openapi/session</p>
    </section>

    <section v-if="freshToken" class="card fresh">
      <div class="fresh-title">请立即复制保存（仅显示一次）</div>
      <code class="token mono">{{ freshToken }}</code>
      <div class="fresh-actions">
        <button class="btn btn-primary" @click="copyToken">复制</button>
        <button class="btn btn-ghost" @click="freshToken = ''">已保存，关闭</button>
      </div>
    </section>

    <section class="card">
      <div class="section-title">Access Key（调试 / 非 WorkBuddy Agent）</div>
      <p v-if="loading" class="dim">加载中…</p>
      <p v-else-if="!items.length" class="dim">暂无密钥。WorkBuddy 用户一般无需生成，直接用 OAuth。</p>
      <table v-else class="key-table">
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
          <tr v-for="item in items" :key="item.id">
            <td>{{ item.name }}</td>
            <td class="mono">{{ item.token_prefix }}…</td>
            <td class="dim">{{ formatTime(item.created_at) }}</td>
            <td class="dim">{{ item.last_used_at ? formatTime(item.last_used_at) : '—' }}</td>
            <td>
              <span :class="['tag', item.is_active ? 'tag-ok' : 'tag-off']">
                {{ item.is_active ? '有效' : '已吊销' }}
              </span>
            </td>
            <td>
              <button
                v-if="item.is_active"
                class="btn btn-sm btn-ghost danger"
                :disabled="revokingId === item.id"
                @click="revokeKey(item.id)"
              >
                吊销
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import { agentKeysAPI } from '~/composables/useApi'

useHead({ title: '开放平台' })

const items = ref<any[]>([])
const loading = ref(true)
const creating = ref(false)
const revokingId = ref<number | null>(null)
const freshToken = ref('')
const origin = computed(() => (typeof window !== 'undefined' ? window.location.origin : 'https://ai.weikuaiche.cn'))
const mcpUrl = computed(() => `${origin.value}/api/v1/mcp`)

function formatTime(raw: string) {
  try { return new Date(raw).toLocaleString() } catch { return raw }
}

async function load() {
  loading.value = true
  try {
    const res = await agentKeysAPI.list()
    items.value = res?.items || []
  } catch (err: any) {
    alert(err?.message || '加载失败')
  } finally {
    loading.value = false
  }
}

async function createKey() {
  const name = window.prompt('密钥备注名称（可选）', 'Agent') || 'Agent'
  creating.value = true
  try {
    const res = await agentKeysAPI.create({ name })
    freshToken.value = res.access_token
    await load()
  } catch (err: any) {
    alert(err?.message || '生成失败')
  } finally {
    creating.value = false
  }
}

async function revokeKey(id: number) {
  if (!window.confirm('确定吊销？')) return
  revokingId.value = id
  try {
    await agentKeysAPI.revoke(id)
    await load()
  } catch (err: any) {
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

onMounted(load)
</script>

<style scoped>
.open-page {
  max-width: 920px;
  margin: 0 auto;
  padding: 28px 20px 64px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.open-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.kicker {
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-dim, #888);
}
.open-head h1 { margin: 4px 0 8px; font-size: 28px; }
.desc {
  margin: 0;
  color: var(--text-dim, #aaa);
  max-width: 620px;
  line-height: 1.5;
}
.card {
  background: var(--surface, #161616);
  border: 1px solid var(--border, #2a2a2a);
  border-radius: 12px;
  padding: 18px 20px;
}
.fresh {
  border-color: #c9a227;
  background: linear-gradient(180deg, rgba(245, 197, 24, 0.08), transparent);
}
.fresh-title { font-weight: 600; margin-bottom: 10px; }
.token {
  display: block;
  word-break: break-all;
  padding: 12px;
  background: #0d0d0d;
  border-radius: 8px;
  font-size: 13px;
}
.fresh-actions { display: flex; gap: 8px; margin-top: 12px; }
.section-title { font-weight: 600; margin-bottom: 12px; }
.key-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.key-table th,
.key-table td {
  text-align: left;
  padding: 10px 8px;
  border-bottom: 1px solid var(--border, #2a2a2a);
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.dim { color: var(--text-dim, #888); }
.tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
}
.tag-ok { background: rgba(102, 187, 106, 0.15); color: #81c784; }
.tag-off { background: rgba(158, 158, 158, 0.15); color: #9e9e9e; }
.danger { color: #ef5350; }
.howto ol { margin: 0; padding-left: 18px; line-height: 1.7; }
@media (max-width: 720px) {
  .open-head { flex-direction: column; }
  .key-table { display: block; overflow-x: auto; }
}
</style>
