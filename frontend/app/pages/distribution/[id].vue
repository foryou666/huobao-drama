<template>
  <DistributionDesk>
  <div class="dist-page">
    <header class="dist-head">
      <div>
        <NuxtLink to="/distribution" class="dist-back">返回全球发行</NuxtLink>
        <h1>{{ isNew ? '新建漫剧' : form.title || '编辑漫剧' }}</h1>
        <p v-if="code" class="dim">{{ code }} · {{ statusLabel }}</p>
      </div>
      <div class="dist-actions">
        <button v-if="editable" type="button" class="btn" :disabled="saving" @click="save">保存草稿</button>
        <button v-if="status === 'draft' && !isNew" type="button" class="btn" @click="removeTitle">删除</button>
        <button v-if="!editable" type="button" class="btn" :disabled="saving" @click="saveNote">保存备注</button>
      </div>
    </header>

    <p v-if="error" class="dist-error">{{ error }}</p>
    <p v-if="status === 'rejected'" class="dist-reject">需修改：{{ rejectReason || '请按审核意见改完后重新提交。' }}</p>

    <form @submit.prevent="submitTitle">
      <fieldset :disabled="!editable">
        <section class="dist-card">
          <h2>剧目信息</h2>
          <div class="dist-grid">
            <label>源小说 / IP<input v-model="form.source_ip" class="input" maxlength="40" placeholder="没有原著可以不填" /></label>
            <label>剧名 <small>{{ form.title.length }}/18</small>
              <input v-model="form.title" class="input" maxlength="18" placeholder="例如：超神裁缝" />
            </label>
            <label>受众频道
              <select v-model="form.audience" class="input">
                <option value="">请选择</option>
                <option v-for="item in meta?.audiences || []" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label>创作类型
              <select v-model="form.creation_type" class="input">
                <option value="">请选择</option>
                <option v-for="item in meta?.creation_types || []" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label>总集数
              <input v-model.number="form.total_episodes" class="input" type="number" min="1" max="200" />
            </label>
            <label>付费卡点集数
              <input v-model.number="form.paywall_episode" class="input" type="number" min="0" />
            </label>
            <label>连载状态
              <select v-model="form.serial_status" class="input">
                <option v-for="item in meta?.serial_statuses || []" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label>渠道分发范围
              <select v-model="form.channel_scope" class="input">
                <option v-for="item in meta?.channel_scopes || []" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
          </div>
          <p class="dim">单集建议长于 60 秒。总集数越多，转化通常越好，建议 10 集以上。付费卡点填 0 表示不设。</p>
          <p class="dim">{{ scopeHint }}</p>
          <p class="dist-label">画面比例</p>
          <label v-for="item in meta?.aspect_ratios || []" :key="item.id" class="dist-radio">
            <input v-model="form.aspect_ratio" type="radio" :value="item.id" /> {{ item.label }}
          </label>
          <p class="dist-label">分类</p>
          <div class="dist-checks">
            <label v-for="item in meta?.categories || []" :key="item.id">
              <input v-model="form.categories" type="checkbox" :value="item.id" /> {{ item.label }}
            </label>
          </div>
          <label>简介<textarea v-model="form.synopsis" class="input" rows="4" maxlength="2000" /></label>
        </section>

        <section class="dist-card">
          <h2>导演和主角</h2>
          <div class="dist-inline">
            <input v-model="directorDraft" class="input" maxlength="20" placeholder="导演，回车添加" @keydown.enter.prevent="addDirector" />
            <button type="button" class="btn" @click="addDirector">添加</button>
          </div>
          <div class="dist-chips">
            <button v-for="name in form.directors" :key="name" type="button" class="dist-chip" @click="form.directors = form.directors.filter((item) => item !== name)">
              {{ name }} ×
            </button>
          </div>
          <div class="dist-inline">
            <input v-model="characterName" class="input" maxlength="20" placeholder="角色名" />
            <label class="btn">
              上传定妆图
              <input type="file" accept="image/jpeg,image/png" hidden @change="addCharacter" />
            </label>
          </div>
          <div class="dist-cast">
            <article v-for="(item, index) in form.characters" :key="`${item.name}-${index}`">
              <img v-if="item.image_url" :src="item.image_url" alt="" />
              <span>{{ item.name }}</span>
              <button type="button" @click="form.characters.splice(index, 1)">移除</button>
            </article>
          </div>
        </section>

        <section class="dist-card">
          <div class="dist-card-head">
            <h2>分发平台</h2>
            <span>已选 {{ form.platforms.length }}/{{ meta?.counts.total || 0 }}</span>
          </div>
          <div class="dist-actions">
            <button type="button" class="btn" @click="selectRegion('domestic')">全选国内</button>
            <button type="button" class="btn" @click="selectRegion('overseas')">全选海外</button>
            <button type="button" class="btn" @click="form.platforms = []">清空</button>
          </div>
          <div v-for="group in platformGroups" :key="group.name" class="dist-platform-group">
            <h3>{{ group.name }}</h3>
            <div class="dist-checks">
              <label v-for="item in group.items" :key="item.id">
                <input v-model="form.platforms" type="checkbox" :value="item.id" /> {{ item.name }}
              </label>
            </div>
          </div>
        </section>

        <section class="dist-card">
          <h2>封面海报</h2>
          <div class="dist-covers">
            <article v-for="rule in meta?.cover_rules || []" :key="rule.key">
              <img v-if="form.covers[rule.key]?.url" :src="form.covers[rule.key].url" alt="" />
              <div v-else class="dist-ph">未上传</div>
              <strong>{{ rule.label }}</strong>
              <p>{{ rule.spec }}</p>
              <label class="btn">
                选择图片
                <input type="file" accept="image/jpeg,image/png" hidden @change="onCover(rule.key, $event)" />
              </label>
            </article>
          </div>
        </section>

        <section class="dist-card">
          <h2>原创证明</h2>
          <p class="dim">抖音等平台审核会看这些图。单张 JPG / PNG，不超过 5MB，每类最多 9 张。</p>
          <article v-for="rule in meta?.proof_rules || []" :key="rule.key" class="dist-proof">
            <strong>{{ rule.label }} · 至少 {{ rule.min }} 张 · 已传 {{ form.proofs[rule.key].length }}</strong>
            <p>{{ rule.spec }}</p>
            <div class="dist-proof-row">
              <figure v-for="(item, index) in form.proofs[rule.key]" :key="item.path">
                <img :src="item.url" alt="" />
                <button type="button" @click="form.proofs[rule.key].splice(index, 1)">移除</button>
              </figure>
              <label v-if="form.proofs[rule.key].length < 9" class="dist-add">
                + 上传
                <input type="file" accept="image/jpeg,image/png" multiple hidden @change="onProof(rule.key, $event)" />
              </label>
            </div>
          </article>
        </section>
      </fieldset>

      <section class="dist-card">
        <h2>成片</h2>
        <p class="dim">
          已上传 {{ uploadedCount }} / 提交所需 {{ form.total_episodes || 0 }} / 审核通过 {{ approvedCount }}。
          文件名里带集数（如 第12集.mp4）会自动对上。单集不超过 500MB。
        </p>
        <label v-if="editable" class="btn">
          批量上传成片
          <input type="file" accept="video/mp4,video/quicktime,video/webm,.m4v" multiple hidden @change="onBatch" />
        </label>
        <p v-if="uploadMsg" class="dim">{{ uploadMsg }}</p>
        <table class="dist-table">
          <thead>
            <tr><th>集数</th><th>时长</th><th>状态</th><th>高光</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="slot in slots" :key="slot.episode_number">
              <td>第{{ slot.episode_number }}集</td>
              <td>{{ slot.duration_sec ? `${slot.duration_sec}s` : '—' }}</td>
              <td>
                {{ episodeLabel(slot.status) }}
                <small v-if="slot.reject_reason">{{ slot.reject_reason }}</small>
              </td>
              <td><input type="checkbox" :checked="slot.highlight" :disabled="!canTouchEpisode(slot)" @change="toggleHighlight(slot, $event)" /></td>
              <td>
                <label v-if="canTouchEpisode(slot)" class="dist-link">
                  {{ slot.video_path ? '替换' : '上传' }}
                  <input type="file" accept="video/mp4,video/quicktime,video/webm,.m4v" hidden @change="onEpisode(slot, $event)" />
                </label>
                <button v-if="slot.video_path && editable" type="button" class="dist-link" @click="clearEpisode(slot)">删除</button>
                <a v-if="slot.video_url" :href="slot.video_url" target="_blank" rel="noopener">查看</a>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="dist-card">
        <h2>备注</h2>
        <textarea v-model="form.note" class="input" rows="4" maxlength="2000" placeholder="给发行同学的说明，例如期望上线时间和账号偏好" />
        <label v-if="editable" class="dist-accept">
          <input v-model="form.accept_terms" type="checkbox" />
          我确认成片、海报和原创证明真实有效，并同意按标准条款发行：创作者获得平台结算的 70%，发行服务费 30%，按月结算。
        </label>
        <button v-if="editable" class="btn btn-primary" type="submit" :disabled="saving">
          {{ status === 'rejected' ? '重新提交审核' : '提交审核' }}
        </button>
      </section>
    </form>
  </div>
  </DistributionDesk>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { distributionAPI } from '~/composables/useApi'

