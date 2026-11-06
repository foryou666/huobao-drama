<template>
  <div class="page ep-page">
    <header class="ep-head">
      <div>
        <h1 class="ep-title">形象成片</h1>
        <p class="ep-desc">
          从固定形象库选 1 个主口播、最多 2 个配角，写下今日卖点。当前可预览人选并生成口播提纲。定妆图和出片模型确定后再接一键出片。
        </p>
      </div>
      <p class="ep-count dim">{{ ENTERPRISE_IP_SERIES.length }} 套 · {{ characterTotal }} 人</p>
    </header>

    <div class="ep-layout">
      <aside class="ep-series card">
        <label class="ep-search">
          <span class="sr-only">搜索形象</span>
          <input v-model="keyword" class="input" placeholder="搜索系列或人物" />
        </label>
        <div v-for="group in groupedSeries" :key="group.name" class="ep-group">
          <h2 class="ep-group-name">{{ group.name }}</h2>
          <button
            v-for="series in group.items"
            :key="series.id"
            type="button"
            class="ep-series-btn"
            :class="{ active: series.id === activeSeriesId && !keyword.trim() }"
            @click="selectSeries(series.id)"
          >
            <span>{{ series.name }}</span>
            <span class="dim">{{ series.characters.length }}</span>
          </button>
        </div>
      </aside>

      <section class="ep-cast">
        <div class="ep-cast-head">
          <div>
            <h2>{{ activeSeries.name }}</h2>
            <p class="dim">{{ activeSeries.work }} · {{ activeSeries.fit }}</p>
          </div>
        </div>
        <p v-if="activeSeries.note" class="ep-note">{{ activeSeries.note }}</p>
        <p v-if="keyword.trim() && !visibleCharacters.length" class="ep-empty dim">没有匹配的人物</p>
        <div v-else class="ep-grid">
          <button
            v-for="item in visibleCharacters"
            :key="item.character.id"
            type="button"
            class="ep-card"
            :class="{
              focused: item.character.id === focusId,
              lead: item.character.id === leadId,
              support: supportIds.includes(item.character.id),
            }"
            @click="previewCharacter(item.character.id)"
          >
            <span class="ep-avatar" aria-hidden="true">{{ item.character.name.slice(0, 1) }}</span>
            <span class="ep-card-copy">
              <span class="ep-card-name">{{ item.character.name }}</span>
              <span class="dim ep-card-role">{{ item.character.role }} · {{ item.series.name }}</span>
            </span>
            <span v-if="item.character.id === leadId" class="tag tag-accent">主</span>
            <span v-else-if="supportIds.includes(item.character.id)" class="tag">配</span>
          </button>
        </div>
      </section>

      <aside class="ep-side">
        <section class="card ep-preview">
          <div class="ep-portrait" aria-hidden="true">
            <span>{{ focusCharacter ? focusCharacter.name.slice(0, 1) : '形' }}</span>
            <small>定妆图待生成</small>
          </div>
          <template v-if="focusCharacter && focusSeries">
            <h2>{{ focusCharacter.name }}</h2>
            <p class="dim">{{ focusSeries.name }} · {{ focusSeries.work }}</p>
            <p class="ep-pitch">{{ focusCharacter.pitch }}</p>
            <p v-if="focusCharacter.caution" class="ep-caution">{{ focusCharacter.caution }}</p>
            <div class="ep-assign">
              <button type="button" class="btn btn-primary btn-sm" @click="setLead(focusCharacter.id)">设为主口播</button>
              <button type="button" class="btn btn-sm" :disabled="!canAddSupport" @click="addSupport(focusCharacter.id)">
                加入配角
              </button>
              <button
                v-if="isInCast(focusCharacter.id)"
                type="button"
                class="btn btn-sm"
                @click="removeFromCast(focusCharacter.id)"
              >
                移出本条
              </button>
            </div>
            <p v-if="assignHint" class="ep-hint">{{ assignHint }}</p>
          </template>
          <p v-else class="dim">从左边点一个人物，先看设定再决定谁出镜。</p>
        </section>

        <section class="card ep-compose">
          <h2>今日一条</h2>
          <ol class="ep-steps">
            <li :class="{ done: !!leadId }">选主形象</li>
            <li :class="{ done: canBrief }">写卖点</li>
            <li class="wait">定妆图 · 等模型</li>
            <li class="lock">一键出片 · 未开放</li>
          </ol>
          <div v-if="leadCharacter" class="ep-picks">
            <span class="tag tag-accent">主 {{ leadCharacter.name }}</span>
            <span v-for="item in supportCharacters" :key="item.id" class="tag">
              配 {{ item.name }}
              <button type="button" class="ep-x" @click="removeFromCast(item.id)">×</button>
            </span>
          </div>
          <label class="ep-field">
            <span>企业或店名</span>
            <input v-model="company" class="input" maxlength="40" placeholder="例如：城南面馆" />
          </label>
          <label class="ep-field">
            <span>今日卖点</span>
            <textarea
              v-model="pitch"
              class="textarea"
              rows="4"
              maxlength="200"
              placeholder="例如：牛肉面午市第二份半价，到晚上七点"
            />
          </label>
          <label class="ep-field">
            <span>画幅</span>
            <select v-model="aspect" class="input">
              <option value="9:16">9:16 竖屏</option>
              <option value="16:9">16:9 横屏</option>
            </select>
          </label>
          <div class="ep-actions">
            <button type="button" class="btn btn-primary" :disabled="!canBrief" @click="copyBrief">
              复制今日提纲
            </button>
            <button type="button" class="btn" disabled title="定妆图和出片模型确定后开放">
              一键出片
            </button>
          </div>
          <p class="dim ep-lock-note">一键出片尚未提交生成，也不会扣积分。</p>
          <textarea v-if="brief" class="textarea ep-brief" rows="12" readonly :value="brief" />
        </section>
      </aside>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import {
  ENTERPRISE_IP_GROUPS,
  ENTERPRISE_IP_SERIES,
  enterpriseCharacterCount,
  findEnterpriseCharacter,
} from '~/constants/enterprise-ip-catalog.js'

