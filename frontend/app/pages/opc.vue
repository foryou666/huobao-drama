<template>
  <div class="opc-page">
    <section class="opc-hero">
      <img class="opc-hero-img" :src="media.hero" alt="" />
      <div class="opc-hero-shade" />
      <div class="opc-hero-copy">
        <h1>OPC一站式服务平台</h1>
        <p class="opc-lead">短剧数据风向/剧本工场/一键成片/在线审片/全球发行/接单大厅</p>
        <div class="opc-hero-actions">
          <NuxtLink to="/order-hall" class="opc-pill opc-pill-primary">接单大厅</NuxtLink>
          <NuxtLink to="/drama-rankings" class="opc-pill opc-pill-primary">短剧天眼</NuxtLink>
          <NuxtLink to="/ip-library" class="opc-pill opc-pill-primary">剧本工场</NuxtLink>
          <NuxtLink to="/distribution" class="opc-pill opc-pill-primary">全球发行</NuxtLink>
          <NuxtLink to="/review" class="opc-pill opc-pill-primary">在线审片</NuxtLink>
        </div>
      </div>
    </section>

    <section class="opc-section">
      <header class="opc-section-head">
        <h2>现在热的题材</h2>
        <p>海外五条线，国内按榜单。要看每天的数，去短剧天眼。</p>
      </header>
      <div class="opc-heat">
        <article class="opc-heat-card">
          <h3>海外</h3>
          <ul>
            <li v-for="line in overseasHeat" :key="line">{{ line }}</li>
          </ul>
        </article>
        <article class="opc-heat-card">
          <h3>国内榜单热门题材</h3>
          <p>{{ domesticHeat }}</p>
        </article>
      </div>
    </section>

    <section class="opc-section">
      <header class="opc-section-head">
        <h2>创建剧集</h2>
        <p>选小说、生视频、去发行。</p>
      </header>
      <div class="opc-posters">
        <NuxtLink v-for="item in posters" :key="item.title" :to="item.to" class="opc-poster">
          <img :src="item.image" alt="" />
          <span class="opc-poster-copy">
            <small>{{ item.tag }}</small>
            <strong>{{ item.title }}</strong>
          </span>
        </NuxtLink>
      </div>
    </section>

    <section class="opc-section">
      <header class="opc-section-head">
        <h2>一人，<span>一部剧</span></h2>
        <p>选小说，改剧本，创建剧集，审完再交出去。</p>
      </header>
      <div class="opc-lanes">
        <article v-for="lane in lanes" :key="lane.title" class="opc-lane">
          <p class="opc-lane-time">{{ lane.time }}</p>
          <h3>{{ lane.title }}</h3>
          <p>{{ lane.desc }}</p>
          <div class="opc-chips">
            <template v-for="link in lane.links" :key="link.label">
              <button v-if="link.canvas" type="button" class="opc-chip" @click="openCanvas">{{ link.label }}</button>
              <NuxtLink v-else :to="link.to" class="opc-chip">{{ link.label }}</NuxtLink>
            </template>
            <span v-if="lane.note" class="opc-lane-note">{{ lane.note }}</span>
          </div>
          <img class="opc-lane-img" :src="lane.image" alt="" />
        </article>
      </div>
    </section>

    <section class="opc-section">
      <header class="opc-section-head">
        <h2>自由画布</h2>
        <p>生图片、配音、音乐、高清、去字幕。</p>
      </header>
      <div class="opc-stage">
        <img :src="media.canvas" alt="" />
        <div class="opc-stage-panel">
          <strong>改这一镜</strong>
          <span>不用整集重做</span>
          <div class="opc-chips">
            <button type="button" class="opc-chip" @click="openCanvas">无限画布</button>
            <NuxtLink to="/images" class="opc-chip">图片生成</NuxtLink>
            <NuxtLink to="/tts/runninghub" class="opc-chip">旁白配音</NuxtLink>
            <NuxtLink to="/music" class="opc-chip">音乐</NuxtLink>
            <NuxtLink to="/video-upscale" class="opc-chip">视频高清</NuxtLink>
            <NuxtLink to="/subtitle-erase" class="opc-chip">去字幕</NuxtLink>
          </div>
        </div>
      </div>
    </section>

    <section class="opc-section">
      <header class="opc-section-head">
        <h2>选小说，接商单</h2>
        <p>书、剧本、承制、发行，都在这一层。</p>
      </header>
      <div class="opc-eco">
        <NuxtLink to="/ip-library" class="opc-eco-card">
          <img :src="media.books" alt="" />
          <div>
            <h3>剧本工场</h3>
            <p>打开就能读。看上了，再拿去改。</p>
          </div>
        </NuxtLink>
        <NuxtLink to="/script-assistant" class="opc-eco-card">
          <img :src="media.period" alt="" />
          <div>
            <h3>小说改剧本</h3>
            <p>改对白，拆场次，把分镜理清楚。</p>
          </div>
        </NuxtLink>
        <NuxtLink to="/order-hall" class="opc-eco-card">
          <img :src="media.city" alt="" />
          <div>
            <h3>接商单</h3>
            <p>看承制需求，报名、交试稿、交付。</p>
          </div>
        </NuxtLink>
        <NuxtLink to="/distribution" class="opc-eco-card">
          <img :src="media.xianxia" alt="" />
          <div>
            <h3>发行</h3>
            <p>交成片，看各平台进度，按月结。</p>
          </div>
        </NuxtLink>
      </div>
    </section>

    <section class="opc-close">
      <img :src="media.canvas" alt="" />
      <div class="opc-close-shade" />
      <div class="opc-close-copy">
        <h2>从小说开始</h2>
        <div class="opc-hero-actions">
          <NuxtLink to="/order-hall" class="opc-pill opc-pill-primary">去接单</NuxtLink>
          <NuxtLink to="/distribution" class="opc-pill opc-pill-ghost">去发行</NuxtLink>
        </div>
        <div class="opc-ledger">
          <NuxtLink to="/activity?tab=credits">积分明细</NuxtLink>
          <NuxtLink v-if="rechargeEnabled" to="/recharge">充值积分</NuxtLink>
          <NuxtLink to="/projects">项目</NuxtLink>
          <NuxtLink to="/assets">资产库</NuxtLink>
          <NuxtLink to="/drama-rankings">数据榜单</NuxtLink>
          <NuxtLink to="/distribution/withdraw">提现</NuxtLink>
          <NuxtLink to="/review">在线审片</NuxtLink>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { openInfiniteCanvasHard } from '~/utils/open-infinite-canvas.js'
