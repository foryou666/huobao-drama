<template>
  <div class="open-page">
    <header class="open-head">
      <div>
        <div class="kicker">Open Platform</div>
        <h1>开放平台</h1>
        <p class="desc">
          生成 Access Key，用于 WorkBuddy MCP，或对接灵鹿兼容的视频 Open API（本站已上架的活动模型）。
          完整说明见 <NuxtLink to="/docs">API 文档</NuxtLink>。
        </p>
      </div>
      <div class="head-actions">
        <NuxtLink class="btn" to="/docs">API 文档</NuxtLink>
        <button class="btn btn-primary" :disabled="creating" @click="createKey">
          {{ creating ? '生成中…' : '生成 Access Key' }}
        </button>
      </div>
    </header>

    <section ref="mcpCard" class="card" :class="{ fresh: !!freshToken }">
      <div class="section-title">WorkBuddy 自定义连接器</div>
      <p class="dim note">
        点右上角生成后，这段配置会自动填入你的密钥。复制整段，粘贴到 WorkBuddy：连接器 → 自定义连接器 → 添加 MCP。完整密钥只在本次显示。
      </p>
      <pre class="token mono">{{ mcpConfigText }}</pre>
      <div class="fresh-actions">
        <button class="btn btn-primary" :disabled="!freshToken" @click="copyMcp">
          {{ copied === 'mcp' ? '已复制' : '复制 MCP 配置' }}
        </button>
        <button v-if="freshToken" class="btn btn-ghost" @click="copyToken">
          {{ copied === 'key' ? '已复制' : '只复制密钥' }}
        </button>
        <button v-if="freshToken" class="btn btn-ghost" @click="dismissFresh">已保存，关闭</button>
      </div>
    </section>

    <section class="card">
      <div class="section-title">视频 Open API（灵鹿兼容）</div>
      <p class="dim note">
        路径对齐上游灵鹿：用同一把 <code>yg_</code> Access Key，按本站积分扣费（100 积分 = 1 元）。Base URL：
      </p>
      <pre class="token mono">{{ openApiBase }}</pre>
      <div class="fresh-actions" style="margin-bottom: 12px">
        <button class="btn btn-ghost" @click="copyOpenBase">
          {{ copied === 'open' ? '已复制' : '复制 Base URL' }}
        </button>
      </div>
      <ul class="cap-list">
        <li><strong>GET /v1/models</strong><span class="dim">可调用模型与积分价目</span></li>
        <li><strong>POST /v1/videos</strong><span class="dim">提交视频（Seedance / MiniMax / Wan 等）</span></li>
        <li><strong>GET /v1/videos/{'{id}'}</strong><span class="dim">查询进度与成片 URL</span></li>
        <li><strong>POST /v1/media/tasks</strong><span class="dim">media_tasks 型号（与上游同路径）</span></li>
        <li><strong>GET /v1/me</strong><span class="dim">账号与积分余额</span></li>
      </ul>
      <p class="dim note">请求示例（把 KEY 换成你的 Access Key）：</p>
      <pre class="token mono">{{ openApiExample }}</pre>
      <div class="fresh-actions">
        <button class="btn btn-ghost" @click="copyOpenExample">
          {{ copied === 'curl' ? '已复制' : '复制 curl 示例' }}
        </button>
      </div>
    </section>

    <section class="card">
      <div class="section-title">能做什么</div>
      <ul class="cap-list">
        <li v-for="item in capabilities" :key="item.title">
          <strong>{{ item.title }}</strong>
          <span class="dim">{{ item.desc }}</span>
        </li>
      </ul>
      <div class="rules">
        <p><strong>记住这几条：</strong></p>
        <ul>
          <li>视频默认 <strong>Seedance 2.0 · 480p</strong>；画幅必选，仅 <strong>9:16 / 16:9</strong>。</li>
          <li>抖音复刻：固定 <strong>S 2.5 Flash · 480p</strong>；单段最长 30s，超长本机多段复刻后再用剪映拼接。</li>
          <li>MCP 生图默认 <strong>seedream 5.5 · 1.5k</strong>；资产生图前先问风格；人物统一 <strong>16:9 白底四视图</strong>。</li>
          <li>分辨率可说「改成 720p / 1080p」；不要替你扩写提示词。</li>
        </ul>
      </div>
    </section>

    <section class="card">
      <div class="section-title">常用话术（点复制，贴到 WorkBuddy）</div>
      <p class="dim note">按顺序用同一会话续说即可；助手若追问画幅、风格或换演材料，直接回复。</p>
      <div class="prompt-list">
        <div v-for="(item, idx) in prompts" :key="item.id" class="prompt-row">
          <div class="prompt-meta">
            <span class="prompt-tag">{{ item.tag }}</span>
            <span class="prompt-title">{{ item.title }}</span>
          </div>
          <pre class="prompt-text">{{ item.text }}</pre>
          <button class="btn btn-sm btn-ghost" @click="copyPrompt(item.text, idx)">
            {{ copiedPrompt === idx ? '已复制' : '复制话术' }}
          </button>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="section-title">已生成的 Access Key</div>
      <p v-if="loading" class="dim">加载中…</p>
      <p v-else-if="!items.length" class="dim">还没有密钥。生成后，上方配置会带上完整密钥。</p>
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

