<template>
  <div class="ep-page">
    <section class="ep-hero">
      <div class="ep-xwall" aria-hidden="true">
        <div class="ep-xcols">
          <div
            v-for="(col, colIndex) in collageColumns"
            :key="colIndex"
            class="ep-xcol"
            :class="{ down: colIndex % 2 === 1 }"
          >
            <div
              v-for="(card, index) in col"
              :key="`${card.id}-${index}`"
              class="ep-vt"
              :class="{ v: card.portrait }"
            >
              <img :src="card.cover" alt="" />
            </div>
          </div>
        </div>
      </div>
      <div class="ep-hero-copy">
        <p class="ep-badge"><em>新</em> 30 条样片 · 换上你的店就能照着做</p>
        <h1>换上你的店<br><span>做出能直接发的成片</span></h1>
        <p class="ep-lead">写下你的店，就按你的店拍。样片只借拍法，不会换成样片里的店。</p>
        <div class="ep-cta">
          <button type="button" class="ep-btn ep-btn--primary" @click="scrollToStudio">开始做一条 →</button>
          <button type="button" class="ep-btn ep-btn--light" @click="scrollToGallery">先看样片</button>
        </div>
        <p class="ep-partner"><NuxtLink to="/creators">创作者合作</NuxtLink></p>
      </div>
      <button type="button" class="ep-chevron" aria-label="往下看案例" @click="scrollToGallery">
        <span /><span /><span />
      </button>
    </section>

    <div class="ep-marquee" aria-label="样片">
      <div
        v-for="(row, rowIndex) in marqueeRows"
        :key="rowIndex"
        class="ep-marquee-track"
        :class="{ rev: rowIndex === 1 }"
      >
        <button
          v-for="(item, index) in row"
          :key="`${rowIndex}-${item.id}-${index}`"
          type="button"
          class="ep-chip"
          :class="{ on: focusCaseId === item.id }"
          @click="focusShowcase(item.id)"
        >
          <img :src="item.cover" alt="" />
          {{ item.title }}
        </button>
      </div>
    </div>

    <nav class="ep-anchors" aria-label="本页">
      <button type="button" @click="scrollToWalk"><b>01</b>怎么做一条</button>
      <button type="button" @click="scrollToGallery"><b>02</b>样片库</button>
      <button type="button" @click="scrollToStudio"><b>03</b>换上你的店</button>
      <button type="button" @click="scrollToFaq"><b>04</b>常见问题</button>
    </nav>

    <section id="ep-walk" ref="walkEl" class="ep-section">
      <div class="ep-wrap">
        <div class="ep-section-head">
          <div>
            <h2>看看一条片子怎么做出来</h2>
            <p>点一个类型，先看样片，再看它从一句话走到成片。换上你的店时，改店名、产品和那一句卖点。</p>
          </div>
        </div>
        <div class="ep-feature-tabs">
          <button
            v-for="item in featuredList"
            :key="item.id"
            type="button"
            :class="{ on: activeFeatured?.id === item.id }"
            @click="featuredId = item.id"
          >
            {{ item.title }}
          </button>
        </div>
        <div v-if="activeFeatured" class="ep-feature">
          <div class="ep-feature-copy">
            <p class="ep-quote">{{ activeFeatured.prompt }}</p>
            <ol>
              <li v-for="(step, index) in activeFeatured.steps" :key="step">
                <b>{{ index + 1 }}</b>
                <span>{{ step }}</span>
              </li>
            </ol>
          </div>
          <div class="ep-feature-player">
            <video
              :key="activeFeatured.id"
              ref="featureVideo"
              :src="activeFeatured.video"
              :poster="activeFeatured.cover"
              controls
              playsinline
              loop
              :muted="featureMuted"
            />
            <div class="ep-feature-bar">
              <div>
                <strong>{{ activeFeatured.title }}</strong>
                <span>{{ activeFeatured.aspect }} · {{ activeFeatured.catLabel }}</span>
              </div>
              <div class="ep-feature-actions">
                <button type="button" @click="replayFeature">再看一遍</button>
                <button type="button" @click="featureMuted = !featureMuted">{{ featureMuted ? '打开声音' : '静音' }}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="ep-gallery" ref="galleryEl" class="ep-section">
      <div class="ep-wrap ep-wrap--wide">
        <div class="ep-section-head">
          <div>
            <h2><em>{{ caseCounts.all }}</em> 条样片，换上你的店就能照着做</h2>
            <p>点开看样片。选一条只借拍法，店和货用你自己写的。<NuxtLink to="/creators">创作者合作</NuxtLink></p>
          </div>
        </div>
        <div class="ep-filters">
          <button
            v-for="cat in SHOWCASE_CATEGORIES"
            :key="cat.id"
            type="button"
            :class="{ on: caseFilter === cat.id }"
            @click="caseFilter = cat.id"
          >
            {{ cat.label }} {{ caseCounts[cat.id] }}
          </button>
        </div>
        <div class="ep-grid">
          <article
            v-for="item in visibleCases"
            :key="item.id"
            class="ep-card"
            :class="{ on: referenceCase?.id === item.id || focusCaseId === item.id }"
            :data-case="item.id"
          >
            <button
              type="button"
              class="ep-card-thumb"
              @click="openCase(item)"
              @pointerenter="playThumb"
              @pointerleave="stopThumb"
            >
              <img :src="item.cover" alt="" loading="lazy" />
              <video muted loop playsinline preload="none" />
              <span class="ep-aspect">{{ item.aspect }}</span>
              <span class="ep-play" aria-hidden="true" />
              <span class="ep-watch">看样片</span>
              <span v-if="referenceCase?.id === item.id" class="ep-card-picked">参考中</span>
            </button>
            <div class="ep-card-body">
              <strong>{{ item.title }}</strong>
              <p>{{ item.prompt }}</p>
            </div>
            <button type="button" class="ep-card-use" @click="useAsReference(item)">
              {{ referenceCase?.id === item.id ? '已作为参考' : '用这条当参考' }} →
            </button>
            <small class="ep-card-meta">样片 · {{ item.catLabel }}</small>
          </article>
        </div>
        <button v-if="hiddenCaseCount" type="button" class="ep-more" @click="showAll = true">
          再看 {{ hiddenCaseCount }} 个样片
        </button>
      </div>
    </section>

    <section class="ep-section ep-entries">
      <div class="ep-wrap">
        <div class="ep-section-head">
          <div>
            <h2>四件事，各管一件</h2>
            <p>先看样片，再换店名，形象和步骤分开做。</p>
          </div>
        </div>
        <div class="ep-entry-grid">
          <button
            v-for="entry in SHOWCASE_ENTRIES"
            :key="entry.id"
            type="button"
            class="ep-entry"
            @click="scrollToEntry(entry.to)"
          >
            <img :src="entry.image" alt="" />
            <span>
              <strong>{{ entry.title }}</strong>
              <em>{{ entry.desc }}</em>
              <b>去看看 →</b>
            </span>
          </button>
        </div>
      </div>
    </section>

    <section ref="studioEl" class="ep-section ep-section--studio">
      <div class="ep-ask">
        <h2>说一句你的店<br><span>做一条能直接发的片子</span></h2>
        <form class="ep-fbox" @submit.prevent="startProduce">
          <button type="button" class="ep-plus" aria-label="加上图片" @click="pick(companyImage ? 'product' : 'company')">+</button>
          <img v-if="companyImage" class="ep-thumb" :src="companyImage" alt="门头" title="门头" />
          <img v-if="productImage" class="ep-thumb" :src="productImage" alt="产品" title="产品" />
          <span v-if="referenceCase" class="ep-slash">/{{ referenceCase.title }}</span>
          <textarea
            v-model="line"
            rows="1"
            maxlength="200"
            placeholder="给我的店做一条片子，例如：城南面馆的牛肉面，午市第二份半价"
            @keydown.enter.exact.prevent="startProduce"
          />
          <button type="submit" class="ep-send" :disabled="!canBrief || producing" aria-label="开始出片">↑</button>
          <input
            :ref="(el) => setInput('company', el)"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            @change="onImage('company', $event)"
          />
          <input
            :ref="(el) => setInput('product', el)"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            @change="onImage('product', $event)"
          />
        </form>
        <div class="ep-packs">
          <button
            v-for="tier in priceTiers"
            :key="tier.max_sec"
            type="button"
            :class="{ on: selectedSec === tier.max_sec }"
            @click="selectedSec = tier.max_sec"
          >{{ tierLabel(tier) }}</button>
          <button type="button" :class="{ on: quality === 'standard' }" @click="quality = 'standard'">标清</button>
          <button type="button" :class="{ on: quality === 'hd' }" @click="quality = 'hd'">高清</button>
        </div>
        <label v-if="selectedSec <= 30" class="ep-coupon">
          <span>体验券</span>
          <input v-model="couponCode" maxlength="16" placeholder="有券就填，只抵 30 秒" />
        </label>
        <p v-if="quotedYuan" class="ep-produce-note">本片 {{ quotedYuan }} 元，从积分余额扣除。长内容也可以只做 30 秒。</p>
        <p v-if="produceNote" class="ep-produce-note">{{ produceNote }}</p>
        <div v-if="isLoggedIn" id="ep-mine" class="ep-mine">
          <div class="ep-mine-head">
            <h3>我的成片</h3>
            <span v-if="films.length">{{ films.length }} 条</span>
          </div>
          <p v-if="!films.length" class="ep-produce-note">还没有成片。发送一句话后，进度和成片会列在这里。</p>
          <div v-else class="ep-mine-list">
            <article v-for="item in films" :key="item.id" class="ep-mine-card">
              <button type="button" class="ep-mine-play" :disabled="!item.play_url" @click="playFilm(item)">
                {{ item.play_url ? '播放' : item.status_label }}
              </button>
              <div>
                <strong>{{ item.title }}</strong>
                <span v-if="item.status !== 'running'">{{ filmWhen(item.created_at) }}<template v-if="item.duration"> · {{ item.duration }} 秒</template> · {{ item.status_label }}</span>
                <div v-else class="ep-mine-beats">
                  <div class="ep-mine-track" :style="{ transform: `translateY(-${filmShift(item)}px)` }">
                    <p v-for="(line, index) in filmBeats(item)" :key="line">{{ line }}<i v-if="index === filmBeats(item).length - 1" /></p>
                  </div>
                </div>
                <small v-if="item.error_msg">{{ item.error_msg }}</small>
              </div>
            </article>
          </div>
        </div>
        <div class="ep-alts">
          <button type="button" @click="scrollToGallery">
            <b>从样片开始</b>
            <small>30 条现成片子</small>
          </button>
          <button type="button" @click="scriptOpen = !scriptOpen">
            <b>从剧本开始</b>
            <small>{{ activeScript?.title }}</small>
          </button>
          <button type="button" @click="pick(companyImage ? 'product' : 'company')">
            <b>加上图片</b>
            <small>门头或产品</small>
          </button>
        </div>
        <div v-if="scriptOpen" class="ep-pills ep-script-row">
          <button
            v-for="item in scriptCards"
            :key="item.id"
            type="button"
            :class="{ on: scriptId === item.id }"
            @click="scriptId = item.id"
          >
            {{ item.title }}
          </button>
        </div>
      </div>
    </section>

    <section id="ep-faq" class="ep-section ep-faq">
      <div class="ep-wrap ep-faq-grid">
        <aside>
          <h2>常见问题</h2>
          <p>没对上你的店，就先挑一条样片当参考，再回来改店名和产品。</p>
        </aside>
        <div>
          <details v-for="item in FAQS" :key="item.q">
            <summary><span>{{ item.q }}</span><i aria-hidden="true" /></summary>
            <p>{{ item.a }}</p>
          </details>
        </div>
      </div>
    </section>

    <section class="ep-close">
      <h2>今天就换上你的店，做第一条</h2>
      <p>写一句话，点发送就开始出片。</p>
      <button type="button" class="ep-btn ep-btn--primary" @click="scrollToStudio">开始做一条 →</button>
    </section>

    <section class="ep-agent">
      <p>代理合作</p>
      <h2>预存一次，两个产品同时打折</h2>
      <p>婚礼微电影和企业微短剧共用这一档折扣。</p>
      <NuxtLink to="/agents">查看代理档位</NuxtLink>
    </section>

    <div v-if="filmPlaying" class="ep-modal" @click.self="filmPlaying = null">
      <div class="ep-modal-panel">
        <video :key="filmPlaying.play_url" :src="filmSrc(filmPlaying.play_url)" controls autoplay playsinline />
        <div class="ep-modal-foot">
          <div>
            <strong>{{ filmPlaying.title }}</strong>
            <span>{{ filmPlaying.status_label }}</span>
          </div>
          <button type="button" class="ep-btn ep-btn--light" @click="filmPlaying = null">关闭</button>
        </div>
      </div>
    </div>

    <div v-if="playing" class="ep-modal" @click.self="closePlayer">
      <div class="ep-modal-panel">
        <video :key="playing.url" :src="playing.url" :poster="playing.poster || undefined" controls autoplay playsinline />
        <div class="ep-modal-foot">
          <div>
            <strong>{{ playing.title }}</strong>
            <span>{{ playing.catLabel }} · 只借拍法</span>
          </div>
          <div class="ep-modal-actions">
            <button type="button" class="ep-btn ep-btn--light" @click="closePlayer">关闭</button>
            <button type="button" class="ep-btn ep-btn--primary" @click="useAsReference(playing)">
              {{ referenceCase?.id === playing.id ? '已作为参考' : '用这条当参考' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { toast } from 'vue-sonner'
import { api, autoProduceAPI, uploadAPI } from '~/composables/useApi'
import {
  ENTERPRISE_IP_GROUPS,
  ENTERPRISE_IP_SERIES,
  findEnterpriseCharacter,
} from '~/constants/enterprise-ip-catalog.js'
import {
  ENTERPRISE_SHOWCASE,
  SHOWCASE_CATEGORIES,
  SHOWCASE_ENTRIES,
  SHOWCASE_FEATURED_IDS,
} from '~/constants/enterprise-showcase.js'
import {
  ENTERPRISE_AUDIENCES,
  ENTERPRISE_INDUSTRIES,
  ENTERPRISE_SCRIPTS,
  storeFromLine,
} from '~/constants/enterprise-promo-scripts.js'

const { isLoggedIn } = useAuth()

definePageMeta({ layout: 'default' })
useHead({ title: '企业微短剧' })

const FAQS = [
  {
    q: '现在就能出片吗？',
    a: '可以。选时长套餐后点发送就会开始出片，按整片一口价从积分扣除。30 秒内 49 元起。',
  },
  {
    q: '要会剪辑吗？',
    a: '不用。默认按「口播型」拍你自己的店。想换成剧情或纪实，再自己点剧本。',
  },
  {
    q: '一条片子用几个人？',
    a: '一个主口播，最多两个配角，而且必须和主口播同一套形象。',
  },
  {
    q: '成片可以给店里用吗？',
    a: '可以。这页就是给企业自己的片子用的。公版形象按形象库的用法来；别人的素材和肖像，要你自己确认授权。',
  },
]

const studioEl = ref(null)
const galleryEl = ref(null)
const walkEl = ref(null)
const cases = ref(ENTERPRISE_SHOWCASE)
const caseFilter = ref('all')
const showAll = ref(false)
const featuredId = ref(SHOWCASE_FEATURED_IDS[0])
const featureMuted = ref(true)
const featureVideo = ref(null)
const focusCaseId = ref('')
const playing = ref(null)
const referenceId = ref('')
const industryId = ref(ENTERPRISE_INDUSTRIES[0].id)
const audienceId = ref(ENTERPRISE_AUDIENCES[0].id)
const company = ref('')
const product = ref('')
const pitch = ref('')
const line = ref('')
const scriptOpen = ref(false)
const producing = ref(false)
const produceNote = ref('')
const films = ref([])
const filmPlaying = ref(null)
let filmTimer = 0
const quality = ref('standard')
const couponCode = ref('')
const agentAccount = ref(null)
const selectedSec = ref(30)
const priceTiers = ref([
  { max_sec: 30, sd_yuan: 49, hd_yuan: 79 },
  { max_sec: 60, sd_yuan: 99, hd_yuan: 149 },
  { max_sec: 120, sd_yuan: 199, hd_yuan: 299 },
  { max_sec: 180, sd_yuan: 299, hd_yuan: 449 },
])
const aspect = ref('9:16')
const scriptId = ref('talk')
const activeSeriesId = ref(ENTERPRISE_IP_SERIES[0].id)
const focusId = ref(ENTERPRISE_IP_SERIES[0].characters[0].id)
const leadId = ref('')
const supportIds = ref([])
const assignHint = ref('')
const companyImage = ref('')
const productImage = ref('')
const companyFile = ref(null)
const productFile = ref(null)
const fileInputs = { company: null, product: null }

const uploadSlots = computed(() => [
  { id: 'company', label: '上传企业图片', caption: '门头、标识或工装', preview: companyImage.value },
  { id: 'product', label: '上传产品图片', caption: '产品主体清楚、少杂字', preview: productImage.value },
])

const industryLabel = computed(() => ENTERPRISE_INDUSTRIES.find((item) => item.id === industryId.value)?.label || '')
const audienceLabel = computed(() => ENTERPRISE_AUDIENCES.find((item) => item.id === audienceId.value)?.label || '')
const activeSeries = computed(() =>
  ENTERPRISE_IP_SERIES.find((series) => series.id === activeSeriesId.value) || ENTERPRISE_IP_SERIES[0],
)
const groupedSeries = computed(() =>
  ENTERPRISE_IP_GROUPS.map((name) => ({
    name,
    items: ENTERPRISE_IP_SERIES.filter((series) => series.group === name),
  })),
)
const focusHit = computed(() => findEnterpriseCharacter(focusId.value))
const focusCharacter = computed(() => focusHit.value?.character || null)
const leadHit = computed(() => findEnterpriseCharacter(leadId.value))
const leadCharacter = computed(() => leadHit.value?.character || null)
const supportCharacters = computed(() =>
  supportIds.value.map((id) => findEnterpriseCharacter(id)?.character).filter(Boolean),
)
const scriptContext = computed(() => ({
  company: company.value,
  product: product.value,
  pitch: pitch.value,
  lead: leadCharacter.value?.name || '',
  support: supportCharacters.value[0]?.name || '',
  industry: industryLabel.value,
  audience: audienceLabel.value,
}))
const scriptCards = computed(() =>
  ENTERPRISE_SCRIPTS.map((item) => ({
    ...item,
    beats: item.beats(scriptContext.value),
  })),
)
const activeScript = computed(() => scriptCards.value.find((item) => item.id === scriptId.value) || scriptCards.value[0])
const referenceCase = computed(() => cases.value.find((item) => item.id === referenceId.value) || null)
const caseCounts = computed(() => {
  const counts = { all: cases.value.length }
  for (const cat of SHOWCASE_CATEGORIES) {
    if (cat.id === 'all') continue
    counts[cat.id] = cases.value.filter((item) => item.cat === cat.id).length
  }
  return counts
})
const filteredCases = computed(() => {
  if (caseFilter.value === 'all') return cases.value
  return cases.value.filter((item) => item.cat === caseFilter.value)
})
const visibleCases = computed(() => (showAll.value ? filteredCases.value : filteredCases.value.slice(0, 8)))
const hiddenCaseCount = computed(() => Math.max(0, filteredCases.value.length - visibleCases.value.length))
const collageColumns = computed(() => {
  const cards = cases.value
  if (!cards.length) return []
  return Array.from({ length: 6 }, (_, colIndex) => {
    const slice = Array.from({ length: 5 }, (_, index) => {
      const card = cards[(colIndex * 2 + index * 3) % cards.length]
      return { ...card, portrait: card.aspect === '9:16' }
    })
    return [...slice, ...slice]
  })
})
const marqueeRows = computed(() => {
  const items = cases.value
  if (!items.length) return []
  const shifted = [...items.slice(8), ...items.slice(0, 8)]
  return [
    [...items, ...items],
    [...shifted, ...shifted],
  ]
})
const featuredList = computed(() =>
  SHOWCASE_FEATURED_IDS.map((id) => cases.value.find((item) => item.id === id)).filter(Boolean),
)
const activeFeatured = computed(() =>
  featuredList.value.find((item) => item.id === featuredId.value) || featuredList.value[0],
)
const assetSummary = computed(() => {
  const parts = []
  if (companyImage.value) parts.push('企业图')
  if (productImage.value) parts.push('产品图')
  return parts.length ? parts.join('、') : '未传'
})
const canAddSupport = computed(() => {
  if (!focusCharacter.value) return false
  if (focusCharacter.value.id === leadId.value) return false
  if (supportIds.value.includes(focusCharacter.value.id)) return false
  return true
})
const canBrief = computed(() => !!line.value.trim() && !!activeScript.value)
function applyLine() {
  const text = line.value.trim()
  if (!text) return
  const store = storeFromLine(text)
  company.value = store.company
  product.value = store.product
  pitch.value = store.pitch
  if (store.industryId) industryId.value = store.industryId
}
function referenceRhythm(item) {
  if (!item) return ''
  if (item.id === 'store' || item.cat === 'marketing') return '先进门，把货拿到镜头前，对着镜头说，结尾报店名'
  if (item.cat === 'company') return '先看见这家店和货，再对着镜头把话说完'
  return '人在自己的店里向前走，对着镜头把话说完'
}
const brief = computed(() => {
  if (!canBrief.value || !activeScript.value) return ''
  const supports = supportCharacters.value
  const lines = [
    `【${company.value.trim()}】${product.value.trim()}`,
    `行业：${industryLabel.value} · 给${audienceLabel.value}看`,
    leadCharacter.value && leadHit.value ? `形象：${leadHit.value.series.name}（${leadHit.value.series.work}）` : null,
    leadCharacter.value ? `主口播：${leadCharacter.value.name}` : null,
    supports.length ? `配角：${supports.map((item) => item.name).join('、')}` : null,
    `剧本：${activeScript.value.title}`,
    `规格：${selectedSec.value} 秒 · ${aspect.value}`,
    `素材：${assetSummary.value}`,
    referenceCase.value ? `参考案例：${referenceCase.value.title}。只借拍法，禁止拍成参考片里的店和货。` : '',
    referenceCase.value?.company ? `样片店：${referenceCase.value.company}` : '',
    referenceCase.value?.product ? `样片货：${referenceCase.value.product}` : '',
    referenceCase.value ? `参考节奏：${referenceRhythm(referenceCase.value)}` : '',
    '',
    `原句：${pitch.value.trim() || line.value.trim() || product.value.trim()}`,
    '下面这几句是广告口播，从第1秒按顺序说完，不要只在结尾冒出店名。',
    '人物面向镜头向前走，禁止倒着走。',
    '口播提纲',
    ...activeScript.value.beats.map((line, index) => `${index + 1}. ${line}`),
    '',
    '画面',
    `地点是【${company.value.trim()}】，行业是${industryLabel.value}。人物必须站在这家店里。`,
    '参考案例只借拍法，禁止把参考片里的店、菜品或其他行业拍进来。',
    '只用这套冻结形象。企业图和产品图只约束门头、标识和产品外观，不改人物五官和服装。',
  ]
  const cautions = [leadCharacter.value, ...supports].filter(Boolean).map((item) => item.caution).filter(Boolean)
  if (cautions.length) lines.push(`红线：${cautions.join('；')}`)
  return lines.filter((line) => line != null).join('\n')
})

function scrollToStudio() {
  studioEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function scrollToGallery() {
  galleryEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function scrollToWalk() {
  walkEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function scrollToFaq() {
  document.getElementById('ep-faq')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function scrollToEntry(target) {
  if (target === 'walk') scrollToWalk()
  else if (target === 'gallery') scrollToGallery()
  else scrollToStudio()
}
function focusShowcase(id) {
  focusCaseId.value = id
  caseFilter.value = 'all'
  showAll.value = true
  nextTick(() => {
    document.querySelector(`[data-case="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}
function playThumb(event) {
  const video = event.currentTarget.querySelector('video')
  const id = event.currentTarget.closest('[data-case]')?.dataset.case
  const item = cases.value.find((entry) => entry.id === id)
  if (!video || !item) return
  if (video.getAttribute('src') !== item.video) video.src = item.video
  video.play().catch(() => {})
}
function stopThumb(event) {
  const video = event.currentTarget.querySelector('video')
  if (!video) return
  video.pause()
}
function replayFeature() {
  const video = featureVideo.value
  if (!video) return
  video.currentTime = 0
  video.play().catch(() => {})
}
function selectSeries(id) {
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
function toggleSupport(id) {
  if (supportIds.value.includes(id)) {
    removeFromCast(id)
    return
  }
  addSupport(id)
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
function setInput(id, el) { fileInputs[id] = el }
function pick(id) { fileInputs[id]?.click() }
function onImage(id, event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file || !file.type.startsWith('image/')) {
    toast.error('请上传 jpg、png 或 webp')
    return
  }
  if (file.size > 12 * 1024 * 1024) {
    toast.error('图片请小于 12MB')
    return
  }
  const url = URL.createObjectURL(file)
  if (id === 'company') {
    if (companyImage.value) URL.revokeObjectURL(companyImage.value)
    companyImage.value = url
    companyFile.value = file
  } else {
    if (productImage.value) URL.revokeObjectURL(productImage.value)
    productImage.value = url
    productFile.value = file
  }
}
function clearImage(id) {
  if (id === 'company') {
    if (companyImage.value) URL.revokeObjectURL(companyImage.value)
    companyImage.value = ''
    companyFile.value = null
  } else {
    if (productImage.value) URL.revokeObjectURL(productImage.value)
    productImage.value = ''
    productFile.value = null
  }
}
function openCase(item) {
  if (!item?.video) return
  playing.value = { ...item, url: item.video, poster: item.cover }
}
function closePlayer() { playing.value = null }
function useAsReference(item) {
  referenceId.value = item.id
  if (item.aspect) aspect.value = item.aspect
  assignHint.value = `已参考《${item.title}》的拍法。店和货仍用你写的。`
  playing.value = null
  scrollToStudio()
}
function onPlayerKeydown(event) {
  if (event.key === 'Escape') {
    closePlayer()
    filmPlaying.value = null
  }
}
function tierLabel(tier) {
  const yuan = quality.value === 'hd' ? tier.hd_yuan : tier.sd_yuan
  const span = tier.max_sec < 60 ? `${tier.max_sec}秒` : `${Math.round(tier.max_sec / 60)}分钟`
  return `${span} ${yuan}元`
}
const quotedYuan = computed(() => {
  const tier = priceTiers.value.find((item) => item.max_sec === selectedSec.value) || priceTiers.value[0]
  if (!tier) return 0
  const yuan = quality.value === 'hd' ? Number(tier.hd_yuan) || 0 : Number(tier.sd_yuan) || 0
  const percent = Number(agentAccount.value?.pay_percent)
  if (!agentAccount.value || !yuan || !percent || percent >= 100) return yuan
  return Math.max(1, Math.round(yuan * percent / 100))
})
async function loadPricing() {
  try {
    const meta = await api.get('/enterprise-promo/meta')
    const listed = await api.get('/creators/listed').catch(() => null)
    if (isLoggedIn.value) {
      const mine = await api.get('/agents/me').catch(() => null)
      agentAccount.value = mine?.account || null
    }
    if (Array.isArray(listed?.items) && listed.items.length) {
      const extra = listed.items.map((work) => ({
        id: `creator:${work.id}`,
        title: work.title,
        prompt: `${work.creator_name || '创作者'}的案例，被选用后创作者获得收益`,
        video: work.public_url,
        cover: '',
        cat: 'creator',
        catLabel: '创作者',
        company: work.creator_name || '创作者',
        product: '案例',
        aspect: '9:16',
      }))
      cases.value = [...ENTERPRISE_SHOWCASE, ...extra]
    }
    if (Array.isArray(meta?.tiers) && meta.tiers.length) {
      priceTiers.value = meta.tiers
      if (!priceTiers.value.some((item) => item.max_sec === selectedSec.value)) {
        selectedSec.value = priceTiers.value[0].max_sec
      }
    }
  } catch {
    /* 用页面默认价 */
  }
}
async function uploadStill(file) {
  if (!file) return ''
  const uploaded = await uploadAPI.image(file)
  return String(uploaded?.path || uploaded?.url || '').replace(/^\/+/, '')
}
async function startProduce() {
  if (producing.value) return
  applyLine()
  await nextTick()
  if (!brief.value) return
  const sec = Number(selectedSec.value) || 30
  producing.value = true
  produceNote.value = companyFile.value || productFile.value ? '正在上传图片…' : ''
  try {
    const storefrontUrl = await uploadStill(companyFile.value)
    const productImageUrl = await uploadStill(productFile.value)
    produceNote.value = ''
    await autoProduceAPI.create({
      title: (pitch.value.trim() || line.value.trim() || `${company.value.trim()} · ${product.value.trim()}`).slice(0, 40),
      script_text: brief.value,
      bill_as: 'enterprise',
      package_sec: sec,
      quality: quality.value === 'hd' ? 'hd' : 'standard',
      coupon_code: sec <= 30 ? couponCode.value.trim() : '',
      creator_work_id: String(referenceId.value || '').startsWith('creator:') ? Number(String(referenceId.value).slice(8)) : 0,
      clip_count: sec <= 30 ? 1 : Math.ceil(sec / 30),
      duration_sec: sec <= 30 ? sec : 30,
      aspect_ratio: aspect.value === '16:9' ? '16:9' : '9:16',
      dialogue_lock: true,
      storefront_url: storefrontUrl,
      product_image_url: productImageUrl,
    })
    produceNote.value = '已开始出片。进度在下面的我的成片里。'
    toast.success('已开始出片')
    await loadFilms()
    document.getElementById('ep-mine')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } catch (err) {
    toast.error(err?.message || '出片失败')
  } finally {
    producing.value = false
  }
}

function filmSrc(raw) {
  const path = String(raw || '').trim()
  if (!path) return ''
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/')) return path
  return `/${path}`
}
const FILM_BEATS = [
  '正在拆解行业特性',
  '正在分析剧本',
  '正在提炼卖点',
  '正在匹配口播',
  '正在写入你的原话',
  '正在安排镜头',
  '正在对上你的店',
  '正在生成画面',
  '正在校对口型',
  '正在合成成片',
]
const beatNow = ref(Date.now())
let beatClock = 0
function filmBeatCount(item) {
  const start = new Date(item?.created_at).getTime()
  const elapsed = Math.max(0, beatNow.value - (Number.isFinite(start) ? start : beatNow.value))
  return Math.min(FILM_BEATS.length, Math.floor(elapsed / 12000) + 1)
}
function filmBeats(item) {
  return FILM_BEATS.slice(0, filmBeatCount(item))
}
function filmShift(item) {
  return Math.max(0, filmBeatCount(item) - 3) * 22
}
function filmWhen(raw) {
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
function playFilm(item) {
  if (!item?.play_url) return
  filmPlaying.value = item
}
async function loadFilms() {
  if (!isLoggedIn.value) {
    films.value = []
    return
  }
  try {
    const res = await api.get('/enterprise-promo/mine')
    films.value = Array.isArray(res?.items) ? res.items : []
  } catch {
    /* 列表没读到时保留上一次 */
  }
}
function syncFilmPoll() {
  const pending = films.value.some((item) => item.status === 'running')
  if (pending && !filmTimer) {
    filmTimer = window.setInterval(() => { loadFilms().catch(() => {}) }, 8000)
  }
  if (!pending && filmTimer) {
    window.clearInterval(filmTimer)
    filmTimer = 0
  }
  if (pending && !beatClock) {
    beatClock = window.setInterval(() => { beatNow.value = Date.now() }, 1000)
  }
  if (!pending && beatClock) {
    window.clearInterval(beatClock)
    beatClock = 0
  }
}

watch(caseFilter, () => { showAll.value = false })
watch(films, syncFilmPoll)

onMounted(() => {
  window.addEventListener('keydown', onPlayerKeydown)
  loadPricing()
  loadFilms()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onPlayerKeydown)
  if (filmTimer) window.clearInterval(filmTimer)
  if (beatClock) window.clearInterval(beatClock)
  if (companyImage.value) URL.revokeObjectURL(companyImage.value)
  if (productImage.value) URL.revokeObjectURL(productImage.value)
})
</script>

<style scoped>
.ep-page {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  width: 100%;
  background: #f9fafb;
  color: #111827;
  color-scheme: light;
  --ep-blue: #3b6ef5;
  --ep-ink: #111827;
  --ep-muted: #6b7280;
  --ep-line: #e5e7eb;
  --ep-card: #fff;
}
.ep-page > * { flex: 0 0 auto; }
.ep-wrap { width: min(1120px, calc(100% - 48px)); margin: 0 auto; }
.ep-wrap--wide { width: min(1180px, calc(100% - 48px)); }
.ep-wrap--narrow { width: min(760px, calc(100% - 48px)); }

.ep-hero {
  position: relative;
  height: calc(100svh - 65px);
  min-height: 680px;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: #f9fafb;
}
.ep-hero::before {
  content: '';
  position: absolute;
  inset: -6px;
  z-index: 1;
  pointer-events: none;
  background:
    radial-gradient(ellipse 60% 55% at 50% 48%, rgba(249, 250, 251, 0.92) 0%, rgba(249, 250, 251, 0.7) 55%, rgba(249, 250, 251, 0.35) 100%),
    linear-gradient(transparent 70%, #f9fafb);
}
.ep-xwall {
  position: absolute;
  inset: -20% -10%;
  z-index: 0;
  perspective: 1400px;
  pointer-events: none;
}
.ep-xcols {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 18px;
  height: 100%;
  transform: rotateX(28deg) rotate(-12deg) scale(1.15);
  transform-origin: 50% 40%;
}
.ep-xcol {
  display: flex;
  flex-direction: column;
  gap: 18px;
  animation: ep-colup 60s linear infinite;
}
.ep-xcol.down {
  animation-name: ep-coldown;
  animation-duration: 72s;
}
.ep-vt {
  flex: 0 0 auto;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: 14px;
  background: #07090f;
}
.ep-vt.v { aspect-ratio: 9 / 14; }
.ep-vt img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
@keyframes ep-colup {
  to { transform: translateY(-50%); }
}
@keyframes ep-coldown {
  from { transform: translateY(-50%); }
  to { transform: none; }
}
.ep-float img,
.ep-float video,
.ep-float-fallback {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ep-float-fallback {
  display: grid;
  place-items: center;
  padding: 16px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.35;
  text-align: center;
}
.ep-hero-copy {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  width: min(560px, calc(100% - 32px));
  margin: 0;
  padding: 72px 16px 96px;
  text-align: center;
}
.ep-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 14px 4px 4px;
  border: 1px solid rgba(59, 110, 245, 0.2);
  border-radius: 999px;
  background: rgba(59, 110, 245, 0.07);
  color: #2563eb;
  font-size: 14px;
  font-weight: 500;
  backdrop-filter: blur(8px);
}
.ep-badge em {
  display: inline-grid;
  place-items: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--ep-blue);
  color: #fff;
  font-style: normal;
  font-size: 12px;
}
.ep-hero h1 {
  margin: 0;
  color: #111827;
  font-size: clamp(40px, 6.4vw, 72px);
  font-weight: 900;
  letter-spacing: -1.5px;
  line-height: 1.12;
}
.ep-hero h1 span {
  background: linear-gradient(180deg, #111827 0%, #1b2a6e 45%, #2350c8 75%, #3b6ef5 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.ep-lead {
  max-width: 34em;
  margin: 0;
  color: #6b7280;
  font-size: 18px;
  line-height: 1.55;
}
.ep-cta { display: flex; justify-content: center; gap: 12px; margin: 0; }
.ep-partner { margin: 0; color: #4b5563; font-size: 14px; }
.ep-partner a { color: #1d4ed8; font-weight: 650; text-decoration: none; }
.ep-btn {
  border: 1px solid #7da2ff;
  border-radius: 10px;
  padding: 14px 26px;
  background: #3b6ef5;
  color: #fff;
  font: inherit;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.55;
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(59, 110, 245, 0.45);
}
.ep-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.ep-btn--primary { background: #3b6ef5; color: #fff; }
.ep-btn--primary:hover:not(:disabled) { background: #2f62e8; }
.ep-btn--light {
  border-color: #d1d5db;
  background: #fff;
  color: #111827;
  box-shadow: none;
}
.ep-btn--sm { padding: 8px 14px; border-radius: 999px; font-size: 13px; }
.ep-composer {
  padding: 8px 0 12px;
}
.ep-picked {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 14px;
  margin-bottom: 16px;
  padding: 10px;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(20, 40, 80, 0.05);
}
.ep-picked img {
  width: 112px;
  height: 74px;
  object-fit: cover;
  border-radius: 12px;
}
.ep-picked small { color: var(--ep-blue); font-size: 12px; font-weight: 700; }
.ep-picked strong { display: block; margin-top: 2px; color: var(--ep-ink); }
.ep-picked p {
  margin: 4px 0 0;
  color: var(--ep-muted);
  font-size: 13px;
  line-height: 1.45;
}
.ep-lead-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.ep-lead-head label { display: flex; align-items: center; gap: 8px; }
.ep-lead-head select {
  border: 1px solid #d5deea;
  border-radius: 10px;
  background: #fff;
  color: var(--ep-ink);
  padding: 6px 8px;
  font: inherit;
  font-size: 13px;
}
.ep-cast-picks { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.ep-cast-picks button {
  display: grid;
  gap: 2px;
  min-width: 92px;
  padding: 8px 10px;
  border: 1px solid var(--ep-line);
  border-radius: 12px;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.ep-cast-picks button.on { border-color: var(--ep-blue); background: #eef3ff; }
.ep-cast-picks button:disabled { opacity: 0.4; cursor: default; }
.ep-cast-picks strong { font-size: 13px; }
.ep-cast-picks small { color: #8b98aa; font-size: 11px; }
.ep-script-pick { margin-top: 16px; }
.ep-beats {
  margin: 12px 0 0;
  padding-left: 18px;
  color: #314056;
  font-size: 14px;
  line-height: 1.6;
}
.ep-more-options {
  margin-top: 16px;
  border-top: 1px solid var(--ep-line);
}
.ep-more-options summary {
  padding: 14px 0;
  color: var(--ep-ink);
  font-size: 14px;
  font-weight: 650;
  cursor: pointer;
}
.ep-composer-go { width: 100%; margin-top: 8px; }
.ep-chevron {
  position: absolute;
  left: 50%;
  bottom: 22px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 40px;
  margin-left: -20px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.ep-chevron span {
  width: 22px;
  height: 22px;
  margin-top: -10px;
  border-right: 2.4px solid #3b6ef5;
  border-bottom: 2.4px solid #3b6ef5;
  transform: rotate(45deg);
  animation: ep-chev 1.6s ease-in-out infinite;
}
.ep-chevron span:nth-child(2) { border-color: #2f9bf2; animation-delay: 0.2s; }
.ep-chevron span:nth-child(3) { border-color: #22d3ee; animation-delay: 0.4s; }
@keyframes ep-chev {
  0%, 100% { opacity: 0.18; }
  50% { opacity: 1; }
}

.ep-marquee {
  display: grid;
  gap: 14px;
  padding: 28px 0;
  overflow: hidden;
  background: #f9fafb;
}
.ep-marquee-track {
  display: flex;
  gap: 12px;
  width: max-content;
  animation: ep-marquee 90s linear infinite;
}
.ep-marquee-track.rev { animation-duration: 110s; animation-direction: reverse; }
.ep-marquee:hover .ep-marquee-track { animation-play-state: paused; }
.ep-chip {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 43px;
  padding: 6px 16px 6px 6px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #f9fafb;
  color: #111827;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.ep-chip img {
  width: 44px;
  height: 30px;
  border-radius: 8px;
  object-fit: cover;
}
.ep-chip.on { border-color: #111827; }
@keyframes ep-marquee {
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
}

.ep-anchors {
  position: sticky;
  top: 0;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: min(1120px, calc(100% - 48px));
  margin: 0 auto;
  padding: 12px 0;
  background: rgba(249, 250, 251, 0.92);
  backdrop-filter: blur(10px);
}
.ep-anchors button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  border-radius: 999px;
  background: #fff;
  color: var(--ep-ink);
  padding: 8px 14px 8px 8px;
  font: inherit;
  font-size: 14px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(20, 40, 80, 0.04);
}
.ep-anchors b {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #e8f0ff;
  color: var(--ep-blue);
  font-size: 12px;
}
.ep-feature-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.ep-feature-tabs button {
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  background: transparent;
  color: #6b7280;
  padding: 8px 14px;
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.ep-feature-tabs button.on {
  border-color: #111827;
  background: #111827;
  color: #fff;
  font-weight: 600;
}
.ep-feature {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 16px;
  align-items: stretch;
}
.ep-feature-copy, .ep-feature-player {
  border: 1px solid #e5e7eb;
  border-radius: 16px;
  background: #fff;
}
.ep-feature-copy { padding: 22px; }
.ep-quote {
  margin: 0 0 16px;
  color: var(--ep-ink);
  font-size: 18px;
  font-weight: 650;
  line-height: 1.5;
}
.ep-feature-copy ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ep-feature-copy li { display: flex; gap: 10px; color: #314056; font-size: 14px; line-height: 1.5; }
.ep-feature-copy b {
  display: grid;
  place-items: center;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--ep-ink);
  color: #fff;
  font-size: 12px;
}
.ep-feature-player { overflow: hidden; }
.ep-feature-player video { display: block; width: 100%; aspect-ratio: 16 / 10; background: #0e1520; object-fit: contain; }
.ep-feature-bar {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  padding: 12px 14px 14px;
}
.ep-feature-bar strong { display: block; color: var(--ep-ink); }
.ep-feature-bar span { color: #8b98aa; font-size: 12px; }
.ep-feature-actions { display: flex; gap: 8px; }
.ep-feature-actions button {
  border: 0;
  border-radius: 999px;
  background: #eef3fb;
  color: var(--ep-ink);
  padding: 7px 12px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.ep-section { padding: 88px 0; scroll-margin-top: 64px; }
.ep-section--studio { padding-top: 72px; padding-bottom: 72px; }
.ep-ask { width: min(820px, calc(100% - 48px)); margin: 0 auto; text-align: center; }
.ep-ask h2 {
  margin: 0 0 28px;
  color: #111827;
  font-size: clamp(32px, 4vw, 48px);
  font-weight: 900;
  letter-spacing: -1.5px;
  line-height: 1.15;
}
.ep-ask h2 span {
  background: linear-gradient(180deg, #1b2a6e 0%, #2350c8 60%, #3b6ef5 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.ep-fbox {
  display: flex;
  align-items: center;
  gap: 8px;
  width: min(777px, 100%);
  margin: 0 auto;
  padding: 10px;
  border: 1px solid #e5e7eb;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 10px 36px rgba(59, 110, 245, 0.2);
}
.ep-plus, .ep-send {
  flex: none;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  font: inherit;
}
.ep-plus { background: transparent; color: #6b7280; font-size: 28px; line-height: 1; }
.ep-thumb { width: 36px; height: 36px; border-radius: 8px; object-fit: cover; }
.ep-slash { flex: none; color: #3b6ef5; font-size: 16px; font-weight: 600; white-space: nowrap; }
.ep-fbox textarea {
  flex: 1;
  min-width: 0;
  height: 44px;
  padding: 9px 4px;
  border: 0;
  outline: none;
  resize: none;
  background: transparent;
  color: #111827;
  font: inherit;
  font-size: 16px;
  line-height: 1.55;
}
.ep-packs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: min(777px, 100%);
  margin-top: 12px;
}
.ep-packs button {
  padding: 7px 12px;
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  background: #fff;
  color: #374151;
  font-size: 13px;
  cursor: pointer;
}
.ep-packs button.on { border-color: #111827; background: #111827; color: #fff; }
.ep-coupon { display: grid; gap: 6px; width: min(777px, 100%); margin-top: 12px; color: #6b7280; font-size: 13px; }
.ep-coupon input { padding: 8px 10px; border: 1px solid #e5e7eb; border-radius: 10px; }
.ep-produce-note { margin: 12px 0 0; color: #6b7280; font-size: 14px; }
.ep-produce-note a { color: #111827; }
.ep-mine { margin-top: 28px; text-align: left; }
.ep-mine-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.ep-mine-head h3 { margin: 0; color: #111827; font-size: 18px; }
.ep-mine-head span, .ep-mine-card span, .ep-mine-card small { color: #6b7280; font-size: 13px; }
.ep-mine-list { display: grid; gap: 10px; margin-top: 12px; }
.ep-mine-card {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 12px;
  align-items: center;
  padding: 12px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #fff;
}
.ep-mine-card strong, .ep-mine-card span, .ep-mine-card small { display: block; }
.ep-mine-card small { margin-top: 4px; color: #b45309; }
.ep-mine-beats {
  margin-top: 6px;
  height: 66px;
  overflow: hidden;
  mask-image: linear-gradient(to bottom, transparent, #000 18px);
}
.ep-mine-track { transition: transform 0.5s ease; }
.ep-mine-beats p {
  height: 22px;
  margin: 0;
  color: #9ca3af;
  font-size: 13px;
  line-height: 22px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ep-mine-beats p:last-child { color: #111827; animation: ep-line-in 0.5s ease; }
.ep-mine-beats i {
  display: inline-block;
  width: 7px;
  height: 1em;
  margin-left: 2px;
  border-right: 2px solid #3b6ef5;
  animation: ep-caret 1s steps(1) infinite;
  vertical-align: text-bottom;
}
@keyframes ep-caret { 50% { border-color: transparent; } }
@keyframes ep-line-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: none; }
}
.ep-mine-play {
  height: 48px;
  border: 0;
  border-radius: 12px;
  background: #111827;
  color: #fff;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.ep-mine-play:disabled { background: #e5e7eb; color: #6b7280; cursor: default; }
.ep-send { background: #111827; color: #fff; font-size: 18px; }
.ep-send:disabled { background: #e5e7eb; color: #9ca3af; cursor: not-allowed; }
.ep-alts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  width: min(777px, 100%);
  margin: 16px auto 0;
}
.ep-alts button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 14px;
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.ep-alts b { color: #111827; font-size: 15px; font-weight: 650; }
.ep-alts small { color: #6b7280; font-size: 13px; }
.ep-script-row { justify-content: center; width: min(777px, 100%); margin: 12px auto 0; }
.ep-section-head { margin-bottom: 36px; }
.ep-section-head h2 {
  margin: 0;
  color: #111827;
  font-size: 34px;
  font-weight: 700;
  letter-spacing: -0.3px;
  line-height: 1.25;
}
.ep-section-head h2 em {
  font-style: italic;
  font-weight: 700;
  background: linear-gradient(#111827 0%, #1b2a6e 45%, #2350c8 75%, #3b6ef5 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.ep-section-head p {
  max-width: 60ch;
  margin: 8px 0 0;
  color: #6b7280;
  font-size: 15px;
  line-height: 1.7;
}
.ep-section-head p a { color: #1d4ed8; font-weight: 650; text-decoration: none; }
.ep-filters, .ep-pills { display: flex; flex-wrap: wrap; gap: 8px; }
.ep-filters { margin-bottom: 28px; }
.ep-filters button, .ep-pills button {
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  background: transparent;
  color: #6b7280;
  padding: 8px 14px;
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.ep-filters button.on, .ep-pills button.on {
  border-color: #111827;
  background: #111827;
  color: #fff;
  font-weight: 600;
}
.ep-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 22px 16px;
}
.ep-card { display: flex; flex-direction: column; gap: 8px; }
.ep-card-thumb {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  padding: 0;
  overflow: hidden;
  border: 1px solid #e5e7eb;
  border-radius: 16px;
  background: #07090f;
  cursor: pointer;
}
.ep-card-thumb:disabled { cursor: default; }
.ep-card-thumb img,
.ep-card-thumb video,
.ep-card-thumb .ep-float-fallback { width: 100%; height: 100%; object-fit: cover; }
.ep-card-thumb video {
  position: absolute;
  inset: 0;
  opacity: 0;
}
.ep-card-thumb:hover video { opacity: 1; }
.ep-aspect, .ep-watch {
  position: absolute;
  z-index: 1;
  border-radius: 999px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}
.ep-aspect { top: 12px; left: 12px; padding: 3px 8px; background: rgba(8, 12, 20, 0.55); }
.ep-watch {
  right: 12px;
  bottom: 12px;
  padding: 4px 10px;
  background: rgba(8, 12, 20, 0.62);
  opacity: 0;
}
.ep-card-thumb:hover .ep-watch { opacity: 1; }
.ep-card-body { display: grid; gap: 4px; padding: 0 4px; }
.ep-card-body strong { color: var(--ep-ink); font-size: 16px; }
.ep-card-body p {
  margin: 0;
  color: var(--ep-muted);
  font-size: 13px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ep-card-meta { color: #8b98aa; font-size: 12px; padding: 0 4px; }
.ep-more {
  display: block;
  margin: 22px auto 0;
  border: 1px solid #7da2ff;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.82);
  color: #111827;
  padding: 12px 24px;
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 10px 30px -10px rgba(59, 110, 245, 0.55);
}
.ep-entry-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.ep-entry {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  border: 1px solid #e5e7eb;
  border-radius: 16px;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.ep-entry img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; }
.ep-entry span { display: grid; gap: 6px; padding: 14px 14px 16px; }
.ep-entry strong { color: var(--ep-ink); font-size: 16px; }
.ep-entry em { color: var(--ep-muted); font-style: normal; font-size: 13px; line-height: 1.5; }
.ep-entry b { color: var(--ep-blue); font-size: 13px; }
.ep-close { padding: 24px 20px 28px; text-align: center; }
.ep-close h2 { margin: 0; color: #111827; font-size: 34px; font-weight: 700; letter-spacing: -0.3px; }
.ep-close p { margin: 8px auto 24px; max-width: 34em; color: #6b7280; font-size: 16px; }
.ep-agent { padding: 36px 20px 88px; text-align: center; }
.ep-agent p { margin: 0; color: #6b7280; }
.ep-agent h2 { margin: 8px 0; color: #111827; font-size: 28px; }
.ep-agent a { display: inline-block; margin-top: 14px; color: #1d4ed8; font-weight: 650; text-decoration: none; }
.ep-card.on .ep-card-thumb { outline: 3px solid var(--ep-blue); outline-offset: 2px; }
.ep-play {
  position: absolute;
  left: 50%;
  top: 42%;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.38);
  border: 1px solid rgba(255, 255, 255, 0.9);
  opacity: 0;
  transform: translate(-50%, -50%);
}
.ep-play::after {
  content: '';
  position: absolute;
  left: 18px;
  top: 13px;
  border-style: solid;
  border-width: 10px 0 10px 14px;
  border-color: transparent transparent transparent #fff;
}
.ep-card-thumb:hover:not(:disabled) .ep-play { opacity: 1; }
.ep-card-picked {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--ep-blue);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}
.ep-card-shade {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 54px 16px 14px;
  background: linear-gradient(transparent, rgba(8, 12, 20, 0.78));
  color: #fff;
  text-align: left;
}
.ep-card-shade small { color: #9ec0ff; font-size: 12px; }
.ep-card-shade strong {
  font-size: 20px;
  font-weight: 720;
  letter-spacing: -0.02em;
  line-height: 1.3;
}
.ep-card-shade em {
  color: rgba(255, 255, 255, 0.86);
  font-style: normal;
  font-size: 13px;
  line-height: 1.45;
}
.ep-card-use {
  align-self: flex-start;
  border: 0;
  background: transparent;
  color: var(--ep-blue);
  padding: 0 4px;
  font: inherit;
  font-size: 14px;
  font-weight: 650;
  cursor: pointer;
}

.ep-studio {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 18px;
  align-items: start;
}
.ep-steps { display: grid; gap: 14px; }
.ep-step, .ep-summary {
  padding: 20px 22px;
  border: 1px solid var(--ep-line);
  border-radius: 20px;
  background: var(--ep-card);
  box-shadow: 0 8px 24px rgba(20, 40, 80, 0.04);
}
.ep-step-head, .ep-summary h3 { display: flex; align-items: center; gap: 10px; }
.ep-step-head { margin-bottom: 14px; }
.ep-step-head h3, .ep-summary h3 {
  flex: 1;
  margin: 0;
  color: var(--ep-ink);
  font-size: 18px;
}
.ep-step-no {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--ep-ink);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}
.ep-label { margin: 14px 0 8px; color: var(--ep-muted); font-size: 12px; }
.ep-label:first-of-type { margin-top: 0; }
.ep-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 14px; }
.ep-fields label, .ep-pitch-field { display: flex; flex-direction: column; gap: 6px; color: #314056; font-size: 12px; }
.ep-pitch-field { margin-top: 12px; }
.ep-page :deep(.input),
.ep-page :deep(.textarea) {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #d5deea;
  border-radius: 12px;
  background: #fff;
  color: var(--ep-ink);
  padding: 10px 12px;
  font: inherit;
  font-size: 14px;
}
.ep-split { display: flex; flex-wrap: wrap; gap: 18px; margin-top: 4px; }
.ep-muted { color: #8b98aa; font-size: 12px; font-weight: 500; }
.ep-shelf { margin-bottom: 8px; }
.ep-shelf p { margin: 0 0 6px; color: #8b98aa; font-size: 11px; letter-spacing: 0.08em; }
.ep-series-line { margin: 8px 0 0; color: #314056; font-size: 13px; }
.ep-note, .ep-hint {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: #f4f7fb;
  color: #314056;
  font-size: 12px;
  line-height: 1.5;
}
.ep-cast { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; margin-top: 12px; }
.ep-role {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--ep-line);
  border-radius: 14px;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.ep-role b {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: #eef3fb;
  color: var(--ep-ink);
}
.ep-role span { display: flex; flex-direction: column; min-width: 0; }
.ep-role strong { font-size: 13px; }
.ep-role small { color: #8b98aa; font-size: 11px; }
.ep-role em { margin-left: auto; color: var(--ep-blue); font-style: normal; font-size: 11px; }
.ep-role.focused { border-color: var(--ep-blue); }
.ep-role.lead { background: #eef3ff; }
.ep-focus { margin-top: 12px; }
.ep-focus p { margin: 0; font-size: 13px; line-height: 1.5; }
.ep-caution { margin-top: 6px !important; color: #b45309; font-size: 12px !important; }
.ep-assign { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.ep-uploads { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.ep-drop {
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 4 / 3;
  padding: 0;
  overflow: hidden;
  border: 1px dashed #c9d4e3;
  border-radius: 16px;
  background: #f7f9fc;
  color: var(--ep-muted);
  cursor: pointer;
  font: inherit;
}
.ep-drop.filled { border-style: solid; }
.ep-drop img { width: 100%; height: 100%; object-fit: cover; }
.ep-drop span { display: grid; gap: 6px; justify-items: center; font-size: 13px; }
.ep-drop b { font-size: 28px; font-weight: 400; line-height: 1; }
.ep-upload-foot { display: flex; justify-content: space-between; gap: 8px; margin-top: 6px; color: #8b98aa; font-size: 12px; }
.ep-upload-foot button { border: 0; background: transparent; color: #314056; cursor: pointer; font: inherit; font-size: 12px; }
.ep-scripts { display: grid; gap: 10px; }
.ep-script {
  display: grid;
  gap: 6px;
  padding: 14px;
  border: 1px solid var(--ep-line);
  border-radius: 16px;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.ep-script.on { border-color: var(--ep-blue); background: #f3f7ff; }
.ep-script-top { display: flex; justify-content: space-between; gap: 8px; }
.ep-script strong { color: var(--ep-ink); font-size: 15px; }
.ep-script em { color: var(--ep-blue); font-style: normal; font-size: 12px; }
.ep-script small { color: #8b98aa; font-size: 12px; }
.ep-script ol { margin: 4px 0 0; padding-left: 18px; color: #314056; font-size: 13px; line-height: 1.55; }
.ep-summary { position: sticky; top: 12px; }
.ep-summary dl { display: grid; gap: 8px; margin: 14px 0 0; }
.ep-summary dl div { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }
.ep-summary dt { color: #8b98aa; }
.ep-summary dd { margin: 0; color: var(--ep-ink); text-align: right; }
.ep-bill { margin: 14px 0; color: var(--ep-muted); font-size: 12px; line-height: 1.6; }
.ep-summary .ep-btn { width: 100%; margin-top: 8px; }
.ep-brief { margin-top: 12px; font-size: 12px; }

.ep-faq-grid {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 80px;
  width: min(1120px, calc(100% - 48px));
}
.ep-faq aside h2 {
  margin: 0;
  color: #111827;
  font-size: 34px;
  font-weight: 700;
  letter-spacing: -0.3px;
}
.ep-faq aside p { margin: 12px 0 0; color: #6b7280; line-height: 1.7; }
.ep-faq details { border-bottom: 1px solid #e5e7eb; }
.ep-faq summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 0;
  color: #111827;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
}
.ep-faq summary::-webkit-details-marker { display: none; }
.ep-faq summary i {
  position: relative;
  flex: 0 0 auto;
  width: 26px;
  height: 26px;
  border: 1px solid #d1d5db;
  border-radius: 50%;
  color: #9ca3af;
}
.ep-faq summary i::before,
.ep-faq summary i::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 10px;
  height: 1.5px;
  margin: -0.75px 0 0 -5px;
  border-radius: 2px;
  background: currentColor;
}
.ep-faq summary i::after { transform: rotate(90deg); }
.ep-faq details[open] summary i { color: #111827; border-color: #9ca3af; }
.ep-faq details[open] summary i::after { transform: rotate(0deg); }
.ep-faq details p {
  max-width: calc(100% - 64px);
  margin: 0 0 16px;
  color: #6b7280;
  font-size: 15px;
  line-height: 1.75;
}

.ep-modal {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(8, 12, 20, 0.72);
}
.ep-modal-panel { width: min(960px, 100%); overflow: hidden; border-radius: 16px; background: #fff; }
.ep-modal-panel video { display: block; width: 100%; max-height: 72vh; background: #000; }
.ep-modal-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 14px; }
.ep-modal-foot strong { display: block; color: var(--ep-ink); }
.ep-modal-foot span { color: #8b98aa; font-size: 12px; }
.ep-modal-actions { display: flex; gap: 8px; }

@media (max-width: 980px) {
  .ep-faq-grid { grid-template-columns: 1fr; gap: 24px; }
  .ep-grid, .ep-entry-grid { grid-template-columns: 1fr 1fr; }
  .ep-feature { grid-template-columns: 1fr; }
  .ep-studio, .ep-fields, .ep-uploads { grid-template-columns: 1fr 1fr; }
  .ep-studio { display: flex; flex-direction: column; }
  .ep-summary { position: static; }
}
@media (max-width: 720px) {
  .ep-wrap, .ep-wrap--wide, .ep-wrap--narrow { width: calc(100% - 28px); }
  .ep-hero { min-height: 620px; height: auto; }
  .ep-xcols { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .ep-xcol:nth-child(n + 5) { display: none; }
  .ep-cta { flex-direction: column; }
  .ep-wrap, .ep-anchors { width: calc(100% - 28px); }
  .ep-grid, .ep-entry-grid, .ep-fields, .ep-uploads, .ep-alts { grid-template-columns: 1fr; }
  .ep-modal-foot { flex-direction: column; align-items: stretch; }
}
@media (prefers-reduced-motion: reduce) {
  .ep-marquee-track { animation: none; flex-wrap: wrap; width: auto; padding-inline: 16px; }
  .ep-xcol, .ep-chevron span { animation: none; }
}
</style>
