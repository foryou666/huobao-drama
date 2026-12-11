<template>
  <div class="wf-page">
    <header class="wf-hero">
      <div class="wf-xwall" aria-hidden="true">
        <div class="wf-xcols">
          <div
            v-for="(col, colIndex) in collageColumns"
            :key="colIndex"
            class="wf-xcol"
            :class="{ down: colIndex % 2 === 1 }"
          >
            <div
              v-for="(card, index) in col"
              :key="`${card.id}-${index}`"
              class="wf-vt"
              :class="{ v: card.portrait }"
            >
              <img :src="card.poster" alt="" />
            </div>
          </div>
        </div>
      </div>
      <div class="wf-hero-copy">
        <p class="wf-kicker">AI 婚礼微电影</p>
        <h1>把你们的故事，拍成一部电影</h1>
        <p>选一部心仪的影片，交出两张正脸照，其余的交给镜头——同样的光影与运镜，主角换成你们。</p>
        <ol class="wf-hero-steps">
          <li><b>1</b>选样片</li>
          <li><b>2</b>传正脸照</li>
          <li><b>3</b>选配乐</li>
          <li><b>4</b>自动出片</li>
        </ol>
      </div>
      <button type="button" class="wf-chevron" aria-label="往下看" @click="scrollPastHero">
        <span /><span /><span />
      </button>
    </header>

    <div ref="belowEl" class="wf-wrap">
      <p v-if="loadError" class="wf-alert wf-alert--error">{{ loadError }}</p>
      <p v-else-if="meta && !meta.enabled" class="wf-alert">婚礼微电影暂时关闭，请稍后再来。</p>

      <section v-if="isLoggedIn" class="wf-block">
        <div class="wf-block-head">
          <h2>我的成片</h2>
          <span v-if="orders.length">{{ orders.length }} 部</span>
        </div>

        <p v-if="!orders.length && !(feedback && feedback.phase !== 'done')" class="wf-muted">还没有成片。下单后，订单和成片会列在这里。</p>

        <div v-if="feedback && feedback.phase !== 'done'" ref="feedbackEl" class="wf-live" :class="`is-${feedback.phase}`">
          <div class="wf-live-top">
            <strong>{{ feedbackTitle }}</strong>
            <span>{{ progressPercent }}%</span>
          </div>
          <div class="wf-bar" role="progressbar" :aria-valuenow="progressPercent" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: `${progressPercent}%` }" />
          </div>
          <p>{{ progressCaption }}</p>
          <ul v-if="liveOrder?.shots?.length > 1" class="wf-live-shots">
            <li v-for="shot in liveOrder.shots" :key="shot.index" :class="`is-${shot.status}`">
              第 {{ shot.index }} 段 · {{ shot.status_label }}
            </li>
          </ul>
        </div>

        <div v-if="orders.length" ref="worksEl" class="wf-works">
          <article v-for="order in visibleOrders" :key="order.id" class="wf-work">
            <button
              type="button"
              class="wf-work-thumb"
              :disabled="!order.output_path"
              @click="openOrder(order)"
            >
              <img v-if="order.output_poster" :src="srcOf(order.output_poster)" alt="" loading="lazy" decoding="async" />
              <span v-else class="wf-work-empty">{{ orderPlaceholder(order) }}</span>
              <span v-if="order.output_path" class="wf-play" aria-hidden="true" />
              <span class="wf-status" :class="`is-${order.status}`">{{ order.status_label }}</span>
            </button>
            <div class="wf-work-body">
              <strong>{{ order.template_label }}</strong>
              <span>{{ order.groom_name }} · {{ order.bride_name }} · {{ order.quality_label || '标清' }} · {{ formatDate(order.created_at) }}</span>
              <span>
                配乐：{{ order.music_label || '无背景音乐' }}<template v-if="order.music_track_label"> · {{ order.music_track_label }}</template>
              </span>
              <small v-if="order.music_mode && order.music_mode !== 'none'" class="wf-muted">音乐版权由您自行负责，仅限个人留念</small>
              <small v-if="order.error_msg" class="wf-err">{{ order.error_msg }}</small>
              <small v-if="order.music_note" class="wf-err">{{ order.music_note }}</small>
            </div>
          </article>
        </div>
        <button v-if="worksHasMore" type="button" class="wf-works-toggle" @click="worksOpen = !worksOpen">
          {{ worksOpen ? '收起' : `还有 ${orders.length - visibleOrders.length} 部，点击展开` }}
        </button>
      </section>

      <section v-if="meta" ref="studioEl" class="wf-block wf-studio">
        <div class="wf-steps">
          <div class="wf-step">
            <div class="wf-step-head">
              <span class="wf-step-no">1</span>
              <h2>{{ orderMode === 'custom' ? '定制剧情' : '样片' }}</h2>
              <button v-if="orderMode === 'skill'" type="button" class="wf-link" @click="scrollToGallery">更换样片</button>
            </div>
            <div class="wf-mode">
              <button type="button" :class="{ on: orderMode === 'skill' }" @click="orderMode = 'skill'">样片复刻</button>
              <button type="button" :class="{ on: orderMode === 'custom' }" @click="orderMode = 'custom'">定制剧情</button>
            </div>
            <div v-if="orderMode === 'custom'" class="wf-custom">
              <p>定制剧情不在这里填写。标清 {{ customYuanPerMin }} 元/分钟起，高清另计。</p>
              <p>把你们的故事、时长和画质发给客服，由客服确认后帮你下单。</p>
              <p v-if="serviceContact" class="wf-service">客服：{{ serviceContact }}</p>
              <p v-else class="wf-service">请联系客服下单。</p>
            </div>
            <div v-else-if="selected" class="wf-chosen">
              <button type="button" class="wf-chosen-thumb" @click="openSkill(selected)">
                <img :src="selected.poster" alt="" />
                <span class="wf-play" aria-hidden="true" />
              </button>
              <div class="wf-chosen-copy">
                <strong>{{ selected.label }}</strong>
                <span>{{ selected.author }}</span>
                <p>{{ selected.summary }}</p>
                <div class="wf-chips">
                  <span>{{ selected.duration_sec }} 秒</span>
                  <span>{{ selected.segment_count }} 段</span>
                  <span>{{ selected.aspect }}</span>
                </div>
                <p v-if="selected.too_short" class="wf-err">原片须大于 {{ meta?.min_source_sec || 15 }} 秒，请换更长样片</p>
                <p v-else-if="selected.too_long" class="wf-err">超过套餐时长，可以只做 30 秒，或联系客服定制</p>
              </div>
            </div>
            <p v-else class="wf-muted">从页面下方的样片墙里挑一部。</p>
          </div>

          <div class="wf-step">
            <div class="wf-step-head">
              <span class="wf-step-no">2</span>
              <h2>新郎新娘正脸照</h2>
            </div>
            <div class="wf-uploads">
              <div v-for="slot in uploadSlots" :key="slot.id" class="wf-upload">
                <button
                  type="button"
                  class="wf-drop"
                  :class="{ filled: slot.preview }"
                  :disabled="uploading === slot.id"
                  :aria-label="uploading === slot.id ? '上传中' : `上传${slot.label}`"
                  @click="pick(slot.id)"
                >
                  <img v-if="slot.preview" :src="slot.preview" alt="" />
                  <span v-else class="wf-drop-copy">
                    <b>+</b>
                    {{ uploading === slot.id ? '上传中' : '正脸照' }}
                  </span>
                </button>
                <input
                  :ref="(el) => setInput(slot.id, el)"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  @change="onFile(slot.id, $event)"
                />
                <label class="wf-name">
                  <span>{{ slot.nameLabel }}</span>
                  <input v-model="slot.name.value" maxlength="12" :placeholder="`选填，默认写${slot.nameLabel}`" />
                </label>
              </div>
            </div>
            <p class="wf-muted">正脸、五官无遮挡、光线清楚。脸以照片为准，服装和场景跟样片走。</p>
          </div>

          <div class="wf-step">
            <div class="wf-step-head">
              <span class="wf-step-no">3</span>
              <h2>背景音乐</h2>
            </div>
            <div class="wf-music-modes">
              <label
                v-for="mode in musicModes"
                :key="mode.id"
                class="wf-option"
                :class="{ on: musicMode === mode.id, off: mode.disabled }"
              >
                <input v-model="musicMode" type="radio" name="wf-music" :value="mode.id" :disabled="mode.disabled" />
                <span>
                  <strong>{{ mode.label }}</strong>
                  <small v-if="mode.hint">{{ mode.hint }}</small>
                </span>
              </label>
            </div>
            <div v-if="musicMode === 'library'" class="wf-tracks">
              <p v-if="!musicLibrary.length" class="wf-muted">内置曲库还在准备中，请先选别的方式。</p>
              <label
                v-for="track in musicLibrary"
                :key="track.id"
                class="wf-track"
                :class="{ on: musicTrack === track.id }"
              >
                <input v-model="musicTrack" type="radio" name="wf-track" :value="track.id" />
                <span class="wf-track-copy">
                  <strong>{{ track.label }}</strong>
                  <small>{{ track.mood }}</small>
                </span>
                <audio :src="track.url" controls preload="none" />
              </label>
            </div>
            <section v-if="musicMode !== 'none'" class="wf-disclaimer">
              <h3>音乐版权声明（必读）</h3>
              <ol>
                <li v-for="(line, index) in disclaimerLines" :key="index">{{ line }}</li>
              </ol>
              <label class="wf-disclaimer-check">
                <input v-model="musicDisclaimerAccepted" type="checkbox" />
                <span>我已阅读并同意以上声明：本平台不对成片中的音乐版权负责，由此产生的一切后果由我本人承担。</span>
              </label>
            </section>
          </div>
        </div>

        <aside class="wf-summary">
          <h2>订单摘要</h2>
          <dl v-if="orderMode !== 'custom'">
            <div><dt>样片</dt><dd>{{ selected?.label || '未选择' }}</dd></div>
            <div><dt>时长</dt><dd>{{ durationSummary }}</dd></div>
            <div><dt>画质</dt><dd>{{ quality === 'hd' ? '高清' : '标清' }}</dd></div>
            <div><dt>配乐</dt><dd>{{ musicSummary }}</dd></div>
          </dl>
          <div v-if="orderMode !== 'custom'" class="wf-quality">
            <button type="button" :class="{ on: quality === 'standard' }" @click="quality = 'standard'">标清</button>
            <button type="button" :class="{ on: quality === 'hd' }" @click="quality = 'hd'">高清</button>
          </div>
          <div v-if="orderMode !== 'custom' && canPreview30" class="wf-quality">
            <button type="button" :class="{ on: packageSpan === 'preview30' }" @click="packageSpan = 'preview30'">30 秒 {{ previewYuan }} 元</button>
            <button type="button" :class="{ on: packageSpan === 'full' }" :disabled="fullBlocked" @click="packageSpan = 'full'">全片 {{ fullYuan || '超出套餐' }}</button>
          </div>
          <label v-if="orderMode !== 'custom' && usesPreviewTier" class="wf-coupon">
            <span>体验券</span>
            <input v-model="couponCode" maxlength="16" placeholder="有券就填，只抵 30 秒套餐" />
          </label>
          <p v-if="orderMode === 'custom'" class="wf-muted">定制剧情请联系客服。{{ serviceContact ? `客服：${serviceContact}` : '' }}</p>
          <template v-else>
          <p v-if="formError" class="wf-err">{{ formError }}</p>
          <p v-if="quotedYuan" class="wf-cost-line">本片 {{ payYuan }} 元</p>
          <p v-if="agentAccount && quotedYuan && payYuan !== quotedYuan" class="wf-muted wf-summary-note">{{ agentAccount.label }} {{ agentAccount.pay_percent / 10 }} 折，原价 {{ quotedYuan }} 元</p>
          <p v-if="payCredits" class="wf-muted wf-summary-note">从积分余额扣除 {{ payCredits.toLocaleString() }} 积分</p>
          <button type="button" class="wf-submit" :disabled="!canSubmit" @click="submit">
            {{ submitLabel }}
          </button>
          </template>
        </aside>
      </section>
    </div>

    <section ref="galleryEl" class="wf-gallery">
      <div class="wf-wrap wf-wrap--wide">
        <div class="wf-gallery-head">
          <div>
            <h2>样片墙</h2>
            <p>点开预览，选中即作为本次复刻的样片。长片也可以只做 30 秒。<NuxtLink to="/creators">创作者合作</NuxtLink></p>
          </div>
          <span>{{ skills.length }} 部</span>
        </div>
        <div class="wf-grid">
          <button
            v-for="skill in skills"
            :key="skill.id"
            type="button"
            class="wf-card"
            :class="{ on: skillId === skill.id, off: skill.too_short || skill.orderable === false }"
            @click="openSkill(skill)"
          >
            <span class="wf-card-thumb">
              <img v-if="skill.poster" :src="skill.poster" alt="" loading="lazy" decoding="async" />
              <span v-else class="wf-card-fallback">创作者</span>
              <span class="wf-play" aria-hidden="true" />
              <span class="wf-card-dur">{{ formatDuration(skill.duration_sec) }}</span>
              <span v-if="skill.too_short" class="wf-card-picked">须大于15秒</span>
              <span v-else-if="skill.too_long" class="wf-card-picked">可做 30 秒</span>
              <span v-else-if="skillId === skill.id" class="wf-card-picked">已选</span>
            </span>
            <span class="wf-card-body">
              <strong>{{ skill.label }}</strong>
              <small>{{ skill.summary }}</small>
              <span class="wf-card-meta">
                <em>{{ skill.author }}</em>
                <span>{{ skill.segment_count }} 段</span>
              </span>
            </span>
          </button>
        </div>
      </div>
    </section>

    <section class="wf-agent">
      <p>代理合作</p>
      <h2>预存一次，两个产品同时打折</h2>
      <p>婚礼微电影和企业微短剧共用这一档折扣。</p>
      <NuxtLink to="/agents">查看代理档位</NuxtLink>
    </section>

    <div v-if="player" class="wf-modal" @click.self="closePlayer">
      <div class="wf-modal-panel">
        <video :key="player.src" :src="player.src" :poster="player.poster" controls autoplay playsinline preload="auto" />
        <div class="wf-modal-foot">
          <div>
            <strong>{{ player.title }}</strong>
            <span>{{ player.subtitle }}</span>
          </div>
          <div class="wf-modal-actions">
            <a v-if="player.download" class="wf-ghost wf-download" :href="player.download" download>下载成片</a>
            <button type="button" class="wf-ghost" @click="closePlayer">关闭</button>
            <button v-if="player.skill" type="button" class="wf-submit wf-submit--inline" @click="chooseSkill(player.skill)">
              {{ skillId === player.skill.id ? '已选这部，去制作' : '用这部制作' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { api, uploadAPI } from '~/composables/useApi'
import { useAuth } from '~/composables/useAuth'
import { mediaDisplayUrl } from '~/utils/media-url.js'

const { refreshBalance, isLoggedIn } = useAuth()

const meta = ref(null)
const loadError = ref('')
const formError = ref('')
const feedback = ref(null)
const feedbackEl = ref(null)
const studioEl = ref(null)
const galleryEl = ref(null)
const belowEl = ref(null)
const nowTick = ref(Date.now())
let tickTimer = 0
const skillId = ref('')
const groomName = ref('')
const brideName = ref('')
const groomPhoto = ref('')
const bridePhoto = ref('')
const groomPreview = ref('')
const bridePreview = ref('')
const uploading = ref('')
const submitting = ref(false)
const orders = ref([])
const worksEl = ref(null)
const worksOpen = ref(false)
const worksPerRow = ref(typeof window === 'undefined' ? 4 : Math.max(1, Math.floor((Math.min(window.innerWidth - 40, 1200) + 16) / 256)))
let worksObserver = null
const player = ref(null)
const musicMode = ref('none')
const musicTrack = ref('')
const musicDisclaimerAccepted = ref(false)
const orderMode = ref('skill')
const quality = ref('standard')
const packageSpan = ref('full')
const couponCode = ref('')
const customStory = ref('')
const customMinutes = ref(1)
const fileInputs = { groom: null, bride: null }
let pollTimer = 0

const WALL_FALLBACK = [
  { id: 'aigc', poster: '/wedding-showcase/aigc.jpg', aspect: '16:9' },
  { id: 'mv', poster: '/wedding-showcase/hunli-mv.jpg', aspect: '16:9' },
  { id: 'yuan', poster: '/wedding-showcase/yuan-ding.jpg', aspect: '16:9' },
  { id: 'wei', poster: '/wedding-showcase/wei-dianying.jpg', aspect: '16:9' },
  { id: 'chang', poster: '/wedding-showcase/chang-he.jpg', aspect: '16:9' },
  { id: 'dy-jiaying', poster: '/wedding-showcase/dy-jiaying.jpg', aspect: '16:9' },
  { id: 'dy-caomei', poster: '/wedding-showcase/dy-caomei.jpg', aspect: '16:9' },
  { id: 'dy-wuli', poster: '/wedding-showcase/dy-wuli.jpg', aspect: '16:9' },
  { id: 'dy-yufei', poster: '/wedding-showcase/dy-yufei.jpg', aspect: '16:9' },
  { id: 'dy-xman', poster: '/wedding-showcase/dy-xman.jpg', aspect: '21:9' },
  { id: 'dy-lengfeng', poster: '/wedding-showcase/dy-lengfeng.jpg', aspect: '16:9' },
  { id: 'dy-pingwanzi', poster: '/wedding-showcase/dy-pingwanzi.jpg', aspect: '16:9' },
]
const skills = computed(() => meta.value?.skills || [])
const collageColumns = computed(() => {
  const cards = skills.value.length ? skills.value : WALL_FALLBACK
  return Array.from({ length: 6 }, (_, colIndex) => {
    const slice = Array.from({ length: 5 }, (_, index) => {
      const card = cards[(colIndex * 2 + index * 3) % cards.length]
      return { ...card, portrait: card.aspect === '9:16' }
    })
    return [...slice, ...slice]
  })
})
const selected = computed(() => skills.value.find((item) => item.id === skillId.value) || null)
const liveOrder = computed(() => orders.value.find((order) => order.status === 'queued' || order.status === 'running') || null)
const visibleOrders = computed(() => (worksOpen.value ? orders.value : orders.value.slice(0, worksPerRow.value)))
const worksHasMore = computed(() => orders.value.length > worksPerRow.value)
const uploadSlots = computed(() => [
  { id: 'groom', label: '新郎正脸照', nameLabel: '新郎', preview: groomPreview.value, name: groomName },
  { id: 'bride', label: '新娘正脸照', nameLabel: '新娘', preview: bridePreview.value, name: brideName },
])
const customYuanPerMin = computed(() => {
  const pricing = meta.value?.pricing
  if (!pricing) return quality.value === 'hd' ? 899 : 599
  return quality.value === 'hd' ? pricing.custom_hd_yuan_per_min : pricing.custom_sd_yuan_per_min
})
const previewTier = computed(() => {
  const tiers = meta.value?.pricing?.tiers || []
  return tiers.find((tier) => Number(tier.max_sec) <= 30) || tiers[0] || { max_sec: 30, sd_yuan: 49, hd_yuan: 79 }
})
const previewYuan = computed(() => quality.value === 'hd' ? Number(previewTier.value.hd_yuan) || 0 : Number(previewTier.value.sd_yuan) || 0)
const fullYuan = computed(() => {
  if (orderMode.value === 'custom') return (Number(customYuanPerMin.value) || 0) * Math.max(1, Number(customMinutes.value) || 1)
  if (!selected.value) return 0
  return quality.value === 'hd' ? Number(selected.value.hd_yuan) || 0 : Number(selected.value.sd_yuan || selected.value.yuan) || 0
})
const sourceSeconds = computed(() => {
  if (orderMode.value === 'custom') return Math.max(1, Number(customMinutes.value) || 1) * 60
  return Number(selected.value?.duration_sec) || 0
})
const canPreview30 = computed(() => sourceSeconds.value > Number(previewTier.value.max_sec || 30))
const fullBlocked = computed(() => orderMode.value === 'skill' && !!selected.value?.too_long)
const usesPreviewTier = computed(() => packageSpan.value === 'preview30' || (!canPreview30.value && sourceSeconds.value > 0 && sourceSeconds.value <= Number(previewTier.value.max_sec || 30)))
const quotedYuan = computed(() => usesPreviewTier.value && canPreview30.value ? previewYuan.value : (usesPreviewTier.value ? previewYuan.value : fullYuan.value))
const durationSummary = computed(() => {
  if (orderMode.value === 'custom' && packageSpan.value !== 'preview30') return `${customMinutes.value} 分钟`
  if (packageSpan.value === 'preview30' && canPreview30.value) return '体验 30 秒'
  if (!selected.value) return '—'
  return `约 ${selected.value.duration_sec} 秒`
})
const quotedCredits = computed(() => quotedYuan.value * (Number(meta.value?.credits_per_yuan) || 100))
const agentAccount = ref(null)
const serviceContact = computed(() => String(meta.value?.pricing?.service_contact || '').trim())
const payYuan = computed(() => {
  const yuan = Number(quotedYuan.value) || 0
  const percent = Number(agentAccount.value?.pay_percent)
  if (!agentAccount.value || !yuan || !percent || percent >= 100) return yuan
  return Math.max(1, Math.round(yuan * percent / 100))
})
const payCredits = computed(() => payYuan.value * (Number(meta.value?.credits_per_yuan) || 100))
const musicLibrary = computed(() => meta.value?.music?.library || [])
const disclaimerLines = computed(() => meta.value?.music?.disclaimer || [])
const musicModes = computed(() => {
  const music = meta.value?.music
  return (music?.modes || []).map((mode) => {
    let disabled = false
    let hint = ''
    if (mode.id === 'none') hint = '静音成片，可自行配乐'
    if (mode.id === 'original') {
      disabled = !!selected.value && !selected.value.has_original_music
      hint = disabled ? '这部样片没有可用的原片音乐' : '与样片同一时间轴，节奏对得上'
    }
    if (mode.id === 'ai') {
      disabled = !music?.ai_available
      hint = disabled ? '暂不可用' : '按样片风格生成纯音乐，出片晚几分钟'
    }
    if (mode.id === 'library') {
      disabled = !musicLibrary.value.length
      hint = disabled ? '曲库准备中' : `${musicLibrary.value.length} 首纯音乐，可试听`
    }
    return { ...mode, disabled, hint }
  })
})
const musicSummary = computed(() => {
  const mode = musicModes.value.find((item) => item.id === musicMode.value)
  if (musicMode.value === 'library') {
    const track = musicLibrary.value.find((item) => item.id === musicTrack.value)
    return track ? track.label : '未选曲目'
  }
  return mode?.label || '无背景音乐'
})
const musicReady = computed(() => {
  if (musicMode.value === 'none') return true
  if (musicMode.value === 'library' && !musicTrack.value) return false
  return musicDisclaimerAccepted.value
})
const canSubmit = computed(() => {
  if (liveOrder.value || !meta.value?.enabled || submitting.value || uploading.value) return false
  if (orderMode.value === 'custom') return false
  if (!selected.value || selected.value.too_short || selected.value.orderable === false) {
    return false
  } else if (selected.value.too_long && packageSpan.value !== 'preview30') {
    return false
  }
  return !!(groomPhoto.value && bridePhoto.value && musicReady.value)
})
const submitLabel = computed(() => {
  if (!meta.value?.enabled) return '暂时关闭'
  if (feedback.value?.phase === 'submitting' || submitting.value) return '已收到，正在提交'
  if (liveOrder.value) return '正在制作，进度见上方'
  if (orderMode.value === 'custom') return '请联系客服'
  if (!selected.value) return '请先选择样片'
  if (selected.value.too_short) return `原片须大于 ${meta.value?.min_source_sec || 15} 秒`
  if (selected.value.too_long && packageSpan.value !== 'preview30') return '全片超出套餐，可以做 30 秒'
  if (selected.value.orderable === false) return '该样片暂不可下单'
  if (!groomPhoto.value || !bridePhoto.value) return '请先上传两张正脸照'
  if (musicMode.value === 'library' && !musicTrack.value) return '请选择一首内置背景音乐'
  if (musicMode.value !== 'none' && !musicDisclaimerAccepted.value) return '请先勾选同意音乐版权声明'
  return '确认制作'
})
const feedbackTitle = computed(() => {
  if (feedback.value?.phase === 'error') return '提交没有完成'
  if (feedback.value?.phase === 'submitting') return '已收到，正在提交'
  return liveOrder.value ? `正在制作「${liveOrder.value.template_label}」` : '正在制作'
})
const realProgressPercent = computed(() => {
  const shots = liveOrder.value?.shots || []
  if (!shots.length) return liveOrder.value ? 35 : 0
  const weight = { pending: 10, imaging: 40, video: 70, completed: 100, failed: 100 }
  const sum = shots.reduce((acc, shot) => acc + (weight[shot.status] ?? 12), 0)
  return Math.round(sum / shots.length)
})
const progressPercent = computed(() => {
  const phase = feedback.value?.phase
  if (!phase) return 0
  if (phase === 'error') return realProgressPercent.value
  const elapsed = Math.max(0, nowTick.value - Number(feedback.value.startedAt || nowTick.value))
  const fake = phase === 'submitting'
    ? Math.min(12, Math.floor(elapsed / 180))
    : Math.min(92, 12 + Math.floor(elapsed / 1500))
  return Math.max(realProgressPercent.value, fake)
})
const progressCaption = computed(() => {
  if (feedback.value?.phase === 'submitting') return '正在确认订单'
  if (feedback.value?.phase === 'error') return feedback.value.message || '请看下面的说明'
  const done = (liveOrder.value?.shots || []).filter((shot) => shot.status === 'completed').length
  const total = liveOrder.value?.shots?.length || 0
  if (total && done === total) return '各段已完成，正在拼接和配乐'
  if (total) return `已完成 ${done}/${total} 段，按样片逐段复刻中，可以先离开这个页面`
  return '按样片复刻中'
})

watch(musicModes, (modes) => {
  if (modes.find((mode) => mode.id === musicMode.value)?.disabled) musicMode.value = 'none'
})
watch(selected, (skill) => {
  if (skill?.too_long) packageSpan.value = 'preview30'
})
watch(musicMode, () => {
  musicDisclaimerAccepted.value = false
})

function startTick() {
  if (tickTimer) return
  nowTick.value = Date.now()
  tickTimer = window.setInterval(() => { nowTick.value = Date.now() }, 400)
}
function stopTick() {
  if (!tickTimer) return
  window.clearInterval(tickTimer)
  tickTimer = 0
}

function srcOf(raw) {
  const shown = mediaDisplayUrl(raw)
  if (shown) return shown
  const path = String(raw || '').trim().replace(/^\/+/, '')
  if (!path) return ''
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  return `/${path}`
}

function formatDuration(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function formatDate(raw) {
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function orderPlaceholder(order) {
  if (order.status === 'queued' || order.status === 'running') return '制作中'
  if (order.status === 'refunded') return '已退款'
  if (order.status === 'partial') return '部分完成'
  return order.status_label || '暂无成片'
}

function setInput(id, el) { fileInputs[id] = el }
function pick(id) { fileInputs[id]?.click() }

/** 样片已统一转成 H.264，换版本号避开浏览器缓存的旧 HEVC 文件 */
const SHOWCASE_VIDEO_VERSION = 'h264-1'

function openSkill(skill) {
  player.value = {
    src: `${skill.video}${skill.video.includes('?') ? '&' : '?'}v=${SHOWCASE_VIDEO_VERSION}`,
    poster: skill.poster,
    title: skill.label,
    subtitle: `${skill.author} · ${skill.summary}`,
    skill,
  }
}
function openOrder(order) {
  if (!order.output_path) return
  player.value = {
    src: srcOf(order.output_path),
    poster: order.output_poster ? srcOf(order.output_poster) : '',
    title: order.template_label,
    subtitle: `${order.groom_name} · ${order.bride_name} · ${formatDate(order.created_at)}`,
    download: srcOf(order.output_path),
    skill: null,
  }
}
function closePlayer() {
  player.value = null
}
async function chooseSkill(skill) {
  skillId.value = skill.id
  player.value = null
  await nextTick()
  studioEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function scrollToGallery() {
  galleryEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function scrollPastHero() {
  belowEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function measureWorksRow() {
  const el = worksEl.value
  if (!el) return
  const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 16
  const count = Math.floor((el.clientWidth + gap) / (240 + gap))
  worksPerRow.value = Math.max(1, count)
}
function bindWorksObserver() {
  if (!worksObserver && typeof ResizeObserver !== 'undefined') {
    worksObserver = new ResizeObserver(() => measureWorksRow())
  }
  worksObserver?.disconnect()
  if (!worksEl.value) return
  worksObserver?.observe(worksEl.value)
  measureWorksRow()
}
function onKey(event) {
  if (event.key === 'Escape' && player.value) closePlayer()
}

async function onFile(id, event) {
  const file = event.target?.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!isLoggedIn.value) {
    formError.value = '先看样片即可。登录后才能上传照片并出片。'
    toast.error(formError.value)
    return
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    formError.value = '请上传 jpg、png 或 webp'
    return
  }
  if (file.size > 12 * 1024 * 1024) {
    formError.value = '单张照片请小于 12MB'
    return
  }
  uploading.value = id
  formError.value = ''
  try {
    const saved = await uploadAPI.image(file)
    const path = String(saved?.path || '').replace(/^\/+/, '')
    const preview = saved?.url || (path ? `/${path}` : '')
    if (id === 'groom') {
      groomPhoto.value = path
      groomPreview.value = preview
    } else {
      bridePhoto.value = path
      bridePreview.value = preview
    }
  } catch (err) {
    formError.value = err?.message || '上传失败'
  } finally {
    uploading.value = ''
  }
}

async function loadAgent() {
  try {
    const res = await api.get('/agents/me')
    agentAccount.value = res?.account || null
  } catch {
    agentAccount.value = null
  }
}

async function loadOrders() {
  const res = await api.get('/wedding-film/orders')
  orders.value = res?.items || []
}

async function loadMeta() {
  meta.value = await api.get('/wedding-film/meta')
  if (!skillId.value) {
    const first = (meta.value?.skills || []).find((item) => item.orderable !== false && !item.too_short)
      || meta.value?.skills?.[0]
    if (first) skillId.value = first.id
  }
}

async function submit() {
  if (!isLoggedIn.value) {
    formError.value = '登录后才能出片。'
    toast.error(formError.value)
    return
  }
  if (!canSubmit.value) return
  if (orderMode.value === 'skill' && !selected.value) return
  formError.value = ''
  submitting.value = true
  const title = orderMode.value === 'custom' ? '定制剧情' : selected.value.label
  feedback.value = {
    phase: 'submitting',
    message: `已收到「${title}」，正在提交。`,
    startedAt: Date.now(),
  }
  startTick()
  toast.success('已收到，正在提交')
  await nextTick()
  feedbackEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  try {
    const order = await api.post('/wedding-film/orders', {
      order_mode: orderMode.value,
      template_id: orderMode.value === 'custom' ? 'custom' : selected.value.id,
      skill_id: orderMode.value === 'custom' ? 'custom' : selected.value.id,
      story: orderMode.value === 'custom' ? customStory.value.trim() : '',
      minutes: orderMode.value === 'custom' ? customMinutes.value : 0,
      package_span: canPreview30.value && packageSpan.value === 'preview30' ? 'preview30' : 'full',
      coupon_code: usesPreviewTier.value ? couponCode.value.trim() : '',
      quality: quality.value,
      groom_photo: groomPhoto.value,
      bride_photo: bridePhoto.value,
      groom_name: groomName.value.trim(),
      bride_name: brideName.value.trim(),
      music_mode: musicMode.value,
      music_track: musicMode.value === 'library' ? musicTrack.value : '',
      music_disclaimer_accepted: musicMode.value !== 'none' && musicDisclaimerAccepted.value,
    })
    feedback.value = {
      phase: 'working',
      message: '订单已提交，开始按样片复刻。',
      startedAt: feedback.value.startedAt,
    }
    toast.success('订单已提交，开始制作')
    await refreshBalance()
    await loadOrders()
  } catch (err) {
    const message = err?.message || '提交失败'
    feedback.value = { phase: 'error', message, startedAt: feedback.value.startedAt }
    formError.value = message
    toast.error(message)
    stopTick()
  } finally {
    submitting.value = false
  }
}

watch(orders, (list) => {
  nextTick(bindWorksObserver)
  const live = list.find((order) => order.status === 'queued' || order.status === 'running')
  if (live) {
    if (!feedback.value || feedback.value.phase === 'submitting' || feedback.value.phase === 'working') {
      feedback.value = {
        phase: 'working',
        message: feedback.value?.message || `${live.template_label}正在制作。`,
        startedAt: feedback.value?.startedAt || Date.parse(live.created_at) || Date.now(),
      }
      startTick()
    }
    return
  }
  if (feedback.value?.phase !== 'working') return
  const latest = list[0]
  if (!latest) return
  const failed = latest.status === 'failed' || latest.status === 'refunded'
  if (failed) {
    feedback.value = { phase: 'error', message: latest.error_msg || latest.status_label || '制作失败', startedAt: feedback.value.startedAt }
    toast.error(`「${latest.template_label}」没有生成成功`)
  } else {
    feedback.value = null
    toast.success(`「${latest.template_label}」已出片`)
  }
  stopTick()
})

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  try {
    const tasks = [loadMeta()]
    if (isLoggedIn.value) tasks.push(loadOrders(), refreshBalance(), loadAgent())
    await Promise.all(tasks)
  } catch (err) {
    loadError.value = err?.message || '页面加载失败'
  }
  pollTimer = window.setInterval(() => {
    if (orders.value.some((order) => order.status === 'queued' || order.status === 'running')) {
      loadOrders().catch(() => {})
    }
  }, 5000)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  worksObserver?.disconnect()
  if (pollTimer) window.clearInterval(pollTimer)
  stopTick()
})
</script>

<style>
/* 婚礼页金色强调：必须是非 scoped 的完整选择器，scoped 的 :global() 会被编译成只作用在 html 上 */
.wf-page {
  --wf-gold: #e7c27a;
  --wf-gold-strong: #f3d59a;
  --wf-gold-soft: rgba(231, 194, 122, 0.12);
  --wf-gold-line: rgba(231, 194, 122, 0.45);
  --wf-on-gold: #1c1408;
  --wf-glow: rgba(231, 194, 122, 0.10);
}
html[data-theme="light"] .wf-page {
  --wf-gold: #9a6b1f;
  --wf-gold-strong: #7d5414;
  --wf-gold-soft: rgba(154, 107, 31, 0.08);
  --wf-gold-line: rgba(154, 107, 31, 0.38);
  --wf-on-gold: #ffffff;
  --wf-glow: rgba(201, 150, 60, 0.12);
}
</style>

<style scoped>
.wf-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  -webkit-overflow-scrolling: touch;
  width: 100%;
  color: var(--text-1);
  background: var(--bg-base);
}
.wf-wrap {
  width: min(1240px, calc(100% - 40px));
  margin: 0 auto;
}
.wf-wrap--wide { width: min(1480px, calc(100% - 40px)); }

/* Hero：样片墙倾斜铺满，奇偶列反向滚动 */
.wf-hero {
  position: relative;
  flex: 0 0 auto;
  height: calc(100svh - 65px);
  min-height: 560px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-bottom: 1px solid var(--border);
  background: var(--bg-base);
}
.wf-hero::before {
  content: '';
  position: absolute;
  inset: -6px;
  z-index: 1;
  pointer-events: none;
  background:
    radial-gradient(ellipse 60% 55% at 50% 48%, color-mix(in srgb, var(--bg-base) 92%, transparent) 0%, color-mix(in srgb, var(--bg-base) 70%, transparent) 55%, color-mix(in srgb, var(--bg-base) 35%, transparent) 100%),
    linear-gradient(transparent 70%, var(--bg-base));
}
.wf-xwall {
  position: absolute;
  inset: -20% -10%;
  z-index: 0;
  perspective: 1400px;
  pointer-events: none;
}
.wf-xcols {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 18px;
  height: 100%;
  transform: rotateX(28deg) rotate(-12deg) scale(1.15);
  transform-origin: 50% 40%;
}
.wf-xcol {
  display: flex;
  flex-direction: column;
  gap: 18px;
  animation: wf-colup 60s linear infinite;
}
.wf-xcol.down {
  animation-name: wf-coldown;
  animation-duration: 72s;
}
.wf-vt {
  flex: 0 0 auto;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: 14px;
  background: #07090f;
}
.wf-vt.v { aspect-ratio: 9 / 14; }
.wf-vt img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
@keyframes wf-colup {
  to { transform: translateY(-50%); }
}
@keyframes wf-coldown {
  from { transform: translateY(-50%); }
  to { transform: none; }
}
.wf-hero-copy {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: min(640px, calc(100% - 32px));
  padding: 72px 16px 96px;
  text-align: center;
}
.wf-kicker {
  margin: 0;
  color: var(--wf-gold);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.24em;
}
.wf-hero h1 {
  margin: 0;
  color: var(--text-0);
  font-family: var(--font-display);
  font-size: clamp(32px, 4.8vw, 56px);
  font-weight: 600;
  letter-spacing: 0.03em;
  line-height: 1.15;
}
.wf-hero-copy > p:last-of-type {
  max-width: 36em;
  margin: 0;
  color: var(--text-2);
  font-size: 15px;
  line-height: 1.7;
}
.wf-hero-steps {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 8px 0 0;
  list-style: none;
}
.wf-chevron {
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
.wf-chevron span {
  width: 22px;
  height: 22px;
  margin-top: -10px;
  border-right: 2.4px solid var(--wf-gold);
  border-bottom: 2.4px solid var(--wf-gold);
  transform: rotate(45deg);
  animation: wf-chev 1.6s ease-in-out infinite;
}
.wf-chevron span:nth-child(2) { animation-delay: 0.2s; opacity: 0.7; }
.wf-chevron span:nth-child(3) { animation-delay: 0.4s; opacity: 0.45; }
@keyframes wf-chev {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 1; }
}
.wf-hero-steps li {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px 8px 8px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-0);
  color: var(--text-1);
  font-size: 13px;
}
.wf-hero-steps b {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--wf-gold-soft);
  color: var(--wf-gold);
  font-size: 12px;
}

/* Blocks */
.wf-alert {
  margin-top: 20px;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-0);
  color: var(--text-2);
  font-size: 13px;
}
.wf-alert--error { border-color: var(--error); color: var(--error); background: var(--error-bg); }
.wf-block { margin-top: 28px; }
.wf-block-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
}
.wf-block-head h2,
.wf-summary h2 {
  color: var(--text-0);
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 600;
}
.wf-block-head span { color: var(--text-3); font-size: 13px; }
.wf-muted { color: var(--text-3); font-size: 12.5px; line-height: 1.6; }
.wf-err { color: var(--error); font-size: 12.5px; line-height: 1.5; }