definePageMeta({ layout: 'default' })
useHead({ title: '形象成片' })

const characterTotal = enterpriseCharacterCount()
const keyword = ref('')
const activeSeriesId = ref(ENTERPRISE_IP_SERIES[0].id)
const focusId = ref(ENTERPRISE_IP_SERIES[0].characters[0].id)
const leadId = ref('')
const supportIds = ref([])
const company = ref('')
const pitch = ref('')
const aspect = ref('9:16')
const assignHint = ref('')

const activeSeries = computed(() =>
  ENTERPRISE_IP_SERIES.find((series) => series.id === activeSeriesId.value) || ENTERPRISE_IP_SERIES[0],
)

const groupedSeries = computed(() =>
  ENTERPRISE_IP_GROUPS.map((name) => ({
    name,
    items: ENTERPRISE_IP_SERIES.filter((series) => series.group === name),
  })),
)

const visibleCharacters = computed(() => {
  const q = keyword.value.trim()
  const source = q
    ? ENTERPRISE_IP_SERIES
    : [activeSeries.value]
  return source.flatMap((series) =>
    series.characters
      .filter((character) => {
        if (!q) return true
        return `${series.name}${series.work}${character.name}${character.pitch}`.includes(q)
      })
      .map((character) => ({ series, character })),
  )
})

const focusHit = computed(() => findEnterpriseCharacter(focusId.value))
const focusCharacter = computed(() => focusHit.value?.character || null)
const focusSeries = computed(() => focusHit.value?.series || null)
const leadHit = computed(() => findEnterpriseCharacter(leadId.value))
const leadCharacter = computed(() => leadHit.value?.character || null)
const supportCharacters = computed(() =>
  supportIds.value.map((id) => findEnterpriseCharacter(id)?.character).filter(Boolean),
)