import heroImg from '~/assets/opc/opc-hero.jpg'
import canvasImg from '~/assets/opc/opc-canvas.jpg'
import booksImg from '~/assets/opc/opc-books.jpg'
import periodImg from '~/assets/opc/opc-poster-period.jpg'
import cityImg from '~/assets/opc/opc-poster-city.jpg'
import xianxiaImg from '~/assets/opc/opc-poster-xianxia.jpg'

const { rechargeEnabled } = useRechargeAccess()

function openCanvas() {
  openInfiniteCanvasHard()
}

const media = {
  hero: heroImg,
  canvas: canvasImg,
  books: booksImg,
  period: periodImg,
  city: cityImg,
  xianxia: xianxiaImg,
}

const overseasHeat = [
  '血族禁恋 / 先婚后爱 / 高虐偏执',
  '狼人契约 / 废土双强 / Alpha命定',
  '假命定龙族女王 / 亡国公主 / 龙血觉醒',
  '黑帮家族复仇 / 狗眼看人低 / 西幻穿越',
  '破镜重圆 / 追妻 / 真假千金 / 萌宝',
]
const domesticHeat = '重生逆袭 / 年代励志 / 婆媳家庭 / 萌宝团宠 / 乡村致富 / 赘婿翻身 / 真假千金 / 打脸虐渣'

const posters = [
  { tag: '剧本', title: '剧本工场', to: '/ip-library', image: media.period },
  { tag: '剧集', title: '创建剧集', to: '/videos/studio', image: media.xianxia },
  { tag: '发行', title: '去发行', to: '/distribution', image: media.city },
]

