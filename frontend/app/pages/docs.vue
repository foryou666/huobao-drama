<template>
  <div class="docs-page">
    <aside class="docs-nav card">
      <div class="docs-brand">
        <div class="kicker">API Docs</div>
        <h1>视频 Open API</h1>
        <p class="dim">路径对齐灵鹿 · 本站积分计费</p>
      </div>
      <nav class="toc">
        <a
          v-for="item in toc"
          :key="item.id"
          :href="`#${item.id}`"
          :class="{ active: activeId === item.id }"
          @click="activeId = item.id"
        >
          {{ item.label }}
        </a>
      </nav>
      <div class="docs-nav-actions">
        <NuxtLink class="btn btn-sm btn-primary" to="/open-platform">生成 Access Key</NuxtLink>
        <a class="btn btn-sm" :href="docsMdUrl" target="_blank" rel="noopener">docs.md</a>
        <a class="btn btn-sm" :href="modelsMdUrl" target="_blank" rel="noopener">models.md</a>
      </div>
    </aside>

    <main class="docs-main">
      <header class="docs-hero card" id="overview">
        <h2>影光工场 · 视频 Open API</h2>
        <p>
          兼容上游灵鹿视频协议（<code>/v1/videos</code>、<code>/v1/media/tasks</code>、<code>/v1/models</code>）。
          使用开放平台 <code>yg_</code> Access Key；按本站积分扣费（100 积分 = 1 元）。
        </p>
        <div class="hero-meta">
          <div>
            <span class="meta-label">Base URL</span>
            <code>{{ openBase }}</code>
            <button type="button" class="btn btn-sm btn-ghost" @click="copy(openBase, 'base')">
              {{ copied === 'base' ? '已复制' : '复制' }}
            </button>
          </div>
          <div>
            <span class="meta-label">鉴权</span>
            <code>Authorization: Bearer yg_…</code>
          </div>
        </div>
      </header>

      <section class="card docs-section" id="quickstart">
        <h3>快速开始</h3>
        <ol class="steps">
          <li>在 <NuxtLink to="/open-platform">开放平台</NuxtLink> 生成 Access Key，保存明文。</li>
          <li>配置 Base URL 为 <code>{{ openBase }}</code>。</li>
          <li>从 <code>GET /v1/models</code> 复制模型 ID，发起请求。</li>
        </ol>
        <pre class="code">{{ curlCreate }}</pre>
        <button type="button" class="btn btn-sm" @click="copy(curlCreate, 'create')">
          {{ copied === 'create' ? '已复制' : '复制 curl' }}
        </button>
        <p class="dim tip">保存返回的 <code>id</code>，之后只查询原任务，不要重复创建以免重复扣费。</p>
        <pre class="code">{{ curlPoll }}</pre>
      </section>

      <section class="card docs-section" id="auth">
        <h3>认证与地址</h3>
        <table class="docs-table">
          <thead>
            <tr><th>场景</th><th>地址</th><th>鉴权</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>视频 Open API</td>
              <td><code>{{ openBase }}</code></td>
              <td><code>Authorization: Bearer yg_…</code></td>
            </tr>
          </tbody>
        </table>
        <p class="dim tip">Key 只放服务端；本站 Key 不能调上游灵鹿，上游 Key 也不能调本站。</p>
      </section>

      <section class="card docs-section" id="endpoints">
        <h3>接口一览</h3>
        <table class="docs-table">
          <thead>
            <tr><th>方法</th><th>路径</th><th>用途</th></tr>
          </thead>
          <tbody>
            <tr v-for="ep in endpoints" :key="ep.path">
              <td><code>{{ ep.method }}</code></td>
              <td><code>{{ ep.path }}</code></td>
              <td>{{ ep.desc }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card docs-section" id="models">
        <h3>模型与价目</h3>
        <p class="dim tip">
          下列为文档缓存；线上以
          <code>GET /v1/models</code>
          为准。
          <button type="button" class="btn btn-sm" :disabled="modelsLoading" @click="loadModels">
            {{ modelsLoading ? '加载中…' : '刷新列表' }}
          </button>
        </p>
        <p v-if="modelsError" class="error">{{ modelsError }}</p>
        <div v-else-if="!models.length && !modelsLoading" class="dim">
          暂无模型。也可查看
          <a :href="modelsMdUrl" target="_blank" rel="noopener">models.md</a>。
        </div>
        <table v-else-if="models.length" class="docs-table models-table">
          <thead>
            <tr>
              <th>名称</th>
              <th>model</th>
              <th>接口</th>
              <th>计费</th>
              <th>分辨率</th>
              <th>参考价</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in models" :key="m.id">
              <td>{{ m.label }}</td>
              <td><code>{{ m.id }}</code></td>
              <td><code>{{ m.api }}</code></td>
              <td>{{ m.billing === 'per_second' ? '按秒' : '按条' }}</td>
              <td>{{ (m.resolutions || []).join(', ') }}</td>
              <td class="price-cell">{{ formatModelPrice(m) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card docs-section" id="create">
        <h3>创建视频参数</h3>
        <table class="docs-table">
          <thead>
            <tr><th>字段</th><th>必填</th><th>说明</th></tr>
          </thead>
          <tbody>
            <tr v-for="f in fields" :key="f.name">
              <td><code>{{ f.name }}</code></td>
              <td>{{ f.required }}</td>
              <td>{{ f.desc }}</td>
            </tr>
          </tbody>
        </table>
        <p class="dim tip"><code>preset</code> 由本站固定为 <code>discount</code>，可省略。</p>
      </section>

      <section class="card docs-section" id="status">
        <h3>任务状态</h3>
        <table class="docs-table">
          <thead>
            <tr><th>status</th><th>含义</th></tr>
          </thead>
          <tbody>
            <tr><td><code>processing</code> / <code>queued</code></td><td>生成中</td></tr>
            <tr><td><code>completed</code></td><td>完成，使用 <code>url</code> / <code>video_url</code></td></tr>
            <tr><td><code>failed</code></td><td>失败，见 <code>error.message</code></td></tr>
            <tr><td><code>cancelled</code></td><td>已取消</td></tr>
          </tbody>
        </table>
      </section>

      <section class="card docs-section" id="errors">
        <h3>错误码</h3>
        <table class="docs-table">
          <thead>
            <tr><th>HTTP</th><th>code</th><th>处理</th></tr>
          </thead>
          <tbody>
            <tr v-for="e in errors" :key="e.code">
              <td>{{ e.http }}</td>
              <td><code>{{ e.code }}</code></td>
              <td>{{ e.hint }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card docs-section" id="links">
        <h3>相关链接</h3>
        <ul class="link-list">
          <li><NuxtLink to="/open-platform">开放平台 · 生成 Key / MCP</NuxtLink></li>
          <li><a :href="docsMdUrl" target="_blank" rel="noopener">完整 Markdown · docs.md</a></li>
          <li><a :href="modelsMdUrl" target="_blank" rel="noopener">模型目录 · models.md</a></li>
          <li><a :href="llmsUrl" target="_blank" rel="noopener">AI 索引 · llms.txt</a></li>
          <li><a :href="discoverUrl" target="_blank" rel="noopener">发现页 JSON</a></li>
        </ul>
      </section>
    </main>
  </div>
</template>

<script setup>
useHead({ title: 'API 文档' })

const PUBLIC_ORIGIN = 'https://ai.weikuaiche.cn'
const openBase = `${PUBLIC_ORIGIN}/api/v1/open`
const docsMdUrl = `${openBase}/docs.md`
const modelsMdUrl = `${openBase}/docs/models.md`
const llmsUrl = `${openBase}/llms.txt`
const discoverUrl = `${openBase}/`

const toc = [
  { id: 'overview', label: '概览' },
  { id: 'quickstart', label: '快速开始' },
  { id: 'auth', label: '认证' },
  { id: 'endpoints', label: '接口' },
  { id: 'models', label: '模型价目' },
  { id: 'create', label: '创建参数' },
  { id: 'status', label: '任务状态' },
  { id: 'errors', label: '错误码' },
  { id: 'links', label: '相关链接' },
]

const endpoints = [
  { method: 'GET', path: '/v1/models', desc: '可调用模型与积分价目' },
  { method: 'GET', path: '/v1/me', desc: '账号与积分余额' },
  { method: 'POST', path: '/v1/videos', desc: '创建视频任务' },
  { method: 'GET', path: '/v1/videos/{id}', desc: '查询视频任务' },
  { method: 'POST', path: '/v1/media/tasks', desc: '创建媒体任务' },
  { method: 'GET', path: '/v1/media/tasks/{id}', desc: '查询媒体任务' },
]

const fields = [
  { name: 'model', required: '是', desc: '公开模型 ID' },
  { name: 'prompt', required: '是', desc: '画面描述' },
  { name: 'seconds', required: '按模型', desc: '时长（秒）；也接受 duration' },
  { name: 'resolution', required: '按模型', desc: '如 480p / 720p；也接受 size' },
  { name: 'aspect_ratio', required: '按模型', desc: '如 16:9 / 9:16' },
  { name: 'image_urls', required: '否', desc: '参考图 URL 数组' },
  { name: 'video_urls', required: '否', desc: '参考视频 URL 数组' },
  { name: 'audio_urls', required: '否', desc: '参考音频 URL 数组' },
  { name: 'inputs', required: '否', desc: 'media_tasks：{kind,role,url}[]' },
]

const errors = [
  { http: 400, code: 'invalid_request', hint: '检查 model / 参数' },
  { http: 401, code: 'unauthorized', hint: '检查 yg_ Access Key' },
  { http: 402, code: 'insufficient_credits', hint: '充值后重试' },
  { http: 403, code: 'forbidden', hint: '无会员或无权访问任务' },
  { http: 404, code: 'not_found', hint: '任务不存在' },
  { http: 502, code: 'upstream_error', hint: '稍后重试或联系支持' },
]

const activeId = ref('overview')
const copied = ref('')
const models = ref([])
const modelsLoading = ref(false)
const modelsError = ref('')

const curlCreate = `curl -X POST "${openBase}/v1/videos" \\
  -H "Authorization: Bearer $YG_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "seedance-2.0-fast-per-video",
    "prompt": "镜头缓慢穿过云海",
    "seconds": 5,
    "resolution": "720p",
    "aspect_ratio": "16:9"
  }'`

const curlPoll = `curl "${openBase}/v1/videos/<id>" \\
  -H "Authorization: Bearer $YG_API_KEY"`

function formatModelPrice(m) {
  const costs = m.credit_cost_by_resolution || {}
  const unit = m.billing === 'per_second' ? '积分/秒' : '积分/条'
  return Object.entries(costs)
    .map(([res, c]) => `${res} ${c}${unit}≈¥${(Number(c) / 100).toFixed(2)}`)
    .join('；') || '—'
}

async function copy(text, kind) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = kind
    setTimeout(() => {
      if (copied.value === kind) copied.value = ''
    }, 1600)
  } catch {
    alert('复制失败，请手动选中')
  }
}

async function loadModels() {
  modelsLoading.value = true
  modelsError.value = ''
  try {
    const res = await fetch(`${openBase}/docs/models.json`)
    if (!res.ok) throw new Error(`加载失败 HTTP ${res.status}`)
    const json = await res.json()
    models.value = Array.isArray(json?.data) ? json.data : []
    if (!models.value.length) modelsError.value = '暂无公开模型'
  } catch (e) {
    modelsError.value = e?.message || '加载失败'
    models.value = []
  } finally {
    modelsLoading.value = false
  }
}

onMounted(() => {
  void loadModels()
})
</script>

<style scoped>
.docs-page {
  display: grid;
  grid-template-columns: 240px minmax(0, 1fr);
  gap: 16px;
  max-width: 1100px;
  margin: 0 auto;
  padding: 20px 16px 64px;
  align-items: start;
}
.docs-nav {
  position: sticky;
  top: 16px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.docs-brand h1 {
  margin: 4px 0 6px;
  font-size: 20px;
}
.kicker {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-2, #888);
}
.toc {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.toc a {
  color: var(--text-1);
  text-decoration: none;
  padding: 6px 8px;
  border-radius: 8px;
  font-size: 13px;
}
.toc a:hover,
.toc a.active {
  background: var(--bg-2, rgba(0, 0, 0, 0.04));
  color: var(--text-0);
}
.docs-nav-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.docs-main {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.card {
  background: var(--bg-1, #fff);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 18px 20px;
}
.docs-hero h2,
.docs-section h3 {
  margin: 0 0 10px;
}
.docs-hero p,
.tip {
  line-height: 1.6;
  color: var(--text-1);
}
.hero-meta {
  display: grid;
  gap: 10px;
  margin-top: 14px;
}
.hero-meta > div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.meta-label {
  font-size: 12px;
  color: var(--text-2);
  min-width: 64px;
}
.code {
  margin: 12px 0;
  padding: 12px;
  border-radius: 8px;
  background: var(--bg-2, #f4f5f7);
  border: 1px solid var(--border);
  overflow-x: auto;
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.steps {
  margin: 0;
  padding-left: 18px;
  line-height: 1.7;
  color: var(--text-1);
}
.docs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.docs-table th,
.docs-table td {
  border-bottom: 1px solid var(--border);
  padding: 8px 6px;
  text-align: left;
  vertical-align: top;
}
.docs-table th {
  color: var(--text-2);
  font-weight: 600;
}
.price-cell {
  font-size: 12px;
  line-height: 1.45;
}
.error { color: #b42318; }
.link-list {
  margin: 0;
  padding-left: 18px;
  line-height: 1.9;
}
@media (max-width: 860px) {
  .docs-page {
    grid-template-columns: 1fr;
  }
  .docs-nav {
    position: static;
  }
}
</style>
