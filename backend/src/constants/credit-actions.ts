import { isChengmengProvider, CHENGMENG_VIDEO_MODELS, CHENGMENG_MODEL_70_CREDIT_COST, CHENGMENG_CHANNEL1_480P_YUAN_PER_SECOND, chengmengModelCreditAction } from './chengmeng.js'
import { SEEDANCE_MODELS, seedanceDurationBounds } from './seedance.js'
import { isGrokVideoModel, GROK_VIDEO_MODELS, GROK_VIDEO_CREDIT_COST, resolveGrokBillingSeconds } from './geeknow-grok.js'
import { isJimengVideoModel, JIMENG_CREDITS_PER_SECOND, JIMENG_SEEDANCE_2_0_CREDIT_COST, JIMENG_SEEDANCE_2_0_FAST_CREDIT_COST, JIMENG_SEEDANCE_2_0_FAST_LIST_CREDIT_COST, JIMENG_SEEDANCE_2_0_FAST_DISCOUNT_MULTIPLIER, JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST, JIMENG_SEEDANCE_2_5_CREDIT_COST, JIMENG_SEEDANCE_2_5_480P_CREDIT_COST, JIMENG_SEEDANCE_2_5_720P_CREDIT_COST, JIMENG_SEEDANCE_2_5_1080P_CREDIT_COST, JIMENG_SEEDANCE_2_5_FLASH_CREDIT_COST, JIMENG_SEEDANCE_2_5_FLASH_480P_CREDIT_COST, JIMENG_SEEDANCE_2_5_FLASH_720P_CREDIT_COST, SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER, resolveJimengBillingSeconds, resolveJimengVideoCreditAction } from './jimeng-web.js'
import {
  isXyqPerSecondBilling,
  isXyqVideoModel,
  XYQ_FAST_VIP_CREDIT_COST,
  XYQ_MINI_CREDIT_COST,
  XYQ_MINI_TRIAL_CREDIT_COST,
  XYQ_SEEDANCE_2_5_CREDITS_PER_SECOND,
  XYQ_SEEDANCE_2_5_FLASH_CREDITS_PER_SECOND,
  XYQ_VIP_CREDIT_COST,
  normalizeXyqDuration,
  resolveXyqVideoCreditAction,
} from './xyq-web.js'
import {
  isCozeVideoModel,
  COZE_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND,
  COZE_SEEDANCE_2_0_CREDITS_PER_SECOND,
  normalizeCozeDuration,
  resolveCozeVideoCreditAction,
} from './coze-web.js'
import {
  isFunshionVideoModel,
  FUNSHION_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND,
  FUNSHION_SEEDANCE_2_0_CREDITS_PER_SECOND,
  FUNSHION_SEEDANCE_2_5_CREDITS_PER_SECOND,
  FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND,
  normalizeFunshionDuration,
  resolveFunshionVideoCreditAction,
} from './funshion-web.js'
import {
  isXingyuemengVideoModel,
  XINGYUEMENG_DURATION_BOUNDS,
  XINGYUEMENG_SEEDANCE_2_5_CREDITS_PER_SECOND,
  XINGYUEMENG_SEEDANCE_2_0_MINI_CREDITS_PER_SECOND,
  XINGYUEMENG_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND,
  XINGYUEMENG_SEEDANCE_2_0_PRO_CREDITS_PER_SECOND,
  XINGYUEMENG_VIDEO_MODELS,
  normalizeXingyuemengDuration,
  normalizeXingyuemengResolution,
  resolveXingyuemengUserCreditCost,
  resolveXingyuemengVideoCreditAction,
} from './xingyuemeng-web.js'
import { isDoubaoTrainingVideoModel } from './doubao-training.js'
import { isAistarslabProvider, AISTARSLAB_DEFAULT_CREDIT_COST, AISTARSLAB_REFERENCE_VIDEO_MULTIPLIER } from './aistarslab.js'
import {
  AIGCCC_MINI_CREDIT_COST,
  AIGCCC_PRO_CREDIT_COST,
  aigcccModeCreditAction,
  isAigcccProvider,
  isAigcccVideoModel,
  normalizeAigcccDuration,
  normalizeAigcccMode,
} from './aigccc.js'
import {
  SPARK_HUB_SEEDANCE_2_0_CREDIT_REF,
  SPARK_HUB_SEEDANCE_2_0_FAST_CREDIT_REF,
  SPARK_HUB_SEEDANCE_2_0_MINI_CREDIT_REF,
  SPARK_HUB_SEEDANCE_2_5_CREDIT_REF,
  isSparkHubProvider,
  isSparkHubVideoModel,
  normalizeSparkHubDuration,
  sparkHubVideoCreditAction,
} from './spark-hub.js'
import { SPECIAL_OFFER_CREDIT_PLACEHOLDER } from './special-offer-channel.js'
import {
  BLOBDRAW_MM25_900_CREDIT_REF,
  BLOBDRAW_MM25_301010_CREDIT_REF,
  BLOBDRAW_HSS20_933_CREDIT_REF,
  BLOBDRAW_SD25_TJA_A_CREDIT_REF,
  BLOBDRAW_HAPPY_HORSE_VT_CREDIT_REF,
  BLOBDRAW_HAPPY_HORSE_PRIME_VT_CREDIT_REF,
  BLOBDRAW_WAN30_VT_CREDIT_REF,
  BLOBDRAW_SD25_TW_A_CREDIT_REF,
  BLOBDRAW_SD25_AP_A_CREDIT_REF,
  BLOBDRAW_SD25_BO_A_CREDIT_REF,
  BLOBDRAW_DD25_3010_CREDIT_REF,
  BLOBDRAW_MINIMAX_H3_CREDIT_REF,
  BLOBDRAW_WAN30_CREDIT_REF,
  BLOBDRAW_HSS25_301010_CREDIT_REF,
  BLOBDRAW_MW25_CREDIT_REF,
  BLOBDRAW_MJ25_CREDIT_REF,
  BLOBDRAW_PP25_CREDIT_REF,
  BLOBDRAW_SD25_10_CREDIT_REF,
  BLOBDRAW_SD25_30_CREDIT_REF,
  BLOBDRAW_WW25_CREDIT_REF,
  blobdrawVideoCreditAction,
  isBlobdrawProvider,
  isBlobdrawVideoModel,
  normalizeBlobdrawDuration,
} from './blobdraw.js'
import {
  COMFY_H3_CREDIT_COST,
  comfyH3VideoCreditAction,
  isComfyH3Provider,
  isComfyH3VideoModel,
  normalizeComfyH3Duration,
} from './comfy-h3.js'