const lanes = computed(() => [
  {
    time: '选剧本',
    title: '打开剧本工场',
    desc: '在剧本工场试读下单。要自己起稿，去剧本助手。',
    image: media.books,
    links: [
      { label: '剧本工场', to: '/ip-library' },
      { label: '剧本助手', to: '/script-assistant' },
    ],
  },
  {
    time: '改剧本',
    title: '小说改剧本',
    desc: '对白、场次、分镜，在这儿改。',
    image: media.period,
    links: [
      { label: '剧本助手', to: '/script-assistant' },
      { label: '图片生成', to: '/images' },
      { label: '无限画布', canvas: true },
    ],
  },
  {
    time: '做剧',
    title: '创建剧集',
    desc: '生视频，配旁白。不清楚就高清，字幕碍事就去掉。',
    image: media.xianxia,
    links: [
      { label: '生成视频', to: '/videos/studio' },
      { label: '旁白配音', to: '/tts/runninghub' },
      { label: '视频高清', to: '/video-upscale' },
      { label: '去字幕', to: '/subtitle-erase' },
    ],
  },
  {
    time: '交片',
    title: '审完再发行',
    desc: '过了审片就交成片。有承制单，去接单大厅。',
    image: media.city,
    links: [
      { label: '在线审片', to: '/review' },
      { label: '全球发行', to: '/distribution' },
      { label: '接单大厅', to: '/order-hall' },
      { label: '提现', to: '/distribution/withdraw' },
    ],
    note: '',
  },
])
</script>

<style scoped>
.opc-page {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 100%;
  overflow-y: auto;
  background: #07080c;
  color: #f5f5f5;
  color-scheme: dark;
}
/* 别的页面用 :global(html) 会把 -webkit-text-fill-color 漏到整站。
   站内跳转后这段样式还在，刷新才消失。这里按各元素自己的 color 重锁。 */