/* Live progress */
.wf-live {
  margin-bottom: 16px;
  padding: 16px 18px;
  border: 1px solid var(--wf-gold-line);
  border-radius: var(--radius-lg);
  background: var(--wf-gold-soft);
}
.wf-live.is-error { border-color: var(--error); background: var(--error-bg); }
.wf-live-top {
  display: flex;
  justify-content: space-between;
  color: var(--text-0);
  font-size: 15px;
}
.wf-live-top span { color: var(--wf-gold); font-variant-numeric: tabular-nums; }
.wf-live p { margin-top: 8px; color: var(--text-2); font-size: 13px; }
.wf-bar {
  height: 6px;
  margin-top: 10px;
  overflow: hidden;
  border-radius: 99px;
  background: var(--bg-3);
}
.wf-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--wf-gold), var(--wf-gold-strong));
  transition: width 0.4s linear;
}
.wf-live-shots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  list-style: none;
}
.wf-live-shots li {
  padding: 3px 9px;
  border-radius: 99px;
  background: var(--bg-0);
  color: var(--text-2);
  font-size: 12px;
}
.wf-live-shots li.is-completed { color: var(--wf-gold); }
.wf-live-shots li.is-failed { color: var(--error); }

/* My works */
.wf-works {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}
.wf-work {
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-0);
  box-shadow: var(--shadow-card);
}
.wf-work-thumb {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border: 0;
  background: var(--bg-2);
  cursor: pointer;
}
.wf-work-thumb:disabled { cursor: default; }
.wf-work-thumb img { width: 100%; height: 100%; object-fit: cover; }
.wf-work-empty { color: var(--text-3); font-size: 13px; }
.wf-status {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  font-size: 11.5px;
}
.wf-status.is-completed { background: var(--wf-gold); color: var(--wf-on-gold); }
.wf-status.is-refunded,
.wf-status.is-failed { background: rgba(210, 79, 102, 0.9); }
.wf-work-body {
  display: grid;
  gap: 4px;
  padding: 12px 14px 14px;
  color: var(--text-2);
  font-size: 12.5px;
}
.wf-work-body strong { color: var(--text-0); font-size: 15px; }
.wf-works-toggle {
  display: block;
  width: 100%;
  margin-top: 12px;
  padding: 9px 12px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
}
.wf-works-toggle:hover { border-color: var(--wf-gold-line); color: var(--wf-gold); }