/** 积分操作键 — 管理员可在设置中调整单价 */
export const CREDIT_ACTIONS = {
  AGENT_RUN: 'agent.run',
  ASSISTANT_CHAT: 'assistant.chat',
  SCRIPT_ASSISTANT_CHAT: 'script_assistant.chat',
  IMAGE_GENERATE: 'image.generate',
  IMAGE_GENERATE_NANO_BANANA_2: 'image.generate.nano_banana_2',
  IMAGE_GENERATE_APIMART: 'image.generate.apimart',
  IMAGE_GENERATE_APIMART_1K: 'image.generate.apimart.1k',
  IMAGE_GENERATE_APIMART_2K: 'image.generate.apimart.2k',
  /** 灵鹿 GPT Image 2.6 Sunburst 特价 · 本站 Image 2.6 Sunburst · 1K */
  IMAGE_GENERATE_LINGLU_IMAGE25: 'image.generate.linglu.image25',
  IMAGE_GENERATE_LINGLU_IMAGE25_2K: 'image.generate.linglu.image25.2k',
  IMAGE_GENERATE_LINGLU_IMAGE25_4K: 'image.generate.linglu.image25.4k',
  /** 通道4 即梦 Seedream 5.5 · 本站 seedream-5.5 */
  IMAGE_GENERATE_SEEDREAM_55: 'image.generate.seedream55',
  IMAGE_GENERATE_DREAM50_PRO_1K: 'image.generate.dream50_pro.1k',
  IMAGE_GENERATE_DREAM50_PRO_2K: 'image.generate.dream50_pro.2k',
  IMAGE_GENERATE_DREAM50_PRO_4K: 'image.generate.dream50_pro.4k',
  /** 项目 AI 封面（一口价，不跟图片工作台模型价） */
  DRAMA_COVER_GENERATE: 'drama.cover.generate',
  CHARACTER_IMAGE: 'character.image',
  CHARACTER_TRANSFORM: 'character.image.transform',
  CHARACTER_OUTFIT: 'character.image.outfit',
  CHARACTER_VOICE_SAMPLE: 'character.voice_sample',
  SCENE_IMAGE: 'scene.image',
  STORYBOARD_TTS: 'storyboard.tts',
  /** 旁白配音：按音频秒数 × 0.3 元等值积分，不对用户展示单价 */
  TTS_GENERATE: 'tts.generate',
  VIDEO_GENERATE: 'video.generate',
  VIDEO_GENERATE_SEEDANCE_2_0: 'video.generate.seedance2',
  VIDEO_GENERATE_SEEDANCE_2_0_FAST: 'video.generate.seedance2_fast',
  /** 通道2 Seedance 2.0 Mini（与通道9 同价矩阵） */
  VIDEO_GENERATE_SEEDANCE_2_0_MINI: 'video.generate.seedance2_mini',
  /** 通道2 Fast 超分（720p；历史项，实际扣费已并入 Fast 时长×分辨率一口价） */
  VIDEO_GENERATE_SEEDANCE_2_0_FAST_HD: 'video.generate.seedance2_fast_hd',
  /** 通道2 官方 Seedance 2.5 */
  VIDEO_GENERATE_SEEDANCE_2_5: 'video.generate.seedance25',
  VIDEO_GENERATE_CHENGMENT: 'video.generate.chengmeng',
  VIDEO_GENERATE_CHENGMENG_SEEDANCE_2_0: 'video.generate.chengmeng_seedance2',
  VIDEO_GENERATE_GROK_1_5_PRO: 'video.generate.grok.1_5_pro',
  VIDEO_GENERATE_GROK_1_5_MAX: 'video.generate.grok.1_5_max',
  VIDEO_GENERATE_GROK_3_PRO: 'video.generate.grok.3_pro',
  VIDEO_GENERATE_GROK_3_MAX: 'video.generate.grok.3_max',
  VIDEO_GENERATE_JIMENG: 'video.generate.jimeng',
  VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST: 'video.generate.jimeng.seedance2_fast',
  VIDEO_GENERATE_JIMENG_SEEDANCE_2_0: 'video.generate.jimeng.seedance2',
  VIDEO_GENERATE_JIMENG_SEEDANCE_2_5: 'video.generate.jimeng.seedance25',
  VIDEO_GENERATE_JIMENG_SEEDANCE_2_5_FLASH: 'video.generate.jimeng.seedance25_flash',
  VIDEO_GENERATE_XYQ_MINI_TRIAL: 'video.generate.xyq.mini_trial',
  VIDEO_GENERATE_XYQ_MINI: 'video.generate.xyq.mini',
  VIDEO_GENERATE_XYQ_SEEDANCE_2_0_FAST: 'video.generate.xyq.seedance2_fast',
  VIDEO_GENERATE_XYQ_SEEDANCE_2_0: 'video.generate.xyq.seedance2',
  VIDEO_GENERATE_XYQ_SEEDANCE_2_5: 'video.generate.xyq.seedance25',
  VIDEO_GENERATE_XYQ_SEEDANCE_2_5_FLASH: 'video.generate.xyq.seedance25_flash',
  VIDEO_GENERATE_COZE_SEEDANCE_2_0_FAST: 'video.generate.coze.seedance2_fast',
  VIDEO_GENERATE_COZE_SEEDANCE_2_0: 'video.generate.coze.seedance2',
  VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST: 'video.generate.funshion.seedance2_fast',
  VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0: 'video.generate.funshion.seedance2',
  VIDEO_GENERATE_FUNSHION_SEEDANCE_2_5: 'video.generate.funshion.seedance2_5',
  VIDEO_GENERATE_FUNSHION_SEEDANCE_2_5_PUHUI: 'video.generate.funshion.seedance2_5_puhui',
  VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_5: 'video.generate.xingyuemeng.seedance2_5',
  VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_MINI: 'video.generate.xingyuemeng.seedance2_mini',
  VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_FAST: 'video.generate.xingyuemeng.seedance2_fast',
  VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_PRO: 'video.generate.xingyuemeng.seedance2_pro',
  VIDEO_GENERATE_DOUBAO_TRAINING: 'video.generate.doubao_training',
  VIDEO_GENERATE_AISTARSLAB: 'video.generate.aistarslab',
  VIDEO_GENERATE_AIGCCC_MINI: 'video.generate.aigccc.mini',
  VIDEO_GENERATE_AIGCCC_PRO: 'video.generate.aigccc.pro',
  VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_5: 'video.generate.spark_hub.seedance2_5',
  VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_MINI: 'video.generate.spark_hub.seedance2_mini',
  VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_FAST: 'video.generate.spark_hub.seedance2_fast',
  VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0: 'video.generate.spark_hub.seedance2',
  /** 特价通道（复用通道10 上游，统一 0.19 元/秒 = 19 积分/秒） */
  VIDEO_GENERATE_SPECIAL: 'video.generate.special',
  /** 特价通道2：通道11 上游，按成本加价，实际扣费以提交时 flatCost 为准 */
  VIDEO_GENERATE_SPECIAL2: 'video.generate.special2',
  /** HappyWan 限时特价：灵鹿 discount，上游 ×1.2，按秒；实际扣费以提交时 flatCost 为准 */
  VIDEO_GENERATE_HAPPYWAN: 'video.generate.happywan',
  VIDEO_GENERATE_BLOBDRAW_SD25_TJA_A: 'video.generate.blobdraw.sd25_tja_a',
  VIDEO_GENERATE_BLOBDRAW_HAPPY_HORSE_VT: 'video.generate.blobdraw.happy_horse_vt',
  VIDEO_GENERATE_BLOBDRAW_HAPPY_HORSE_PRIME_VT: 'video.generate.blobdraw.happy_horse_prime_vt',
  VIDEO_GENERATE_BLOBDRAW_WAN30_VT: 'video.generate.blobdraw.wan30_vt',
  VIDEO_GENERATE_BLOBDRAW_SD25_TW_A: 'video.generate.blobdraw.sd25_tw_a',
  VIDEO_GENERATE_BLOBDRAW_SD25_AP_A: 'video.generate.blobdraw.sd25_ap_a',
  VIDEO_GENERATE_BLOBDRAW_SD25_BO_A: 'video.generate.blobdraw.sd25_bo_a',
  VIDEO_GENERATE_BLOBDRAW_DD25_3010: 'video.generate.blobdraw.dd25_3010',
  VIDEO_GENERATE_BLOBDRAW_MINIMAX_H3: 'video.generate.blobdraw.minimax_h3',
  VIDEO_GENERATE_BLOBDRAW_WAN30: 'video.generate.blobdraw.wan30',
  VIDEO_GENERATE_BLOBDRAW_MM25_900: 'video.generate.blobdraw.mm25_900',
  VIDEO_GENERATE_BLOBDRAW_MM25_301010: 'video.generate.blobdraw.mm25_301010',
  VIDEO_GENERATE_BLOBDRAW_HSS20_933: 'video.generate.blobdraw.hss20_933',
  VIDEO_GENERATE_BLOBDRAW_HSS25_301010: 'video.generate.blobdraw.hss25_301010',
  VIDEO_GENERATE_BLOBDRAW_MW25_3010: 'video.generate.blobdraw.mw25_3010',
  VIDEO_GENERATE_BLOBDRAW_PP25_900: 'video.generate.blobdraw.pp25_900',
  VIDEO_GENERATE_BLOBDRAW_MJ25_900: 'video.generate.blobdraw.mj25_900',
  VIDEO_GENERATE_BLOBDRAW_WW25_301010: 'video.generate.blobdraw.ww25_301010',
  VIDEO_GENERATE_BLOBDRAW_SD25_10: 'video.generate.blobdraw.sd25_10',
  VIDEO_GENERATE_BLOBDRAW_SD25_30: 'video.generate.blobdraw.sd25_30',
  VIDEO_GENERATE_COMFY_H3_HAILUO3: 'video.generate.comfy_h3.hailuo3',
  GRID_GENERATE: 'grid.generate',
  GRID_PROMPT: 'grid.prompt',
  PORTRAIT_SYNC: 'portrait.sync',
  STORYBOARD_BLOCKING: 'storyboard.blocking',
  MUSIC_GENERATE_SUNO: 'music.generate.suno',
  VIDEO_UPSCALE_SEEDVR2: 'video.upscale.seedvr2',
  VIDEO_UPSCALE_FUNSHION_2K: 'video.upscale.funshion.2k',
  VIDEO_UPSCALE_VOLC_ENHANCE: 'video.upscale.volc.enhance',
  SUBTITLE_ERASE: 'subtitle.erase',
  /** 婚礼微电影 · 三生三世（一口价，旧版；未开放时不会扣） */
  WEDDING_FILM_THREE: 'wedding_film.three_lives',
  /** 婚礼微电影 · 六生六世（一口价，旧版；未开放时不会扣） */
  WEDDING_FILM_SIX: 'wedding_film.six_lives',
  /** 婚礼微电影 · 按成片时长一口价 */
  WEDDING_FILM_SKILL: 'wedding_film.skill',
  /** 企业微短剧 · 与婚礼微电影同一套时长一口价 */
  ENTERPRISE_PROMO: 'enterprise_promo.package',
  /** 视频复刻（一键复刻）；对外流水只显示「视频复刻」，不暴露通道/模型 */
  VIRAL_REMAKE: 'viral_remake.generate',
  /** 剧本工场 · 初级（498 元等值） */
  SCRIPT_WORKSHOP_JUNIOR: 'script_workshop.junior',
  /** 剧本工场 · 中级（998 元等值） */
  SCRIPT_WORKSHOP_MIDDLE: 'script_workshop.middle',
  /** 剧本工场 · 高级（1998 元等值） */
  SCRIPT_WORKSHOP_SENIOR: 'script_workshop.senior',
} as const