const FRESH_KEY = 'yg-open-platform-fresh-token'
const items = ref<any[]>([])
const loading = ref(true)
const creating = ref(false)
const revokingId = ref<number | null>(null)
const freshToken = ref('')
const copied = ref<'mcp' | 'key' | 'open' | 'curl' | ''>('')
const copiedPrompt = ref<number | null>(null)
const mcpCard = ref<HTMLElement | null>(null)
/** WorkBuddy MCP 必须走公网域名，禁止随当前浏览 origin（localhost / IP）变化 */
const MCP_PUBLIC_ORIGIN = 'https://ai.weikuaiche.cn'
const mcpUrl = computed(() => `${MCP_PUBLIC_ORIGIN}/api/v1/mcp`)
const openApiBase = computed(() => `${MCP_PUBLIC_ORIGIN}/api/v1/open`)
const openApiExample = computed(() => {
  const key = freshToken.value || 'yg_你的AccessKey'
  return [
    `curl -sS ${openApiBase.value}/v1/models \\`,
    `  -H "Authorization: Bearer ${key}"`,
    '',
    `curl -sS ${openApiBase.value}/v1/videos \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"model":"seedance-2.0-fast-per-video","prompt":"一只猫在阳光下伸懒腰","seconds":5,"resolution":"720p","aspect_ratio":"16:9"}'`,
  ].join('\n')
})
const mcpConfigText = computed(() => JSON.stringify({
  mcpServers: {
    'yingguang-drama': {
      type: 'streamableHttp',
      url: mcpUrl.value,
      headers: {
        Authorization: `Bearer ${freshToken.value || 'yg_点右上角生成后自动填入'}`,
      },
    },
  },
}, null, 2))

const capabilities = [
  { title: '会话生视频', desc: '自然语言出片；默认 Seedance 2.0 · 480p，需选画幅。' },
  { title: '抖音复刻换演', desc: '优先本机下片 upload 后 prepare(video_path)；或贴链接服务器代下。再上传换演图出片。' },
  { title: '剧本图片资产', desc: '默认 seedream 5.5；自动抽角色/场景/道具；先问风格；人物强制四视图。' },
  { title: '单张生图 / 参考图', desc: '默认 seedream 5.5 · 1.5k；海报、分镜、定妆；可先上传参考。' },
  { title: '查进度与积分', desc: '轮询会话结果，或查询当前账号积分余额。' },
]

const prompts = [
  {
    id: 'video-vertical',
    tag: '视频',
    title: '竖屏短片',
    text: '生成一段古风打斗短片，竖屏 9:16，720p',
  },
  {
    id: 'video-horizontal',
    tag: '视频',
    title: '横屏宣传',
    text: '做一条 16:9 产品宣传片，默认分辨率即可',
  },
  {
    id: 'douyin-remake',
    tag: '复刻',
    title: '抖音链接换演',
    text: 'https://v.douyin.com/【换成真实口令】/ 帮我换演复刻',
  },
  {
    id: 'douyin-remake-go',
    tag: '复刻',
    title: '续答开始复刻',
    text: '图1换女主，气质偏甜，开始复刻',
  },
  {
    id: 'douyin-assets-first',
    tag: '复刻',
    title: '复刻先出资产',
    text: '先出资产图',
  },
  {
    id: 'assets-batch',
    tag: '资产',
    title: '剧本一键出资产',
    text: '下面是剧本，请自动生成所有图片资产：\n\n【把剧本贴在这里】',
  },
  {
    id: 'style-semi3d',
    tag: '风格',
    title: '续答风格（半写实 3D）',
    text: '2. 半写实 3D',
  },
  {
    id: 'style-live',
    tag: '风格',
    title: '续答风格（仿真人）',
    text: '1. 仿真人写实',
  },
  {
    id: 'char-sheet',
    tag: '人物',
    title: '单人四视图',
    text: '生成女主苏晚的人物资产四视图，齐肩黑发，白衬衫，清冷气质',
  },
  {
    id: 'image-poster',
    tag: '生图',
    title: '海报',
    text: '画一张赛博朋克城市夜景竖版海报，霓虹雨夜，电影级构图',
  },
]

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