/* Play badge (shared) */
.wf-play {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  transform: translate(-50%, -50%);
  opacity: 0.9;
  transition: transform 0.2s var(--ease-out), opacity 0.2s;
}
.wf-play::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 54%;
  border-style: solid;
  border-width: 8px 0 8px 13px;
  border-color: transparent transparent transparent #fff;
  transform: translate(-50%, -50%);
}

/* Studio */
.wf-studio {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 24px;
  align-items: start;
  padding-bottom: 8px;
  scroll-margin-top: 16px;
}
.wf-steps { display: grid; gap: 16px; }
.wf-step {
  padding: 20px 22px;
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  background: var(--bg-0);
  box-shadow: var(--shadow-card);
}
.wf-step-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.wf-step-head h2 {
  flex: 1;
  color: var(--text-0);
  font-size: 16px;
  font-weight: 600;
}
.wf-step-no {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--wf-gold);
  color: var(--wf-on-gold);
  font-size: 13px;
  font-weight: 700;
}
.wf-link {
  border: 0;
  background: transparent;
  color: var(--wf-gold);
  font-size: 13px;
  cursor: pointer;
}
.wf-link:hover { text-decoration: underline; }

.wf-chosen {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 18px;
}
.wf-chosen-thumb {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border: 0;
  border-radius: var(--radius-lg);
  background: var(--bg-2);
  cursor: pointer;
}
.wf-chosen-thumb img { width: 100%; height: 100%; object-fit: cover; }
.wf-chosen-copy strong { display: block; color: var(--text-0); font-size: 18px; }
.wf-chosen-copy > span { color: var(--wf-gold); font-size: 12.5px; }
.wf-chosen-copy p { margin-top: 6px; color: var(--text-2); font-size: 13px; line-height: 1.6; }
.wf-coupon { display: grid; gap: 6px; margin-top: 12px; color: var(--text-2); font-size: 13px; }
.wf-coupon input {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input, transparent);
  color: var(--text-0);
}
.wf-card-fallback {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  background: color-mix(in srgb, var(--text-0) 8%, var(--bg-base));
  color: var(--text-2);
  font-size: 13px;
}
.wf-mode, .wf-quality {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 14px;
}
.wf-mode button, .wf-quality button {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-1);
  color: var(--text-2);
  cursor: pointer;
}
.wf-mode button.on, .wf-quality button.on {
  border-color: var(--wf-gold-line);
  background: var(--wf-gold-soft);
  color: var(--text-0);
}
.wf-custom textarea {
  width: 100%;
  min-height: 120px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-input);
  color: var(--text-0);
  resize: vertical;
}
.wf-minutes {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  color: var(--text-2);
  font-size: 13px;
}
.wf-minutes input {
  width: 72px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-input);
  color: var(--text-0);
}
.wf-download { text-decoration: none; text-align: center; }
.wf-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.wf-chips span {
  padding: 3px 9px;
  border: 1px solid var(--border);
  border-radius: 99px;
  color: var(--text-2);
  font-size: 12px;
}