export type CreditAction = typeof CREDIT_ACTIONS[keyof typeof CREDIT_ACTIONS]

export interface CreditActionDef {
  action: CreditAction
  label: string
  defaultCost: number
  description: string
}

/** 充值换算：1 元 = 100 积分（2026-10-13 由 1:10 恢复） */
export const CREDITS_PER_YUAN = 100

/** 用户视频类消耗最低积分（每次生成；培训通道除外） */
export const MIN_USER_VIDEO_CREDIT_COST = 750

/**
 * 通道1 / 通道3 用户定价：本站 = 上游 + 2 元（再换算为积分）
 */
export const VIDEO_UPSTREAM_MARKUP_YUAN = 2
/** @deprecated 已取消「≤5.5元固定750」档，统一上游+2元 */
export const VIDEO_UPSTREAM_YUAN_PRICE_THRESHOLD = 5.5

/** 由上游成本（元）计算本站用户积分价：上游 + 2 元 */
export function computeUserCreditsFromUpstreamYuan(upstreamYuan?: number | null): number {
  const yuan = Number(upstreamYuan)
  if (!Number.isFinite(yuan) || yuan <= 0) return MIN_USER_VIDEO_CREDIT_COST
  return Math.max(1, Math.round((yuan + VIDEO_UPSTREAM_MARKUP_YUAN) * CREDITS_PER_YUAN))
}

/** 由上游成本（积分，口径与本站 CREDITS_PER_YUAN 一致）计算本站用户积分价 */
export function computeUserCreditsFromUpstreamCredits(upstreamCredits?: number | null): number {
  const credits = Number(upstreamCredits)
  if (!Number.isFinite(credits) || credits <= 0) return MIN_USER_VIDEO_CREDIT_COST
  return computeUserCreditsFromUpstreamYuan(credits / CREDITS_PER_YUAN)
}

export function isVideoCreditAction(action?: string | null): boolean {
  const key = String(action || '').trim()
  if (!key) return false
  if (key === CREDIT_ACTIONS.VIDEO_GENERATE_DOUBAO_TRAINING) return false
  return key === CREDIT_ACTIONS.VIDEO_GENERATE || key.startsWith('video.generate.')
}

export function applyMinUserVideoCreditCost(cost: number, action?: string | null): number {
  if (!isVideoCreditAction(action)) return cost
  if (cost <= 0) return cost
  const key = String(action || '')
  // S通道5 / S通道7 / 通道1 / 通道3 / 通道4 / 通道6 / 通道2：单独定价，允许低于全局保底
  // 通道2 / 通道4 / S通道5·S 2.5 / S通道7 为按秒计费（单价可远低于保底）
  if (
    key.startsWith('video.generate.xyq.')
    || key.startsWith('video.generate.coze.')
    || key.startsWith('video.generate.funshion.')
    || key.startsWith('video.generate.xingyuemeng.')
    || key.startsWith('video.generate.chengmeng')
    || key.startsWith('video.generate.aistarslab')
    || key.startsWith('video.generate.jimeng')
    || key.startsWith('video.generate.aigccc')
    || key.startsWith('video.generate.spark_hub')
    || key.startsWith('video.generate.blobdraw')
    || key.startsWith('video.generate.comfy_h3')
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL2
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_HAPPYWAN
    || key === CREDIT_ACTIONS.VIDEO_GENERATE
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_MINI
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST_HD
    || key === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5
    || key === CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2
    || key === CREDIT_ACTIONS.VIDEO_UPSCALE_FUNSHION_2K
    || key === CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE
  ) {
    return Math.floor(cost)
  }
  return Math.max(MIN_USER_VIDEO_CREDIT_COST, Math.floor(cost))
}

/** MiniMax 配乐：按次计费（上游约 1 元/次 → 本站 200 积分；管理员可在积分设置调整） */
export const SUNO_MUSIC_CREDIT_COST = 200

/** 图片平台单价（gpt-image-2 等）：0.15 元 = 15 积分 */
export const IMAGE_CREDIT_COST = 15

/** 项目 AI 封面：按次一口价 980 积分（9.8 元） */
export const DRAMA_COVER_CREDIT_COST = 980

/** 启灵泽 nano-banana-2：本站 0.15 元/张 */
export const NANO_BANANA_2_MODEL = 'nano-banana-2'
export const NANO_BANANA_2_CREDIT_COST = 15

/** APIMart 图片通道（Image 2 / gpt-image-2） */
export const APIMART_IMAGE_PROVIDER = 'apimart'
/** @deprecated 兼容旧统一定价；工作台按 1k/2k 分项计费 */
export const APIMART_IMAGE_CREDIT_COST = 15
export const APIMART_IMAGE_1K_CREDIT_COST = 15
export const APIMART_IMAGE_2K_CREDIT_COST = 15

/** 灵鹿 Image 2.6 Sunburst 特价：1K=28 / 2K=38 / 4K=48 */
export const LINGLU_IMAGE25_CREDIT_COST = 28
export const LINGLU_IMAGE25_CREDIT_COST_2K = 38
export const LINGLU_IMAGE25_CREDIT_COST_4K = 48

/** Seedream 5.5（通道4 即梦）：18 积分/张 */
export const SEEDREAM_55_IMAGE_CREDIT_COST = 18

/** dream5.0 pro（即梦通道4 Seedream 5.0 Pro）：本站统一 0.15 元/张 */
export const DREAM50_PRO_IMAGE_1K_CREDIT_COST = 15
export const DREAM50_PRO_IMAGE_2K_CREDIT_COST = 15
export const DREAM50_PRO_IMAGE_4K_CREDIT_COST = 15

export function isNanoBanana2Model(model?: string | null): boolean {
  return String(model || '').trim().toLowerCase() === NANO_BANANA_2_MODEL
}

export function isDream50ProImageModel(model?: string | null): boolean {
  const id = String(model || '').trim().toLowerCase()
  return id === 'dream5.0-pro' || id === 'dream5.0 pro' || id === 'dreamina-seedream-5.0-pro'
}

export function isSeedream55ImageModel(model?: string | null): boolean {
  const id = String(model || '').trim().toLowerCase()
  return id === 'seedream-5.5' || id === 'seedream 5.5' || id === 'seedream5.5' || id === 'dreamina-seedream-5.5'
}

export function isApimartImageProvider(provider?: string | null): boolean {
  return String(provider || '').trim().toLowerCase() === APIMART_IMAGE_PROVIDER
}

export function isGptImage2Model(model?: string | null): boolean {
  const id = String(model || '').trim()
  // 勿把 image2.5 / image2.6 误判成 Image 2
  if (/^image2\.[56]$/i.test(id)) return false
  return /gpt-image-2(?!\.[56])|^image-2$/i.test(id)
}

export function isLingluImage25Model(model?: string | null): boolean {
  const id = String(model || '').trim().toLowerCase()
  return id === 'image-2.6-sunburst'
    || id === 'image2.5'
    || id === 'image2.6'
    || id === 'gpt-image-2.6-sunburst'
    || id === 'gpt-image-2.6-flare'
    || id === 'gpt-image-2.5-flare'
    || id === 'gpt-image-2.5-sunburst'
}

export function resolveLingluImage25CreditAction(resolution?: string | null): CreditAction {
  const res = String(resolution || '').trim().toLowerCase()
  if (res === '4k') return CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25_4K
  if (res === '2k') return CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25_2K
  return CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25
}

/** 按图片通道 / 模型 / 分辨率选择扣费项 */
export function resolveImageCreditAction(
  model?: string | null,
  fallback: CreditAction = CREDIT_ACTIONS.IMAGE_GENERATE,
  provider?: string | null,
  resolution?: string | null,
): CreditAction {
  if (isNanoBanana2Model(model)) return CREDIT_ACTIONS.IMAGE_GENERATE_NANO_BANANA_2
  if (isLingluImage25Model(model) || String(provider || '').toLowerCase() === 'linglu') {
    return resolveLingluImage25CreditAction(resolution)
  }
  if (isSeedream55ImageModel(model)) {
    return CREDIT_ACTIONS.IMAGE_GENERATE_SEEDREAM_55
  }
  if (isDream50ProImageModel(model) || String(provider || '').toLowerCase() === 'jimeng_web') {
    const res = String(resolution || '').trim().toLowerCase()
    if (res === '4k') return CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_4K
    if (res === '1k') return CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_1K
    return CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_2K
  }
  if (isApimartImageProvider(provider) || isGptImage2Model(model)) {
    const res = String(resolution || '').trim().toLowerCase()
    if (res === '2k') return CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K
    if (res === '1k') return CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K
    return CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K
  }
  return fallback
}