const route = useRoute()
const router = useRouter()
const meta = ref(null)
const titleId = ref(null)
const code = ref('')
const status = ref('draft')
const rejectReason = ref('')
const editable = ref(true)
const episodes = ref([])
const error = ref('')
const uploadMsg = ref('')
const saving = ref(false)
const directorDraft = ref('')
const characterName = ref('')
const skipLoad = ref(false)

const form = reactive({
  source_ip: '',
  title: '',
  audience: '',
  categories: [],
  creation_type: '',
  directors: [],
  characters: [],
  total_episodes: 10,
  paywall_episode: 0,
  serial_status: 'completed',
  channel_scope: 'platform',
  aspect_ratio: '9:16',
  synopsis: '',
  platforms: [],
  covers: {
    portrait_23: { path: '', url: '' },
    portrait_710: { path: '', url: '' },
    landscape_169: { path: '', url: '' },
  },
  proofs: { edit: [], ai: [], script: [], license: [] },
  note: '',
  accept_terms: false,
})

const isNew = computed(() => route.params.id === 'new' && !titleId.value)
const statusLabel = computed(() => meta.value?.title_statuses?.find((item) => item.id === status.value)?.label || status.value)
const scopeHint = computed(() => meta.value?.channel_scopes?.find((item) => item.id === form.channel_scope)?.hint || '')
const platformGroups = computed(() => {
  const map = new Map()
  for (const item of meta.value?.platforms || []) {
    const name = `${item.region === 'overseas' ? '海外' : '国内'} · ${item.group}`
    if (!map.has(name)) map.set(name, [])
    map.get(name).push(item)
  }
  return [...map.entries()].map(([name, items]) => ({ name, items }))
})
const slots = computed(() => {
  const map = new Map(episodes.value.map((item) => [item.episode_number, item]))
  const total = Number(form.total_episodes) || 0
  return Array.from({ length: Math.max(0, Math.min(total, 200)) }, (_, index) => map.get(index + 1) || {
    episode_number: index + 1,
    status: 'empty',
    video_path: '',
    video_url: '',
    highlight: false,
    duration_sec: 0,
    reject_reason: '',
  })
})
const uploadedCount = computed(() => slots.value.filter((item) => item.video_path).length)
const approvedCount = computed(() => slots.value.filter((item) => item.status === 'approved').length)