.wf-uploads {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.wf-upload {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-1);
}
.wf-drop {
  display: grid;
  place-items: center;
  width: 96px;
  height: 120px;
  padding: 0;
  overflow: hidden;
  border: 1.5px dashed var(--border-strong);
  border-radius: 10px;
  background: var(--bg-0);
  color: var(--text-2);
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}
.wf-drop:hover { border-color: var(--wf-gold-line); background: var(--wf-gold-soft); }
.wf-drop.filled { border-style: solid; border-color: var(--wf-gold-line); }
.wf-drop img { width: 100%; height: 100%; object-fit: cover; }
.wf-drop-copy { display: grid; justify-items: center; gap: 4px; font-size: 12px; }
.wf-drop-copy b {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--wf-gold-soft);
  color: var(--wf-gold);
  font-size: 18px;
  font-weight: 400;
}
.wf-name {
  display: grid;
  align-content: center;
  gap: 6px;
  color: var(--text-2);
  font-size: 13px;
}
.wf-name input {
  width: 100%;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-input);
  color: var(--text-0);
}
.wf-step > .wf-muted { margin-top: 10px; }

.wf-music-modes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.wf-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-1);
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}
.wf-option input { margin-top: 3px; accent-color: var(--wf-gold); }
.wf-option strong { display: block; color: var(--text-0); font-size: 14px; font-weight: 600; }
.wf-option small { color: var(--text-3); font-size: 12px; }
.wf-option.on { border-color: var(--wf-gold); background: var(--wf-gold-soft); }
.wf-option.off { opacity: 0.5; cursor: not-allowed; }