/** 视频按秒计费：1 元/秒；每次生成固定按 15 秒扣费（火山等默认通道） */
export const VIDEO_CREDITS_PER_SECOND = CREDITS_PER_YUAN
export const VIDEO_BILLING_SECONDS = 15

/**
 * 通道2 管理端参考价（对齐通道9 · 5s·480p 一口价，非按秒单价）。
 * 实际扣费走 resolveOfficialChannel2UserCreditCost（时长×分辨率矩阵）。
 */
export const OFFICIAL_SEEDANCE_MINI_CREDITS_PER_SECOND = XINGYUEMENG_SEEDANCE_2_0_MINI_CREDITS_PER_SECOND
export const OFFICIAL_SEEDANCE_FAST_CREDITS_PER_SECOND = XINGYUEMENG_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND
/** @deprecated Fast 720p 已并入矩阵；保留兼容旧迁移 */
export const OFFICIAL_SEEDANCE_FAST_HD_CREDITS_PER_SECOND = 490
export const OFFICIAL_SEEDANCE_2_0_CREDITS_PER_SECOND = XINGYUEMENG_SEEDANCE_2_0_PRO_CREDITS_PER_SECOND
export const OFFICIAL_SEEDANCE_2_5_CREDITS_PER_SECOND = XINGYUEMENG_SEEDANCE_2_5_CREDITS_PER_SECOND

/** 通道2 模型 → 通道9 同档价表（Pro ↔ 官方 2.0 标准版） */
export function mapOfficialChannel2ToXingyuemengModel(model?: string | null): string {
  const id = String(model || '').trim()
  if (id === SEEDANCE_MODELS.V2_0_MINI) return XINGYUEMENG_VIDEO_MODELS.SEEDANCE_2_0_MINI
  if (id === SEEDANCE_MODELS.V2_0_FAST) return XINGYUEMENG_VIDEO_MODELS.SEEDANCE_2_0_FAST
  if (id === SEEDANCE_MODELS.V2_0) return XINGYUEMENG_VIDEO_MODELS.SEEDANCE_2_0_PRO
  if (id === SEEDANCE_MODELS.V2_5) return XINGYUEMENG_VIDEO_MODELS.SEEDANCE_2_5
  return XINGYUEMENG_VIDEO_MODELS.SEEDANCE_2_0_FAST
}

/** 通道2 用户扣费：与通道9 同矩阵；2.5 超过 15s 时按末档增量外推至 30s */
export function resolveOfficialChannel2UserCreditCost(
  model?: string | null,
  duration?: number | null,
  resolution?: string | null,
): number {
  const id = String(model || SEEDANCE_MODELS.V2_0_FAST).trim()
  const xyModel = mapOfficialChannel2ToXingyuemengModel(id)
  const sec = resolveVideoBillingSeconds(duration, id)
  const res = normalizeXingyuemengResolution(resolution, '480p')
  if (sec <= XINGYUEMENG_DURATION_BOUNDS.max) {
    return resolveXingyuemengUserCreditCost(xyModel, sec, res)
  }
  const costMax = resolveXingyuemengUserCreditCost(xyModel, XINGYUEMENG_DURATION_BOUNDS.max, res)
  const costPrev = resolveXingyuemengUserCreditCost(xyModel, XINGYUEMENG_DURATION_BOUNDS.max - 1, res)
  const delta = Math.max(1, costMax - costPrev)
  return costMax + delta * (sec - XINGYUEMENG_DURATION_BOUNDS.max)
}

export function buildOfficialChannel2CreditCostMatrix(
  model?: string | null,
): Record<string, Record<number, number>> {
  const id = String(model || SEEDANCE_MODELS.V2_0_FAST).trim()
  const bounds = seedanceDurationBounds(id)
  const matrix: Record<string, Record<number, number>> = {}
  for (const res of ['480p', '720p'] as const) {
    const byDuration: Record<number, number> = {}
    for (let sec = bounds.min; sec <= bounds.max; sec++) {
      byDuration[sec] = resolveOfficialChannel2UserCreditCost(id, sec, res)
    }
    matrix[res] = byDuration
  }
  return matrix
}

export function resolveOfficialChannel2CreditAction(model?: string | null): CreditAction {
  const id = String(model || '').trim()
  if (id === SEEDANCE_MODELS.V2_5) return CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5
  if (id === SEEDANCE_MODELS.V2_0_MINI) return CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_MINI
  if (id === SEEDANCE_MODELS.V2_0) return CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0
  return CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST
}

/** @deprecated 通道2 已改为时长×分辨率一口价 */
export function resolveOfficialChannel2CreditsPerSecond(resolution?: string | null): number {
  const res = String(resolution || '').trim().toLowerCase()
  if (res === '720p') return OFFICIAL_SEEDANCE_FAST_HD_CREDITS_PER_SECOND
  return OFFICIAL_SEEDANCE_FAST_CREDITS_PER_SECOND
}

/** RunningHub Seedvr2 视频超分：按源视频秒数计费 */
/** 暂定 6 积分/秒（15s=90） */
export const VIDEO_UPSCALE_SEEDVR2_CREDITS_PER_SECOND = 10

/** 通道8 橙星超分 2K：按次（上游约 4 星币） */
export const VIDEO_UPSCALE_FUNSHION_2K_CREDIT_COST = 40

/**
 * 火山画质增强（大模型版）：按源视频秒数。
 * 上游 1080p 实测约 5 元/源分钟（2.5 元/计费分钟 × 约 2× 时长）；本站 20 积分/秒 = 12 元/源分钟，毛利约翻倍以上。
 */
export const VIDEO_UPSCALE_VOLC_ENHANCE_CREDITS_PER_SECOND = 20

export function resolveVideoUpscaleSeedvr2CreditCost(durationSec?: number | null): number {
  const sec = Math.max(1, Math.ceil(Number(durationSec) || 1))
  return Math.max(1, sec * VIDEO_UPSCALE_SEEDVR2_CREDITS_PER_SECOND)
}

export function resolveVideoUpscaleFunshion2kCreditCost(): number {
  return Math.max(1, VIDEO_UPSCALE_FUNSHION_2K_CREDIT_COST)
}

export function resolveVideoUpscaleVolcEnhanceCreditCost(durationSec?: number | null): number {
  const sec = Math.max(1, Math.ceil(Number(durationSec) || 1))
  return Math.max(1, sec * VIDEO_UPSCALE_VOLC_ENHANCE_CREDITS_PER_SECOND)
}

/** RunningHub 去字幕/去水印：按源视频秒数计费 */
export const SUBTITLE_ERASE_CREDITS_PER_SECOND = 10

export function resolveSubtitleEraseCreditCost(durationSec?: number | null): number {
  const sec = Math.max(1, Math.ceil(Number(durationSec) || 1))
  return Math.max(1, sec * SUBTITLE_ERASE_CREDITS_PER_SECOND)
}

/** 橙盟通道1 · model_id=53：默认按条积分 */
export const CHENGMENG_VIDEO_YUAN_PER_CLIP = CHENGMENG_CHANNEL1_480P_YUAN_PER_SECOND * VIDEO_BILLING_SECONDS
export const CHENGMENT_VIDEO_CREDIT_COST = CHENGMENG_MODEL_70_CREDIT_COST

/** 橙盟通道1 · model_id=32 */
export const CHENGMENG_SEEDANCE_2_0_YUAN_PER_CLIP = 9
export const CHENGMENG_SEEDANCE_2_0_CREDIT_COST = CHENGMENG_SEEDANCE_2_0_YUAN_PER_CLIP * CREDITS_PER_YUAN