function episodeLabel(id) {
  if (id === 'empty') return '待上传'
  return meta.value?.episode_statuses?.find((item) => item.id === id)?.label || id
}

function canTouchEpisode(slot) {
  return editable.value || slot.status === 'rejected'
}

function applyTitle(data) {
  titleId.value = data.id
  code.value = data.code
  status.value = data.status
  rejectReason.value = data.reject_reason
  editable.value = data.editable
  episodes.value = data.episodes || []
  form.source_ip = data.source_ip
  form.title = data.title
  form.audience = data.audience
  form.categories = data.categories || []
  form.creation_type = data.creation_type
  form.directors = data.directors || []
  form.characters = data.characters || []
  form.total_episodes = data.total_episodes
  form.paywall_episode = data.paywall_episode
  form.serial_status = data.serial_status || 'completed'
  form.channel_scope = data.channel_scope || 'platform'
  form.aspect_ratio = data.aspect_ratio || '9:16'
  form.synopsis = data.synopsis
  form.platforms = data.platforms || []
  form.covers = data.covers
  form.proofs = data.proofs
  form.note = data.note
}

function payload() {
  return {
    source_ip: form.source_ip,
    title: form.title,
    audience: form.audience,
    categories: form.categories,
    creation_type: form.creation_type,
    directors: form.directors,
    characters: form.characters.map((item) => ({ name: item.name, image_path: item.image_path })),
    total_episodes: Number(form.total_episodes),
    paywall_episode: Number(form.paywall_episode || 0),
    serial_status: form.serial_status,
    channel_scope: form.channel_scope,
    aspect_ratio: form.aspect_ratio,
    synopsis: form.synopsis,
    platforms: form.platforms,
    covers: {
      portrait_23: form.covers.portrait_23?.path || '',
      portrait_710: form.covers.portrait_710?.path || '',
      landscape_169: form.covers.landscape_169?.path || '',
    },
    proofs: {
      edit: form.proofs.edit.map((item) => item.path),
      ai: form.proofs.ai.map((item) => item.path),
      script: form.proofs.script.map((item) => item.path),
      license: form.proofs.license.map((item) => item.path),
    },
    note: form.note,
  }
}