.wf-tracks { display: grid; gap: 8px; margin-top: 12px; }
.wf-track {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) minmax(200px, 280px);
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-1);
  cursor: pointer;
}
.wf-track input { accent-color: var(--wf-gold); }
.wf-track.on { border-color: var(--wf-gold); }
.wf-track-copy strong { display: block; color: var(--text-0); font-size: 13.5px; }
.wf-track-copy small { color: var(--text-3); font-size: 12px; }
.wf-track audio { width: 100%; height: 32px; }

.wf-disclaimer {
  margin-top: 14px;
  padding: 14px 16px;
  border: 1.5px solid var(--error);
  border-radius: var(--radius-lg);
  background: var(--error-bg);
}
.wf-disclaimer h3 { margin-bottom: 8px; color: var(--error); font-size: 14px; }
.wf-disclaimer ol {
  padding-left: 18px;
  color: var(--text-1);
  font-size: 12.5px;
  line-height: 1.7;
}
.wf-disclaimer-check {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin-top: 12px;
  color: var(--text-0);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.55;
  cursor: pointer;
}
.wf-disclaimer-check input { margin-top: 3px; accent-color: var(--error); }

/* Summary */
.wf-summary {
  position: sticky;
  top: 16px;
  display: grid;
  gap: 10px;
  padding: 20px;
  border: 1px solid var(--wf-gold-line);
  border-radius: var(--radius-xl);
  background: var(--bg-0);
  box-shadow: var(--shadow-panel);
}
.wf-summary dl { display: grid; gap: 8px; margin: 4px 0; }
.wf-summary dl div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}
.wf-summary dt { color: var(--text-3); }
.wf-summary dd { color: var(--text-0); text-align: right; }
.wf-summary-note {
  padding-top: 4px;
}
.wf-cost-line {
  color: var(--text-2);
  font-size: 12px;
  text-align: center;
}
.wf-submit {
  width: 100%;
  margin-top: 6px;
  padding: 12px 16px;
  border: 0;
  border-radius: var(--radius-lg);
  background: linear-gradient(135deg, var(--wf-gold-strong), var(--wf-gold));
  color: var(--wf-on-gold);
  font-size: 14.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.2s, opacity 0.2s;
}
.wf-submit:not(:disabled):hover { transform: translateY(-1px); box-shadow: 0 10px 24px var(--wf-gold-soft); }
.wf-submit:disabled {
  background: var(--bg-3);
  color: var(--text-3);
  cursor: not-allowed;
}
.wf-submit--inline { width: auto; margin: 0; padding: 10px 18px; }