const canAddSupport = computed(() => {
  if (!focusCharacter.value) return false
  if (focusCharacter.value.id === leadId.value) return false
  if (supportIds.value.includes(focusCharacter.value.id)) return false
  return true
})

const canBrief = computed(() =>
  !!leadCharacter.value && company.value.trim().length > 0 && pitch.value.trim().length > 0,
)

const brief = computed(() => {
  if (!canBrief.value || !leadCharacter.value || !leadHit.value) return ''
  const supports = supportCharacters.value
  const second = supports[0]
  const lines = [
    `【${company.value.trim()}】今日一条`,
    `形象：${leadHit.value.series.name}（${leadHit.value.series.work}）`,
    `主口播：${leadCharacter.value.name}。${leadCharacter.value.pitch}`,
    supports.length ? `配角：${supports.map((item) => item.name).join('、')}` : '配角：无',
    `画幅：${aspect.value}，单条约 15 秒`,
    '',
    '口播提纲',
    `1. ${leadCharacter.value.name}出镜，先报${company.value.trim()}，点出：${pitch.value.trim()}`,
    second
      ? `2. ${second.name}把卖点说具体，脸和服装保持这套定妆。`
      : `2. ${leadCharacter.value.name}把卖点说具体：价格、时间或到店理由。`,
    '3. 收在怎么买、什么时候截止。不改五官，不改服装结构。',
    '',
    '画面',
    '定妆图尚未生成。出片时只使用这套冻结形象，每天更换的是产品和活动。',
  ]
  const cautions = [leadCharacter.value, ...supports]
    .map((item) => item.caution)
    .filter(Boolean)
  if (cautions.length) lines.push(`红线：${cautions.join('；')}`)
  return lines.join('\n')
})

function selectSeries(id) {
  keyword.value = ''
  activeSeriesId.value = id
  const series = ENTERPRISE_IP_SERIES.find((item) => item.id === id)
  if (series?.characters[0]) focusId.value = series.characters[0].id
  assignHint.value = ''
}

function previewCharacter(id) {
  const hit = findEnterpriseCharacter(id)
  if (!hit) return
  focusId.value = id
  activeSeriesId.value = hit.series.id
  assignHint.value = ''
}

function setLead(id) {
  const hit = findEnterpriseCharacter(id)
  if (!hit) return
  const previousSeries = leadHit.value?.series.id
  leadId.value = id
  supportIds.value = supportIds.value.filter((item) => item !== id)
  if (previousSeries && previousSeries !== hit.series.id) {
    supportIds.value = []
    assignHint.value = '一条片子只用同一套形象，已清掉另一套的配角。'
  } else {
    assignHint.value = ''
  }
  focusId.value = id
  activeSeriesId.value = hit.series.id
}

function addSupport(id) {
  const hit = findEnterpriseCharacter(id)
  if (!hit) return
  if (!leadId.value) {
    assignHint.value = '先设主口播，再加配角。'
    return
  }
  if (leadHit.value?.series.id !== hit.series.id) {
    assignHint.value = '配角和主口播用同一套形象。'
    return
  }
  if (supportIds.value.length >= 2) {
    assignHint.value = '一条最多两个配角。'
    return
  }
  if (id !== leadId.value && !supportIds.value.includes(id)) supportIds.value.push(id)
  assignHint.value = ''
}

function removeFromCast(id) {
  if (leadId.value === id) leadId.value = ''
  supportIds.value = supportIds.value.filter((item) => item !== id)
}

function isInCast(id) {
  return leadId.value === id || supportIds.value.includes(id)
}

async function copyBrief() {
  if (!brief.value) return
  try {
    await navigator.clipboard.writeText(brief.value)
    toast.success('提纲已复制')
  } catch {
    toast.error('复制失败，请从下面文本框手动复制')
  }
}
</script>