function rememberFresh(token: string) {
  freshToken.value = token
  try {
    if (token) sessionStorage.setItem(FRESH_KEY, token)
    else sessionStorage.removeItem(FRESH_KEY)
  } catch { /* ignore */ }
}

function dismissFresh() {
  rememberFresh('')
  copied.value = ''
}

async function createKey() {
  const name = window.prompt('密钥备注名称（可选）', 'WorkBuddy') || 'WorkBuddy'
  creating.value = true
  try {
    const res = await agentKeysAPI.create({ name })
    rememberFresh(res.access_token)
    copied.value = ''
    await load()
    await nextTick()
    mcpCard.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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

async function copyText(text: string, kind: 'mcp' | 'key' | 'open' | 'curl') {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = kind
    copiedPrompt.value = null
  } catch {
    alert('复制失败，请手动选中')
  }
}

function copyMcp() {
  if (!freshToken.value) return
  return copyText(mcpConfigText.value, 'mcp')
}

function copyToken() {
  if (!freshToken.value) return
  return copyText(freshToken.value, 'key')
}

function copyOpenBase() {
  return copyText(openApiBase.value, 'open')
}

function copyOpenExample() {
  return copyText(openApiExample.value, 'curl')
}

async function copyPrompt(text: string, idx: number) {
  try {
    await navigator.clipboard.writeText(text)
    copiedPrompt.value = idx
    copied.value = ''
  } catch {
    alert('复制失败，请手动选中')
  }
}

onMounted(() => {
  try { freshToken.value = sessionStorage.getItem(FRESH_KEY) || '' } catch { /* ignore */ }
  load()
})
</script>

<style scoped>
.open-page {
  max-width: 920px;
  width: 100%;
  margin: 0 auto;
  padding: 28px 20px 64px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  overflow-y: auto;
}
.open-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.head-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
.kicker {
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-2, var(--text-dim, #888));
}
.open-head h1 {
  margin: 4px 0 8px;
  font-size: 28px;
  color: var(--text-0);
}
.desc {
  margin: 0;
  color: var(--text-1, var(--text-dim, #666));
  max-width: 620px;
  line-height: 1.5;
}
.card {
  background: var(--bg-1, var(--surface, #fff));
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 18px 20px;
  color: var(--text-0);
}
.fresh {
  border-color: color-mix(in srgb, #c9a227 70%, var(--border));
  background: color-mix(in srgb, #f5c518 10%, var(--bg-1));
}
.token,
.prompt-text {
  display: block;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  padding: 12px;
  background: var(--bg-2, #f0f2f5);
  color: var(--text-0);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.55;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.token { word-break: break-all; }
.note { margin: 0 0 12px; line-height: 1.6; color: var(--text-1); }
.fresh-actions { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
.section-title {
  font-weight: 600;
  margin-bottom: 12px;
  color: var(--text-0);
}
.cap-list {
  list-style: none;
  margin: 0 0 14px;
  padding: 0;
  display: grid;
  gap: 10px;
}
.cap-list li {
  display: grid;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-2, rgba(0, 0, 0, 0.03));
  color: var(--text-0);
}
.cap-list strong { font-size: 14px; color: var(--text-0); }
.rules {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--bg-2, rgba(0, 0, 0, 0.03));
  border: 1px solid var(--border);
  color: var(--text-0);
}
.rules p { margin: 0 0 6px; color: var(--text-0); }
.rules ul {
  margin: 0;
  padding-left: 18px;
  line-height: 1.7;
  color: var(--text-1);
}
.prompt-list {
  display: grid;
  gap: 12px;
}
.prompt-row {
  display: grid;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-2, rgba(0, 0, 0, 0.03));
}
.prompt-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}
.prompt-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent, #c9a227) 18%, transparent);
  color: var(--accent, #8a6a10);
}
.prompt-title { font-weight: 600; font-size: 13px; color: var(--text-0); }
.prompt-row .btn { justify-self: start; }
.key-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  color: var(--text-0);
}
.key-table th,
.key-table td {
  text-align: left;
  padding: 10px 8px;
  border-bottom: 1px solid var(--border);
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.dim { color: var(--text-1, var(--text-dim, #666)); }
.tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
}
.tag-ok { background: rgba(102, 187, 106, 0.15); color: #2e7d32; }
.tag-off { background: rgba(158, 158, 158, 0.18); color: #616161; }
html[data-theme="dark"] .tag-ok { color: #81c784; }
html[data-theme="dark"] .tag-off { color: #9e9e9e; }
html[data-theme="dark"] .prompt-tag { color: #e0c060; }
.danger { color: #ef5350; }
@media (max-width: 720px) {
  .open-head { flex-direction: column; }
  .key-table { display: block; overflow-x: auto; }
}
</style>