async function ensureSaved() {
  error.value = ''
  const body = payload()
  if (!titleId.value) {
    const created = await distributionAPI.create(body)
    titleId.value = created.id
    code.value = created.code
    skipLoad.value = true
    await router.replace(`/distribution/${created.id}`)
    return created.id
  }
  await distributionAPI.update(titleId.value, body)
  return titleId.value
}

async function save() {
  saving.value = true
  try {
    await ensureSaved()
    error.value = ''
    uploadMsg.value = '草稿已保存'
  } catch (err) {
    error.value = err?.message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function saveNote() {
  if (!titleId.value) return
  saving.value = true
  try {
    await distributionAPI.saveNote(titleId.value, form.note)
    uploadMsg.value = '备注已保存'
  } catch (err) {
    error.value = err?.message || '备注保存失败'
  } finally {
    saving.value = false
  }
}

async function submitTitle() {
  saving.value = true
  error.value = ''
  try {
    if (!form.accept_terms) throw new Error('请先勾选发行合作条款')
    const id = await ensureSaved()
    const saved = await distributionAPI.submit(id)
    applyTitle(saved)
    uploadMsg.value = '已提交审核'
  } catch (err) {
    error.value = err?.message || '提交失败'
  } finally {
    saving.value = false
  }
}

async function removeTitle() {
  if (!titleId.value) {
    await router.push('/distribution')
    return
  }
  if (!window.confirm('删除这部草稿？')) return
  await distributionAPI.remove(titleId.value)
  await router.push('/distribution')
}

function addDirector() {
  const name = directorDraft.value.trim()
  if (!name || form.directors.includes(name) || form.directors.length >= 8) return
  form.directors.push(name)
  directorDraft.value = ''
}

function selectRegion(region) {
  const ids = (meta.value?.platforms || []).filter((item) => item.region === region).map((item) => item.id)
  form.platforms = [...new Set([...form.platforms, ...ids])]
}

async function addCharacter(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  const name = characterName.value.trim()
  if (!file) return
  if (!name) {
    error.value = '请先写角色名，再上传定妆图'
    return
  }
  try {
    const uploaded = await distributionAPI.upload(file, 'character')
    form.characters.push({ name, image_path: uploaded.path, image_url: uploaded.url })
    characterName.value = ''
  } catch (err) {
    error.value = err?.message || '定妆图上传失败'
  }
}

async function onCover(key, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  try {
    const uploaded = await distributionAPI.upload(file, key)
    form.covers[key] = { path: uploaded.path, url: uploaded.url }
  } catch (err) {
    error.value = err?.message || '海报上传失败'
  }
}

async function onProof(key, event) {
  const files = [...(event.target.files || [])]
  event.target.value = ''
  try {
    for (const file of files) {
      if (form.proofs[key].length >= 9) break
      const uploaded = await distributionAPI.upload(file, key)
      form.proofs[key].push({ path: uploaded.path, url: uploaded.url })
    }
  } catch (err) {
    error.value = err?.message || '证明材料上传失败'
  }
}

function episodeNumberFromName(name) {
  const matched = String(name).match(/第\s*(\d+)\s*集/) || String(name).match(/(\d{1,3})/)
  const number = matched ? Number(matched[1]) : 0
  if (number >= 1 && number <= Number(form.total_episodes)) return number
  return 0
}

function upsertEpisode(saved) {
  const next = episodes.value.filter((item) => item.episode_number !== saved.episode_number)
  next.push(saved)
  episodes.value = next.sort((a, b) => a.episode_number - b.episode_number)
}

async function uploadEpisode(number, file, highlight) {
  const id = await ensureSaved()
  uploadMsg.value = `正在上传第 ${number} 集…`
  const uploaded = await distributionAPI.upload(file, 'episode')
  const saved = await distributionAPI.saveEpisode(id, number, {
    video_path: uploaded.path,
    name: `第${number}集`,
    highlight,
  })
  upsertEpisode(saved)
}

async function onEpisode(slot, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  try {
    await uploadEpisode(slot.episode_number, file, slot.highlight)
    uploadMsg.value = `第 ${slot.episode_number} 集已上传`
  } catch (err) {
    error.value = err?.message || '成片上传失败'
  }
}

async function onBatch(event) {
  const files = [...(event.target.files || [])]
  event.target.value = ''
  const used = new Set(slots.value.filter((item) => item.video_path).map((item) => item.episode_number))
  try {
    for (const file of files) {
      let number = episodeNumberFromName(file.name)
      if (!number || used.has(number)) {
        number = slots.value.find((item) => !used.has(item.episode_number))?.episode_number || 0
      }
      if (!number) break
      used.add(number)
      await uploadEpisode(number, file, false)
    }
    uploadMsg.value = '批量上传结束'
  } catch (err) {
    error.value = err?.message || '批量上传中断'
  }
}

async function clearEpisode(slot) {
  if (!titleId.value) return
  await distributionAPI.removeEpisode(titleId.value, slot.episode_number)
  episodes.value = episodes.value.filter((item) => item.episode_number !== slot.episode_number)
}

async function toggleHighlight(slot, event) {
  if (!slot.video_path) {
    event.target.checked = false
    error.value = '先上传成片，再标记高光'
    return
  }
  try {
    const id = await ensureSaved()
    const saved = await distributionAPI.saveEpisode(id, slot.episode_number, {
      video_path: slot.video_path,
      name: `第${slot.episode_number}集`,
      highlight: event.target.checked,
    })
    upsertEpisode(saved)
  } catch (err) {
    error.value = err?.message || '高光标记失败'
  }
}

async function load(id) {
  const data = await distributionAPI.title(id)
  applyTitle(data)
}

onMounted(async () => {
  try {
    meta.value = await distributionAPI.meta()
    if (route.params.id !== 'new') await load(Number(route.params.id))
  } catch (err) {
    error.value = err?.message || '剧目加载失败'
  }
})

watch(() => route.params.id, async (id, prev) => {
  if (!prev || id === prev) return
  if (skipLoad.value) {
    skipLoad.value = false
    return
  }
  if (id && id !== 'new') {
    try {
      await load(Number(id))
    } catch (err) {
      error.value = err?.message || '剧目加载失败'
    }
  }
})
</script>

<style scoped>
/* layout .content 限高且 overflow:hidden，页面根节点必须自己滚 */
.dist-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  box-sizing: border-box;
  width: 100%;
  max-width: 980px;
  margin: 0 auto;
  padding: 28px 20px 80px;
  color: var(--text-1);
}
.dist-back { color: var(--accent-text); font-size: 13px; }
.dist-head, .dist-card-head, .dist-actions, .dist-inline { display: flex; justify-content: space-between; gap: 8px; align-items: center; flex-wrap: wrap; }
.dist-head h1 { margin: 8px 0 0; color: var(--text-0); }
.dist-error { color: #f87171; }
.dist-reject { padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, #f87171 16%, var(--bg-1)); }
.dist-card { margin-top: 14px; padding: 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-1); }
.dist-card h2 { margin: 0 0 12px; font-size: 16px; color: var(--text-0); }
.dist-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.dist-card label, .dist-label { display: grid; gap: 4px; font-size: 13px; color: var(--text-2); }
.dist-label { margin: 12px 0 6px; }
.dist-radio { display: flex; gap: 6px; align-items: center; margin: 4px 0; }
.dist-checks { display: flex; flex-wrap: wrap; gap: 8px 14px; }
.dist-checks label { display: flex; gap: 6px; align-items: center; }
.dist-chips, .dist-cast, .dist-covers, .dist-proof-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.dist-chip { border: 1px solid var(--border); background: var(--bg-2); color: inherit; border-radius: 999px; padding: 4px 10px; cursor: pointer; }
.dist-cast article, .dist-covers article { width: 140px; }
.dist-cast img, .dist-covers img, .dist-proof-row img { width: 120px; height: 160px; object-fit: cover; border-radius: 8px; background: var(--bg-2); }
.dist-covers article { width: 280px; }
.dist-covers img, .dist-ph { width: 100%; height: 140px; }
.dist-ph { display: grid; place-items: center; border: 1px dashed var(--border); border-radius: 8px; color: var(--text-2); }
.dist-covers p, .dist-proof p { color: var(--text-2); font-size: 12px; line-height: 1.5; }
.dist-add { width: 120px; height: 160px; display: grid; place-items: center; border: 1px dashed var(--border); border-radius: 8px; cursor: pointer; }
.dist-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
.dist-table th, .dist-table td { padding: 8px 6px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }
.dist-table small { display: block; color: #f87171; }
.dist-link { border: 0; background: transparent; color: var(--accent-text); cursor: pointer; margin-right: 8px; }
.dist-accept { display: flex; gap: 8px; align-items: flex-start; margin: 12px 0; }
fieldset { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
@media (max-width: 800px) { .dist-grid { grid-template-columns: 1fr; } }
</style>