<style scoped>
.ep-page {
  padding: 24px 28px 48px;
}
.ep-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 18px;
}
.ep-title {
  margin: 0;
  font-size: 26px;
  letter-spacing: -0.02em;
}
.ep-desc {
  margin: 6px 0 0;
  max-width: 720px;
  color: var(--text-2);
  font-size: 13px;
}
.ep-count { margin: 0; font-size: 13px; white-space: nowrap; }

.ep-layout {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 320px;
  gap: 16px;
  align-items: start;
}
.ep-series,
.ep-side {
  position: sticky;
  top: 0;
}
.ep-series { padding: 12px; }
.ep-search { display: block; margin-bottom: 12px; }
.ep-group + .ep-group { margin-top: 12px; }
.ep-group-name {
  margin: 0 0 6px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--text-3);
  font-weight: 600;
}
.ep-series-btn {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px;
  border: 0;
  border-radius: var(--radius);
  background: transparent;
  color: var(--text-1);
  cursor: pointer;
  text-align: left;
  font: inherit;
  font-size: 13px;
}
.ep-series-btn:hover { background: var(--bg-hover); }
.ep-series-btn.active {
  background: var(--accent-bg);
  color: var(--accent-text);
  font-weight: 600;
}

.ep-cast-head h2 { margin: 0; font-size: 18px; }
.ep-cast-head p { margin: 4px 0 0; font-size: 12px; }
.ep-note {
  margin: 10px 0 0;
  padding: 8px 10px;
  border-radius: var(--radius);
  background: var(--bg-2);
  color: var(--text-2);
  font-size: 12px;
}
.ep-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
  margin-top: 14px;
}
.ep-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  text-align: left;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-surface);
  color: inherit;
  cursor: pointer;
  font: inherit;
}
.ep-card:hover { border-color: var(--border-strong); }
.ep-card.focused { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-glow); }
.ep-avatar {
  width: 44px;
  height: 56px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  border-radius: 8px;
  background: var(--bg-2);
  color: var(--text-0);
  font-size: 18px;
  font-weight: 700;
}
.ep-card-copy { min-width: 0; display: flex; flex-direction: column; gap: 2px; flex: 1; }
.ep-card-name { font-size: 14px; font-weight: 600; }
.ep-card-role { font-size: 12px; }

.ep-side { display: flex; flex-direction: column; gap: 12px; }
.ep-preview, .ep-compose { padding: 14px; }
.ep-portrait {
  height: 180px;
  margin-bottom: 12px;
  border-radius: 12px;
  background: var(--bg-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: var(--text-0);
}
.ep-portrait span { font-size: 48px; font-weight: 700; line-height: 1; }
.ep-portrait small { color: var(--text-3); font-size: 12px; }
.ep-preview h2, .ep-compose h2 { margin: 0; font-size: 18px; }
.ep-preview .dim { margin: 4px 0 0; font-size: 12px; }
.ep-pitch { margin: 10px 0 0; font-size: 14px; }
.ep-caution {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--warning, #d97706);
}
.ep-assign { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.ep-hint { margin: 8px 0 0; font-size: 12px; color: var(--text-2); }

.ep-steps {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--text-3);
}
.ep-steps li.done { color: var(--text-0); font-weight: 600; }
.ep-steps li.wait, .ep-steps li.lock { color: var(--text-3); }
.ep-picks { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.ep-x {
  margin-left: 4px;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
}
.ep-field { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; font-size: 12px; color: var(--text-2); }
.ep-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.ep-lock-note { margin: 8px 0 0; font-size: 12px; }
.ep-brief { margin-top: 12px; font-size: 12px; }
.ep-empty { margin-top: 16px; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

@media (max-width: 1100px) {
  .ep-layout { grid-template-columns: 1fr; }
  .ep-series, .ep-side { position: static; }
}
@media (max-width: 720px) {
  .ep-page { padding: 16px 14px 32px; }
  .ep-head { flex-direction: column; align-items: stretch; }
}
</style>