/* Gallery */
.wf-gallery {
  margin-top: 40px;
  padding: 36px 0 64px;
  border-top: 1px solid var(--border);
  background: var(--bg-1);
  scroll-margin-top: 0;
}
.wf-gallery-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.wf-gallery-head h2 {
  color: var(--text-0);
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.wf-gallery-head p { margin-top: 6px; color: var(--text-3); font-size: 13px; }
.wf-gallery-head p a { color: var(--text-0); font-weight: 650; }
.wf-agent { margin: 8px auto 48px; max-width: 720px; padding: 8px 20px 12px; text-align: center; }
.wf-agent p { margin: 0; color: var(--text-3); }
.wf-agent h2 { margin: 8px 0; color: var(--text-0); font-size: 26px; font-weight: 600; }
.wf-agent a { display: inline-block; margin-top: 14px; color: var(--text-0); font-weight: 650; }
.wf-gallery-head > span { color: var(--text-3); font-size: 13px; }
.wf-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 22px 18px;
}
.wf-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.wf-card.off { opacity: 0.55; }
.wf-card-thumb {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--bg-2);
  box-shadow: var(--shadow-card);
  outline: 2px solid transparent;
  outline-offset: 2px;
  transition: outline-color 0.2s;
}
.wf-card.on .wf-card-thumb { outline-color: var(--wf-gold); }
.wf-card-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.5s var(--ease-out);
}
.wf-card:hover .wf-card-thumb img { transform: scale(1.05); }
.wf-card .wf-play { opacity: 0; }
.wf-card:hover .wf-play { opacity: 1; }
.wf-card-dur,
.wf-card-picked {
  position: absolute;
  padding: 2px 7px;
  border-radius: 5px;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.wf-card-dur { right: 8px; bottom: 8px; background: rgba(0, 0, 0, 0.62); color: #fff; }
.wf-card-picked { top: 8px; left: 8px; background: var(--wf-gold); color: var(--wf-on-gold); font-weight: 700; }
.wf-card-body { display: grid; gap: 4px; padding: 12px 2px 0; }
.wf-card-body strong { color: var(--text-0); font-size: 15px; font-weight: 600; }
.wf-card-body small {
  display: -webkit-box;
  overflow: hidden;
  color: var(--text-2);
  font-size: 12.5px;
  line-height: 1.5;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.wf-card-meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
  color: var(--text-3);
  font-size: 12px;
}
.wf-card-meta em { font-style: normal; color: var(--wf-gold); }

/* Modal player */
.wf-modal {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.78);
  backdrop-filter: blur(6px);
}
.wf-modal-panel {
  width: min(1000px, 100%);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-xl);
  background: var(--bg-0);
  box-shadow: var(--shadow-xl);
}
.wf-modal-panel video {
  display: block;
  width: 100%;
  max-height: 72vh;
  background: #000;
}
.wf-modal-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
}
.wf-modal-foot strong { display: block; color: var(--text-0); font-size: 16px; }
.wf-modal-foot span { color: var(--text-2); font-size: 12.5px; }
.wf-modal-actions { display: flex; gap: 10px; }
.wf-ghost {
  padding: 10px 16px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: transparent;
  color: var(--text-1);
  cursor: pointer;
}

@media (max-width: 1200px) {
  .wf-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 960px) {
  .wf-studio { grid-template-columns: 1fr; }
  .wf-summary { position: static; }
  .wf-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .wf-hero-steps { display: none; }
}
@media (max-width: 720px) {
  .wf-hero { height: auto; min-height: 520px; }
  .wf-xcols { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .wf-xcol:nth-child(n + 5) { display: none; }
}
@media (max-width: 640px) {
  .wf-wrap, .wf-wrap--wide { width: calc(100% - 24px); }
  .wf-chosen,
  .wf-uploads,
  .wf-music-modes { grid-template-columns: 1fr; }
  .wf-track { grid-template-columns: auto minmax(0, 1fr); }
  .wf-track audio { grid-column: 1 / -1; }
  .wf-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  .wf-xcol, .wf-chevron span { animation: none; }
}
</style>