.opc-page,
.opc-page * {
  -webkit-text-fill-color: currentcolor;
}
.opc-page h1,
.opc-page h2,
.opc-page h3 {
  color: #f5f5f5;
}
.opc-hero {
  position: relative;
  min-height: 78vh;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
}
.opc-hero-img,
.opc-close img,
.opc-stage > img,
.opc-poster img,
.opc-lane-img,
.opc-eco-card img {
  display: block;
  width: 100%;
  object-fit: cover;
}
.opc-hero-img {
  position: absolute;
  inset: 0;
  height: 100%;
}
.opc-hero-shade,
.opc-close-shade {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(7, 8, 12, 0.15) 0%, rgba(7, 8, 12, 0.2) 42%, rgba(7, 8, 12, 0.92) 100%);
}
.opc-hero-copy,
.opc-close-copy {
  position: relative;
  z-index: 1;
  width: min(920px, calc(100% - 48px));
  margin: 0 auto 64px;
  text-align: center;
}
.opc-hero h1,
.opc-close h2 {
  margin: 0;
  font-size: clamp(40px, 5.2vw, 72px);
  line-height: 1.12;
  font-weight: 650;
  letter-spacing: -0.03em;
}
.opc-lead,
.opc-section-head p,
.opc-lane p,
.opc-eco-card p,
.opc-stage-panel span {
  color: rgba(255, 255, 255, 0.68);
}
.opc-lead {
  margin: 14px auto 0;
  max-width: 100%;
  font-size: 16px;
  line-height: 1.7;
}
.opc-hero-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
}
.opc-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 148px;
  height: 48px;
  padding: 0 22px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 650;
  text-decoration: none;
}
.opc-pill-primary {
  background: #2f7cf6;
  color: #fff;
}
.opc-pill-ghost {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  backdrop-filter: blur(10px);
}
.opc-section {
  width: min(1180px, calc(100% - 48px));
  margin: 0 auto;
  padding: 72px 0 12px;
}
.opc-section-head {
  text-align: center;
  margin-bottom: 28px;
}
.opc-section-head h2,
.opc-close h2 {
  margin: 0;
  font-size: clamp(32px, 4vw, 52px);
  font-weight: 650;
  letter-spacing: -0.03em;
}
.opc-section-head h2 span {
  color: #3b82f6;
}
.opc-section-head p {
  margin: 12px auto 0;
  max-width: 560px;
  font-size: 15px;
  line-height: 1.7;
}
.opc-heat {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr;
  gap: 14px;
}
.opc-heat-card {
  padding: 22px 22px 18px;
  border-radius: 22px;
  background: #121318;
}
.opc-heat-card h3 {
  margin: 0 0 14px;
  font-size: 18px;
}
.opc-heat-card ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.opc-heat-card li,
.opc-heat-card p {
  margin: 0;
  padding: 12px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 15px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.86);
}
.opc-heat-card li:first-child {
  border-top: 0;
  padding-top: 0;
}
.opc-posters {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.opc-poster {
  position: relative;
  display: block;
  aspect-ratio: 3 / 4;
  border-radius: 18px;
  overflow: hidden;
  text-decoration: none;
  color: #fff;
}
.opc-poster img {
  height: 100%;
  transition: transform 0.35s ease;
}
.opc-poster:hover img {
  transform: scale(1.04);
}
.opc-poster-copy {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 48px 16px 16px;
  background: linear-gradient(180deg, transparent, rgba(0, 0, 0, 0.82));
}
.opc-poster-copy small {
  font-size: 12px;
  letter-spacing: 0.08em;
  color: rgba(255, 255, 255, 0.72);
}
.opc-poster-copy strong {
  font-size: 20px;
  font-weight: 650;
}
.opc-lanes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.opc-lane {
  position: relative;
  min-height: 460px;
  padding: 22px 18px 150px;
  border-radius: 22px;
  overflow: hidden;
  background: #121318;
}
.opc-lane-time {
  margin: 0;
  font-size: 34px;
  font-weight: 650;
  letter-spacing: -0.04em;
}
.opc-lane h3 {
  margin: 8px 0 0;
  font-size: 22px;
}
.opc-lane p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
}
.opc-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}
.opc-chip {
  display: inline-flex;
  align-items: center;
  height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.opc-chip:hover,
.opc-pill:hover,
.opc-poster:hover,
.opc-eco-card:hover {
  filter: brightness(1.08);
}
.opc-lane-note {
  align-self: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.55);
}
.opc-lane-img {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 14px;
  height: 128px;
  border-radius: 14px;
}
.opc-stage {
  position: relative;
  border-radius: 24px;
  overflow: hidden;
  min-height: 460px;
  background: #101114;
}
.opc-stage > img {
  height: 520px;
}
.opc-stage-panel {
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: 20px;
  padding: 16px;
  border-radius: 18px;
  background: rgba(12, 13, 16, 0.78);
  backdrop-filter: blur(12px);
}
.opc-stage-panel strong {
  display: block;
  font-size: 16px;
}
.opc-stage-panel span {
  display: block;
  margin-top: 4px;
  font-size: 13px;
}
.opc-eco {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.opc-eco-card {
  display: grid;
  grid-template-columns: 148px minmax(0, 1fr);
  gap: 16px;
  align-items: center;
  min-height: 168px;
  padding: 14px;
  border-radius: 22px;
  text-decoration: none;
  color: inherit;
  background:
    radial-gradient(circle, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 14px 14px,
    #121318;
}
.opc-eco-card img {
  height: 140px;
  border-radius: 14px;
}
.opc-eco-card h3 {
  margin: 0;
  font-size: 24px;
}
.opc-eco-card p {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.6;
}
.opc-close {
  position: relative;
  min-height: 420px;
  margin-top: 72px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
}
.opc-close img {
  position: absolute;
  inset: 0;
  height: 100%;
}
.opc-close-copy {
  margin-bottom: 48px;
}
.opc-ledger {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin-top: 22px;
}
.opc-ledger a {
  color: rgba(255, 255, 255, 0.72);
  font-size: 13px;
  text-decoration: none;
}
.opc-ledger a:hover {
  color: #fff;
}
@media (max-width: 1100px) {
  .opc-lanes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .opc-hero {
    min-height: 70vh;
  }
  .opc-section {
    width: calc(100% - 28px);
    padding-top: 48px;
  }
  .opc-posters,
  .opc-lanes,
  .opc-eco,
  .opc-eco-card,
  .opc-heat {
    grid-template-columns: 1fr;
  }
  .opc-lane {
    min-height: 380px;
  }
}
</style>