/** 默认单价（积分）。充值按 1 元 = CREDITS_PER_YUAN 积分 */
export const DEFAULT_CREDIT_PRICING: CreditActionDef[] = [
  { action: CREDIT_ACTIONS.AGENT_RUN, label: 'Agent 对话', defaultCost: 0, description: '剧本改写、提取、分镜拆解等文字类 Agent 调用（免费，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.ASSISTANT_CHAT, label: '制作助手', defaultCost: 0, description: '剧集工作台 AI 助手对话（免费，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.SCRIPT_ASSISTANT_CHAT, label: '剧本助手', defaultCost: 0, description: '剧本助手对话（APIMart DeepSeek V4.1 Flash 多轮；不扣积分，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE, label: '镜头图生成', defaultCost: IMAGE_CREDIT_COST, description: `通用图片生成 / 首尾帧（gpt-image-2 等 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_NANO_BANANA_2, label: 'Nano Banana 2 图片', defaultCost: NANO_BANANA_2_CREDIT_COST, description: `启灵泽 nano-banana-2（上游约 0.12 元/张，平台 ${NANO_BANANA_2_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_APIMART, label: '图片生成（兼容）', defaultCost: APIMART_IMAGE_1K_CREDIT_COST, description: `Image 2 旧版统一定价（兼容项）；请使用 Image 2 · 1K / 2K` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_1K, label: 'Image 2 · 1K', defaultCost: APIMART_IMAGE_1K_CREDIT_COST, description: `Image 2（gpt-image-2）1K，平台 ${APIMART_IMAGE_1K_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_APIMART_2K, label: 'Image 2 · 2K', defaultCost: APIMART_IMAGE_2K_CREDIT_COST, description: `Image 2（gpt-image-2）2K，平台 ${APIMART_IMAGE_2K_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25, label: 'Image 2.6 Sunburst · 1K', defaultCost: LINGLU_IMAGE25_CREDIT_COST, description: `灵鹿 GPT Image 2.6 Sunburst 特价 1K，平台 ${LINGLU_IMAGE25_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25_2K, label: 'Image 2.6 Sunburst · 2K', defaultCost: LINGLU_IMAGE25_CREDIT_COST_2K, description: `灵鹿 GPT Image 2.6 Sunburst 特价 2K，平台 ${LINGLU_IMAGE25_CREDIT_COST_2K} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_LINGLU_IMAGE25_4K, label: 'Image 2.6 Sunburst · 4K', defaultCost: LINGLU_IMAGE25_CREDIT_COST_4K, description: `灵鹿 GPT Image 2.6 Sunburst 特价 4K，平台 ${LINGLU_IMAGE25_CREDIT_COST_4K} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_SEEDREAM_55, label: 'seedream 5.5', defaultCost: SEEDREAM_55_IMAGE_CREDIT_COST, description: `即梦通道4 · Seedream 5.5，平台 ${SEEDREAM_55_IMAGE_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_1K, label: 'dream5.0 pro · 1K', defaultCost: DREAM50_PRO_IMAGE_1K_CREDIT_COST, description: `即梦通道4 · Seedream 5.0 Pro 1K，平台 ${DREAM50_PRO_IMAGE_1K_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_2K, label: 'dream5.0 pro · 2K', defaultCost: DREAM50_PRO_IMAGE_2K_CREDIT_COST, description: `即梦通道4 · Seedream 5.0 Pro 2K，平台 ${DREAM50_PRO_IMAGE_2K_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.IMAGE_GENERATE_DREAM50_PRO_4K, label: 'dream5.0 pro · 4K', defaultCost: DREAM50_PRO_IMAGE_4K_CREDIT_COST, description: `即梦通道4 · Seedream 5.0 Pro 4K，平台 ${DREAM50_PRO_IMAGE_4K_CREDIT_COST} 积分/张` },
  { action: CREDIT_ACTIONS.DRAMA_COVER_GENERATE, label: '项目封面生成', defaultCost: DRAMA_COVER_CREDIT_COST, description: `项目 AI 封面，按次 ${DRAMA_COVER_CREDIT_COST} 积分` },
  { action: CREDIT_ACTIONS.CHARACTER_IMAGE, label: '角色图生成', defaultCost: IMAGE_CREDIT_COST, description: `角色基准图生成（平台 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.CHARACTER_TRANSFORM, label: '角色风格转换', defaultCost: IMAGE_CREDIT_COST, description: `彩铅 / 红线 / 网格等 Seedance 变体（平台 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.CHARACTER_OUTFIT, label: '角色换装', defaultCost: IMAGE_CREDIT_COST, description: `角色 + 服装双参考换装（平台 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.CHARACTER_VOICE_SAMPLE, label: '角色音色试听', defaultCost: 0, description: 'TTS 音色试听（免费，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.SCENE_IMAGE, label: '场景图生成', defaultCost: IMAGE_CREDIT_COST, description: `场景图生成（平台 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.STORYBOARD_TTS, label: '镜头配音', defaultCost: 0, description: '分镜 TTS 配音（免费，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.TTS_GENERATE, label: '旁白配音', defaultCost: Math.round(0.3 * CREDITS_PER_YUAN), description: '旁白配音按秒计费（不对用户展示）' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE, label: '视频生成', defaultCost: VIDEO_CREDITS_PER_SECOND, description: `镜头视频生成（${VIDEO_BILLING_SECONDS} 秒/次，${VIDEO_CREDITS_PER_SECOND} 积分/秒）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0, label: '官方 Seedance 2.0（通道2）', defaultCost: OFFICIAL_SEEDANCE_2_0_CREDITS_PER_SECOND, description: '通道2 · Seedance 2.0（对齐通道9 Pro），时长×分辨率一口价，如 480p 5s=280、720p 5s=610' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST, label: '官方 Seedance 2.0 Fast（通道2）', defaultCost: OFFICIAL_SEEDANCE_FAST_CREDITS_PER_SECOND, description: '通道2 · Seedance 2.0 Fast（对齐通道9），时长×分辨率一口价，如 480p 5s=230、720p 5s=490' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_MINI, label: '官方 Seedance 2.0 Mini（通道2）', defaultCost: OFFICIAL_SEEDANCE_MINI_CREDITS_PER_SECOND, description: '通道2 · Seedance 2.0 Mini（对齐通道9），时长×分辨率一口价，如 480p 5s=140、720p 5s=310' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST_HD, label: '官方 Seedance 2.0 Fast 超分（通道2·历史）', defaultCost: OFFICIAL_SEEDANCE_FAST_HD_CREDITS_PER_SECOND, description: '历史项：Fast 720p 已并入 Fast 一口价矩阵（参考 720p 5s=490）' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5, label: '官方 Seedance 2.5（通道2）', defaultCost: OFFICIAL_SEEDANCE_2_5_CREDITS_PER_SECOND, description: '通道2 · Seedance 2.5（对齐通道9），时长×分辨率一口价，如 480p 5s=430、720p 5s=920；16–30s 按末档增量外推' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_CHENGMENT, label: '橙盟 Seedance 2.0 Fast（53）', defaultCost: CHENGMENT_VIDEO_CREDIT_COST, description: `橙盟通道1 model_id=53（${VIDEO_BILLING_SECONDS} 秒/条，本站 ${CHENGMENT_VIDEO_CREDIT_COST} 积分/条）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_CHENGMENG_SEEDANCE_2_0, label: '橙盟 Seedance 2.0（32）', defaultCost: CHENGMENG_SEEDANCE_2_0_CREDIT_COST, description: `橙盟通道1 model_id=32（${VIDEO_BILLING_SECONDS} 秒/条，本站 ${CHENGMENG_SEEDANCE_2_0_CREDIT_COST} 积分/条）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_GROK_1_5_PRO, label: 'Grok 1.5 Pro 视频', defaultCost: GROK_VIDEO_CREDIT_COST, description: `GeekNow grok-video-1.5-pro（10 秒/条，按次计费，默认 ${GROK_VIDEO_CREDIT_COST} 积分/条）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_GROK_1_5_MAX, label: 'Grok 1.5 Max 视频', defaultCost: GROK_VIDEO_CREDIT_COST, description: `GeekNow grok-video-1.5-max（15 秒/条，按次计费，默认 ${GROK_VIDEO_CREDIT_COST} 积分/条）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_GROK_3_PRO, label: 'Grok 3 Pro 视频', defaultCost: GROK_VIDEO_CREDIT_COST, description: `GeekNow grok-video-3-pro（10 秒/条，按次计费，默认 ${GROK_VIDEO_CREDIT_COST} 积分/条）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_GROK_3_MAX, label: 'Grok 3 Max 视频', defaultCost: GROK_VIDEO_CREDIT_COST, description: `GeekNow grok-video-3-max（15 秒/条，按次计费，默认 ${GROK_VIDEO_CREDIT_COST} 积分/条）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG, label: '视频生成(即梦·兼容)', defaultCost: JIMENG_CREDITS_PER_SECOND, description: `即梦通道旧版统一定价（兼容项）；请使用下方分项。通道4对齐官网实付：S 2.5 480p/720p/1080p=${JIMENG_SEEDANCE_2_5_480P_CREDIT_COST}/${JIMENG_SEEDANCE_2_5_720P_CREDIT_COST}/${JIMENG_SEEDANCE_2_5_1080P_CREDIT_COST} · Fast VIP 标价 ${JIMENG_SEEDANCE_2_0_FAST_LIST_CREDIT_COST}·实收 ${JIMENG_SEEDANCE_2_0_FAST_CREDIT_COST}（${(JIMENG_SEEDANCE_2_0_FAST_DISCOUNT_MULTIPLIER * 10).toFixed(1)}折） / VIP ${JIMENG_SEEDANCE_2_0_CREDIT_COST}（有参考视频 ${JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST}）积分/秒` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_5, label: 'S 2.5（S通道4）', defaultCost: JIMENG_SEEDANCE_2_5_CREDIT_COST, description: `通道4 · S 2.5（4–30 秒），对齐官网实付：480p ${JIMENG_SEEDANCE_2_5_480P_CREDIT_COST} / 720p ${JIMENG_SEEDANCE_2_5_720P_CREDIT_COST} / 1080p ${JIMENG_SEEDANCE_2_5_1080P_CREDIT_COST} 积分/秒；用户自带参考视频时按 ${Math.round(SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER * 100)}% 扣费` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_5_FLASH, label: 'S 2.5 Flash（S通道4）', defaultCost: JIMENG_SEEDANCE_2_5_FLASH_CREDIT_COST, description: `通道4 · S 2.5 Flash（4–30 秒，仅 480p/720p），比 S 2.5 低 20%：480p ${JIMENG_SEEDANCE_2_5_FLASH_480P_CREDIT_COST} / 720p ${JIMENG_SEEDANCE_2_5_FLASH_720P_CREDIT_COST} 积分/秒；用户自带参考视频时按 ${Math.round(SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER * 100)}% 扣费` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0_FAST, label: 'S 2.0 Fast VIP（S通道4）', defaultCost: JIMENG_SEEDANCE_2_0_FAST_CREDIT_COST, description: `通道4 · S 2.0 Fast VIP（仅 720p），对齐官网：标价 ${JIMENG_SEEDANCE_2_0_FAST_LIST_CREDIT_COST} 积分/秒，${(JIMENG_SEEDANCE_2_0_FAST_DISCOUNT_MULTIPLIER * 10).toFixed(1)} 折实收 ${JIMENG_SEEDANCE_2_0_FAST_CREDIT_COST} 积分/秒` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_JIMENG_SEEDANCE_2_0, label: 'S 2.0 VIP（S通道4）', defaultCost: JIMENG_SEEDANCE_2_0_CREDIT_COST, description: `通道4 · S 2.0 VIP（仅 720p）：无参考视频 ${JIMENG_SEEDANCE_2_0_CREDIT_COST} 积分/秒；有用户参考视频 ${JIMENG_SEEDANCE_2_0_WITH_REF_VIDEO_CREDIT_COST} 积分/秒（对齐上游加价）` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_5, label: 'S 2.5（S通道5）', defaultCost: XYQ_SEEDANCE_2_5_CREDITS_PER_SECOND, description: `S通道5 · Seedance 2.5（5–30 秒），按秒计费，默认 ${XYQ_SEEDANCE_2_5_CREDITS_PER_SECOND} 积分/秒（39元/30s）；用户自带参考视频时按 ${Math.round(SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER * 100)}% 扣费` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_5_FLASH, label: 'S 2.5 Flash（S通道5）', defaultCost: XYQ_SEEDANCE_2_5_FLASH_CREDITS_PER_SECOND, description: `S通道5 · Seedance 2.5 Flash（5–30 秒，480p/720p），比 S 2.5 低 20%，默认 ${XYQ_SEEDANCE_2_5_FLASH_CREDITS_PER_SECOND} 积分/秒；用户自带参考视频时按 ${Math.round(SEEDANCE_25_USER_REF_VIDEO_MULTIPLIER * 100)}% 扣费` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_MINI_TRIAL, label: 'S2.0A（S通道5·已下架）', defaultCost: XYQ_MINI_TRIAL_CREDIT_COST, description: '历史项：S通道5 Mini 体验版已下架，仅保留对账' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_MINI, label: 'S2.0B（S通道5·已下架）', defaultCost: XYQ_MINI_CREDIT_COST, description: '历史项：S通道5 Mini 已下架，仅保留对账' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_0_FAST, label: 'S 2.0 Fast VIP（S通道5）', defaultCost: XYQ_FAST_VIP_CREDIT_COST, description: 'S通道5 · Fast VIP，本站按条 750 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XYQ_SEEDANCE_2_0, label: 'S 2.0 VIP（S通道5）', defaultCost: XYQ_VIP_CREDIT_COST, description: 'S通道5 · VIP，本站按条 900 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_COZE_SEEDANCE_2_0_FAST, label: 'S 2.0 Fast（S通道7）', defaultCost: COZE_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND, description: `S通道7 · Seedance 2.0 Fast（扣子），按秒计费，默认 ${COZE_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND} 积分/秒` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_COZE_SEEDANCE_2_0, label: 'S 2.0（S通道7）', defaultCost: COZE_SEEDANCE_2_0_CREDITS_PER_SECOND, description: `S通道7 · Seedance 2.0（扣子），按秒计费，默认 ${COZE_SEEDANCE_2_0_CREDITS_PER_SECOND} 积分/秒` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0_FAST, label: 'S 2.0 Fast（通道8·梦工厂专用）', defaultCost: FUNSHION_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND, description: `通道8 Seedance 2.0 Fast，管理端填 480p 每秒积分（默认 ${FUNSHION_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND}）；720p 约 2.13 倍` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_0, label: 'S 2.0（通道8·梦工厂专用）', defaultCost: FUNSHION_SEEDANCE_2_0_CREDITS_PER_SECOND, description: `通道8 Seedance 2.0，管理端填 480p 每秒积分（默认 ${FUNSHION_SEEDANCE_2_0_CREDITS_PER_SECOND}）；720p 约 2.18 倍、1080p 再 ×2` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_5, label: 'S 2.5（通道8·已下线）', defaultCost: FUNSHION_SEEDANCE_2_5_CREDITS_PER_SECOND, description: '历史项：通道8 原 S 2.5 已隐藏，仅保留对账' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_FUNSHION_SEEDANCE_2_5_PUHUI, label: 'S 2.5 Plus（通道8·梦工厂专用）', defaultCost: FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND, description: `通道8 S 2.5 Plus，仅 480p，默认 ${FUNSHION_SEEDANCE_2_5_PUHUI_CREDITS_PER_SECOND} 积分/秒；时长 4–30 秒，参考 30图/10视频/10音频` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_5, label: 'S 2.5（S通道9）', defaultCost: XINGYUEMENG_SEEDANCE_2_5_CREDITS_PER_SECOND, description: 'S通道9 · 星月梦 Seedance 2.5，上游 estimate×1 不加价，如 480p 5s=43、720p 5s=92' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_PRO, label: 'S 2.0 Pro（S通道9）', defaultCost: XINGYUEMENG_SEEDANCE_2_0_PRO_CREDITS_PER_SECOND, description: 'S通道9 · 星月梦 Seedance 2.0 Pro，上游 estimate×10（上游 1:10→本站 1:100），如 480p 5s=280、720p 5s=610' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_FAST, label: 'S 2.0 Fast（S通道9）', defaultCost: XINGYUEMENG_SEEDANCE_2_0_FAST_CREDITS_PER_SECOND, description: 'S通道9 · 星月梦 Seedance 2.0 Fast，上游 estimate×10（上游 1:10→本站 1:100），如 480p 5s=230、720p 5s=490' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_XINGYUEMENG_SEEDANCE_2_0_MINI, label: 'S 2.0 Mini（S通道9）', defaultCost: XINGYUEMENG_SEEDANCE_2_0_MINI_CREDITS_PER_SECOND, description: 'S通道9 · 星月梦 Seedance 2.0 Mini，上游 estimate×10（上游 1:10→本站 1:100），如 480p 4s=120、720p 5s=310' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_DOUBAO_TRAINING, label: '豆包培训视频（培训通道）', defaultCost: 0, description: '内部培训 · 豆包免费额度练手，生成后自动叠加「内部培训专用」标识，不扣积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB, label: 'Seedance 2.0 VIP（兼容）', defaultCost: AISTARSLAB_DEFAULT_CREDIT_COST, description: `seedance通道3 旧版统一定价（兼容项）；新线路×模型请使用 video.generate.aistarslab.{线路}.{模型}，用户价：本站=上游+2元；含参考视频时上游参考价 ×${AISTARSLAB_REFERENCE_VIDEO_MULTIPLIER}` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_AIGCCC_MINI, label: 'S2.0 fast（S通道6）', defaultCost: AIGCCC_MINI_CREDIT_COST, description: `S通道6 · S2.0 fast，按条 ${AIGCCC_MINI_CREDIT_COST} 积分` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_AIGCCC_PRO, label: 'S2.0满血（S通道6）', defaultCost: AIGCCC_PRO_CREDIT_COST, description: `S通道6 · S2.0满血，按条 ${AIGCCC_PRO_CREDIT_COST} 积分` },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_5, label: 'S 2.5（通道10）', defaultCost: SPARK_HUB_SEEDANCE_2_5_CREDIT_REF, description: '通道10 · 对齐即梦官网实付：480p 120 / 720p 200 / 1080p 640 积分/秒 × 时长（4–30s）；参考上限 30图/10视频/10音频' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0, label: 'S 2.0（通道10）', defaultCost: SPARK_HUB_SEEDANCE_2_0_CREDIT_REF, description: '通道10 · 对齐即梦官网 VIP：720p 140 积分/秒 × 时长；480p/1080p 按 2.5 分辨率比同比' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_FAST, label: 'S 2.0 Fast（通道10）', defaultCost: SPARK_HUB_SEEDANCE_2_0_FAST_CREDIT_REF, description: '通道10 · 对齐即梦官网 Fast VIP：60 积分/秒 × 时长（480p/720p）' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SPARK_HUB_SEEDANCE_2_0_MINI, label: 'S 2.0 Mini（通道10）', defaultCost: SPARK_HUB_SEEDANCE_2_0_MINI_CREDIT_REF, description: '通道10 · Seedance 2.0 Mini（已下架，仅保留对账）' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL, label: '活动通道', defaultCost: SPECIAL_OFFER_CREDIT_PLACEHOLDER, description: '活动通道 · Seedance 按条（上游×2）/ Magi·minimax-h3·wan-3（上游+10%）/ minimax-h3按条 2 元 / minimax-h3 wudou 150积分；此默认值只是占位价，实际扣费以提交时一口价为准' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_SPECIAL2, label: '特价通道2（成本加价）', defaultCost: 495, description: '特价通道2 · 复用通道11 上游。实际扣费 = 上游成本 ×（1 + 后台加价%），按条或按秒；此默认值只是占位' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_HAPPYWAN, label: 'HappyWan', defaultCost: 24, description: 'HappyWan 按秒（刊例 480p 约 24 积分/秒）；超级会员活动期内专属更低价；有参考视频×2；实际扣费以提交时 flatCost 为准' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_TJA_A, label: 'Seedance2.5-TJA渠道A（通道11）', defaultCost: BLOBDRAW_SD25_TJA_A_CREDIT_REF, description: '通道11 · Seedance2.5-TJA渠道A，按条一口价：仅 480p 980 积分；4–30s、参考 30图/10视频/10音频。实际扣费以提交时 flatCost 为准' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HAPPY_HORSE_VT, label: 'Happy-horse-2.0-VT渠道（通道11·已下线）', defaultCost: BLOBDRAW_HAPPY_HORSE_VT_CREDIT_REF, description: '已下线。上游目录已无此型号。历史任务对账：720p 450 / 1080p 550 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HAPPY_HORSE_PRIME_VT, label: 'Happy-horse-2.0-prime-VT渠道（通道11·已下线）', defaultCost: BLOBDRAW_HAPPY_HORSE_PRIME_VT_CREDIT_REF, description: '已下线。上游目录已无此型号。历史任务对账：720p 520 / 1080p 590 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WAN30_VT, label: 'WAN3.0-VT渠道（通道11）', defaultCost: BLOBDRAW_WAN30_VT_CREDIT_REF, description: '通道11 · WAN3.0-VT渠道，按条：720p 450 / 1080p 500 积分；3–30s、10图/5视频/5音频。实际扣费以提交时 flatCost 为准' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_TW_A, label: 'Seedance2.5-TW渠道A（通道11·已下线）', defaultCost: BLOBDRAW_SD25_TW_A_CREDIT_REF, description: '已下线。历史任务对账：Seedance2.5-TW渠道A，按条一口价 480p 980 / 720p 1200 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_AP_A, label: 'Seedance2.5-AP渠道A（通道11·已下线）', defaultCost: BLOBDRAW_SD25_AP_A_CREDIT_REF, description: '已下线。历史任务对账：Seedance2.5-AP渠道A，按条一口价 720p 980 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_BO_A, label: 'Seedance2.5-BO渠道A（通道11·已下线）', defaultCost: BLOBDRAW_SD25_BO_A_CREDIT_REF, description: '已下线。历史任务对账：Seedance2.5-BO渠道A，按条一口价 480p 980 / 720p 1200 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_DD25_3010, label: 'Seedance2.5-DD（通道11·已下线）', defaultCost: BLOBDRAW_DD25_3010_CREDIT_REF, description: '已下线。历史任务对账：Seedance2.5-DD，按条 980 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MINIMAX_H3, label: 'H3（通道11·已下线）', defaultCost: BLOBDRAW_MINIMAX_H3_CREDIT_REF, description: '已下线。历史任务对账：通道11 · H3，按条 980 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WAN30, label: 's2.5 ww（通道11·已下线）', defaultCost: BLOBDRAW_WAN30_CREDIT_REF, description: '已下线。历史任务对账：s2.5 ww，按条 980 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MM25_900, label: 'mm-2.5-900（通道11·已下线）', defaultCost: BLOBDRAW_MM25_900_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw mm-2.5-900，按条 980 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MM25_301010, label: 'mm-2.5-301010（通道11·已下线）', defaultCost: BLOBDRAW_MM25_301010_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw mm-2.5-301010，按条 1480 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HSS20_933, label: 'hss-seedance-2.0-933（通道11·已下线）', defaultCost: BLOBDRAW_HSS20_933_CREDIT_REF, description: '已下线。历史任务对账：hss-seedance-2.0-933，按条 980 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_HSS25_301010, label: 'hss-seedance-2.5-301010（通道11·已下线）', defaultCost: BLOBDRAW_HSS25_301010_CREDIT_REF, description: '已下线。历史任务对账：hss-seedance-2.5-301010，按条 1480 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_PP25_900, label: 'PP-2.5-900（通道11·已下线）', defaultCost: BLOBDRAW_PP25_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw PP-2.5-900，按条 98 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MJ25_900, label: 'mj-2.5-900（通道11·已下线）', defaultCost: BLOBDRAW_MJ25_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw mj-2.5-900，按条 98 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_WW25_301010, label: 'ww-2.5-301010（通道11·已下线）', defaultCost: BLOBDRAW_WW25_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw ww-2.5-301010，按条 148 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_MW25_3010, label: 'mw-sd-2.5-3010（通道11·已下线）', defaultCost: BLOBDRAW_MW25_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw mw-sd-2.5-3010，按条 98 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_10, label: 'S 2.5 10图（通道11·已下线）', defaultCost: BLOBDRAW_SD25_10_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw mx-sd-2.5-101010，按条 98 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_BLOBDRAW_SD25_30, label: 'S 2.5 30图（通道11·已下线）', defaultCost: BLOBDRAW_SD25_30_CREDIT_REF, description: '已下线。历史任务对账：BlobDraw mx-sd-2.5-301010，按条 148 积分' },
  { action: CREDIT_ACTIONS.VIDEO_GENERATE_COMFY_H3_HAILUO3, label: 'H3（通道12）', defaultCost: COMFY_H3_CREDIT_COST, description: `通道12 · H3，按条 ${COMFY_H3_CREDIT_COST} 积分；5–15 秒、参考 9图/3视频/3音频` },
  { action: CREDIT_ACTIONS.GRID_GENERATE, label: '宫格图生成', defaultCost: IMAGE_CREDIT_COST, description: `九宫格参考图（平台 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.GRID_PROMPT, label: '宫格提示词', defaultCost: 0, description: '宫格 LLM 提示词生成（免费，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.PORTRAIT_SYNC, label: 'Seedance 资产同步', defaultCost: 0, description: '角色 Seedance 参考资产同步（免费，仍记录操作日志）' },
  { action: CREDIT_ACTIONS.STORYBOARD_BLOCKING, label: '场景站位图', defaultCost: IMAGE_CREDIT_COST, description: `3D 预可视化多人物站位图（平台 ${IMAGE_CREDIT_COST} 积分/张）` },
  { action: CREDIT_ACTIONS.MUSIC_GENERATE_SUNO, label: '配乐生成', defaultCost: SUNO_MUSIC_CREDIT_COST, description: `APIMart 配乐（Flow Music / Suno，按次，默认 ${SUNO_MUSIC_CREDIT_COST} 积分）` },
  { action: CREDIT_ACTIONS.VIDEO_UPSCALE_SEEDVR2, label: '视频超分', defaultCost: VIDEO_UPSCALE_SEEDVR2_CREDITS_PER_SECOND, description: `工具箱 · 视频超分 SeedVR2（按源视频秒数，默认 ${VIDEO_UPSCALE_SEEDVR2_CREDITS_PER_SECOND} 积分/秒）` },
  { action: CREDIT_ACTIONS.VIDEO_UPSCALE_FUNSHION_2K, label: '通道8超分2K', defaultCost: VIDEO_UPSCALE_FUNSHION_2K_CREDIT_COST, description: `通道8 · 橙星后处理超分固定 2K（按次，默认 ${VIDEO_UPSCALE_FUNSHION_2K_CREDIT_COST} 积分）` },
  { action: CREDIT_ACTIONS.VIDEO_UPSCALE_VOLC_ENHANCE, label: '视频超分·火山大模型', defaultCost: VIDEO_UPSCALE_VOLC_ENHANCE_CREDITS_PER_SECOND, description: `工具箱 · 火山 AI MediaKit 画质增强大模型版（按源视频秒数，默认 ${VIDEO_UPSCALE_VOLC_ENHANCE_CREDITS_PER_SECOND} 积分/秒）` },
  { action: CREDIT_ACTIONS.SUBTITLE_ERASE, label: '去字幕/去水印', defaultCost: SUBTITLE_ERASE_CREDITS_PER_SECOND, description: `工具箱 · RunningHub 去字幕/去水印（按源视频秒数，默认 ${SUBTITLE_ERASE_CREDITS_PER_SECOND} 积分/秒）` },
  { action: CREDIT_ACTIONS.WEDDING_FILM_THREE, label: '婚礼微电影', defaultCost: 15000, description: '旧版多镜一口价，已停用新建。' },
  { action: CREDIT_ACTIONS.WEDDING_FILM_SIX, label: '婚礼微电影', defaultCost: 19800, description: '旧版多镜一口价，已停用新建。' },
  { action: CREDIT_ACTIONS.WEDDING_FILM_SKILL, label: '婚礼微电影', defaultCost: 4900, description: '按一部片一口价扣积分。标清默认 30 秒内 49 元、1 分钟内 99 元、2 分钟内 199 元、3 分钟内 299 元；定制剧情 599 元/分钟起。具体价格以后台设置为准。整单失败全额退回，部分失败按段比例退回。' },
  { action: CREDIT_ACTIONS.ENTERPRISE_PROMO, label: '企业微短剧', defaultCost: 4900, description: '与婚礼微电影同一套时长一口价。标清默认 30 秒内 49 元、1 分钟内 99 元、2 分钟内 199 元、3 分钟内 299 元。具体价格以后台企业微短剧设置为准。出片失败全额退回。' },
  { action: CREDIT_ACTIONS.VIRAL_REMAKE, label: '视频复刻', defaultCost: 2500, description: '一键复刻：按原片时长 1 秒 1 元 + 10 元服务费。对外流水只显示「视频复刻」。失败全额退回。' },
  { action: CREDIT_ACTIONS.SCRIPT_WORKSHOP_JUNIOR, label: '剧本工场·初级', defaultCost: 498 * CREDITS_PER_YUAN, description: `剧本工场初级档：${498 * CREDITS_PER_YUAN} 积分（等值 498 元）` },
  { action: CREDIT_ACTIONS.SCRIPT_WORKSHOP_MIDDLE, label: '剧本工场·中级', defaultCost: 998 * CREDITS_PER_YUAN, description: `剧本工场中级档：${998 * CREDITS_PER_YUAN} 积分（等值 998 元）` },
  { action: CREDIT_ACTIONS.SCRIPT_WORKSHOP_SENIOR, label: '剧本工场·高级', defaultCost: 1998 * CREDITS_PER_YUAN, description: `剧本工场高级档：${1998 * CREDITS_PER_YUAN} 积分（等值 1998 元）` },
]

export const DEFAULT_USER_CREDITS = 10_000

export function getVideoGenerationCreditCost(seconds = VIDEO_BILLING_SECONDS, perSecond = VIDEO_CREDITS_PER_SECOND): number {
  return Math.max(0, perSecond * Math.max(1, seconds))
}

export function resolveVideoBillingSeconds(duration?: number | null, model?: string | null): number {
  const { min, max, defaultSec } = seedanceDurationBounds(model)
  const parsed = Math.round(Number(duration ?? defaultSec))
  if (!Number.isFinite(parsed)) return defaultSec
  return Math.min(max, Math.max(min, parsed))
}

export function resolveGrokVideoCreditAction(model?: string | null): CreditAction {
  const normalized = String(model || '').trim().toLowerCase()
  switch (normalized) {
    case GROK_VIDEO_MODELS.V1_5_PRO:
      return CREDIT_ACTIONS.VIDEO_GENERATE_GROK_1_5_PRO
    case GROK_VIDEO_MODELS.V1_5_MAX:
      return CREDIT_ACTIONS.VIDEO_GENERATE_GROK_1_5_MAX
    case GROK_VIDEO_MODELS.V3_PRO:
      return CREDIT_ACTIONS.VIDEO_GENERATE_GROK_3_PRO
    case GROK_VIDEO_MODELS.V3_MAX:
      return CREDIT_ACTIONS.VIDEO_GENERATE_GROK_3_MAX
    default:
      return CREDIT_ACTIONS.VIDEO_GENERATE_GROK_3_PRO
  }
}

export function resolveVideoCreditCharge(
  provider?: string | null,
  model?: string | null,
  duration?: number | null,
  resolution?: string | null,
) {
  const normalized = String(model || '').trim()
  if (
    normalized === SEEDANCE_MODELS.V2_0_FAST
    || normalized === SEEDANCE_MODELS.V2_0_MINI
    || normalized === SEEDANCE_MODELS.V2_0
    || normalized === SEEDANCE_MODELS.V2_5
  ) {
    const billedSeconds = resolveVideoBillingSeconds(duration, normalized)
    return {
      action: resolveOfficialChannel2CreditAction(normalized),
      quantity: 1,
      billedSeconds,
    }
  }
  if (isGrokVideoModel(normalized)) {
    const billedSeconds = resolveGrokBillingSeconds(normalized, duration)
    return {
      action: resolveGrokVideoCreditAction(normalized),
      quantity: 1,
      billedSeconds,
    }
  }
  if (isJimengVideoModel(normalized)) {
    const billedSeconds = resolveJimengBillingSeconds(normalized, duration)
    return {
      action: resolveJimengVideoCreditAction(normalized) as CreditAction,
      quantity: billedSeconds,
      billedSeconds,
    }
  }
  if (isXyqVideoModel(normalized) || provider === 'xyq_web') {
    const billedSeconds = normalizeXyqDuration(duration, normalized)
    const perSecond = isXyqPerSecondBilling(normalized)
    return {
      action: resolveXyqVideoCreditAction(normalized) as CreditAction,
      quantity: perSecond ? billedSeconds : 1,
      billedSeconds,
    }
  }
  if (isCozeVideoModel(normalized) || provider === 'coze_web') {
    const billedSeconds = normalizeCozeDuration(duration)
    return {
      action: resolveCozeVideoCreditAction(normalized) as CreditAction,
      quantity: billedSeconds,
      billedSeconds,
    }
  }
  if (isFunshionVideoModel(normalized) || provider === 'funshion_web') {
    const billedSeconds = normalizeFunshionDuration(duration, normalized)
    return {
      action: resolveFunshionVideoCreditAction(normalized) as CreditAction,
      quantity: 1,
      billedSeconds,
    }
  }
  if (isXingyuemengVideoModel(normalized) || provider === 'xingyuemeng_web') {
    const billedSeconds = normalizeXingyuemengDuration(duration)
    return {
      action: resolveXingyuemengVideoCreditAction(normalized) as CreditAction,
      quantity: 1,
      billedSeconds,
    }
  }
  if (isDoubaoTrainingVideoModel(normalized) || provider === 'doubao_training') {
    return {
      action: CREDIT_ACTIONS.VIDEO_GENERATE_DOUBAO_TRAINING,
      quantity: 1,
      billedSeconds: 5,
    }
  }
  if (isAistarslabProvider(provider)) {
    return {
      action: CREDIT_ACTIONS.VIDEO_GENERATE_AISTARSLAB,
      quantity: 1,
      billedSeconds: resolveVideoBillingSeconds(duration, normalized),
    }
  }
  if (isAigcccProvider(provider) || isAigcccVideoModel(normalized)) {
    const mode = normalizeAigcccMode(normalized)
    return {
      action: aigcccModeCreditAction(mode) as CreditAction,
      quantity: 1,
      billedSeconds: normalizeAigcccDuration(duration),
    }
  }
  if (isSparkHubProvider(provider) || isSparkHubVideoModel(normalized)) {
    return {
      action: sparkHubVideoCreditAction(normalized) as CreditAction,
      quantity: 1,
      billedSeconds: normalizeSparkHubDuration(duration),
    }
  }
  if (isBlobdrawProvider(provider) || isBlobdrawVideoModel(normalized)) {
    return {
      action: blobdrawVideoCreditAction(normalized) as CreditAction,
      quantity: 1,
      billedSeconds: normalizeBlobdrawDuration(duration, normalized),
    }
  }
  if (isComfyH3Provider(provider) || isComfyH3VideoModel(normalized)) {
    return {
      action: comfyH3VideoCreditAction() as CreditAction,
      quantity: 1,
      billedSeconds: normalizeComfyH3Duration(duration),
    }
  }
  if (isChengmengProvider(provider)) {
    const chengmengModel = normalized || CHENGMENG_VIDEO_MODELS.SEEDANCE_2_0_FAST
    return {
      action: chengmengModelCreditAction(chengmengModel) as CreditAction,
      quantity: 1,
      billedSeconds: resolveVideoBillingSeconds(duration, chengmengModel),
    }
  }
  return {
    action: CREDIT_ACTIONS.VIDEO_GENERATE,
    quantity: VIDEO_BILLING_SECONDS,
    billedSeconds: VIDEO_BILLING_SECONDS,
  }
}
