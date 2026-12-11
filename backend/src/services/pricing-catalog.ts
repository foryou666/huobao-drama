/**
 * 用户可见价格表：按通道 / 品类分组列出当前积分定价
 * 对外展示仅用通道名与产品档位，不暴露上游品牌 / action 键
 */
import { listCreditPricing } from './credits.js'
import {
  getAistarslabChannelEnabledMap,
} from '../utils/aistarslab-channel-settings.js'
import {
  getChengmengModelEnabledMap,
} from '../utils/chengmeng-model-settings.js'
import {
  resolveOfficialChannel2UserCreditCost,
  CREDIT_ACTIONS,
} from '../constants/credit-actions.js'
import {
  OFFICIAL_CHANNEL2_DEFAULT_MODEL,
  OFFICIAL_CHANNEL2_STANDARD_MODEL,
  OFFICIAL_CHANNEL2_V25_MODEL,
} from '../constants/seedance.js'
import {
  JIMENG_VIDEO_MODELS,
  resolveJimengSeedance25CreditsPerSecond,
  resolveJimengSeedance25FlashCreditsPerSecond,
} from '../constants/jimeng-web.js'
import {
  SPARK_HUB_VIDEO_MODELS,
  sparkHubResolutionsForModel,
  resolveSparkHubUserCreditCost,
} from '../constants/spark-hub.js'
import {
  BLOBDRAW_VIDEO_MODELS,
  resolveBlobdrawUserCreditCost,
} from '../constants/blobdraw.js'

export interface PricingResolutionPrice {
  resolution: '480p' | '720p' | '1080p'
  cost: number
}

export interface PricingCatalogItem {
  id: string
  label: string
  /** 无分辨率差异时的统一价；有 resolution_prices 时可作为参考价 */
  cost: number
  unit: string
  enabled: boolean
  /** 仅列出该模型实际支持的分辨率价；无差异时为空数组 */
  resolution_prices: PricingResolutionPrice[]
}

export interface PricingCatalogGroup {
  id: string
  title: string
  category: 'video' | 'image' | 'music' | 'tool' | 'other'
  path: string | null
  hint: string
  items: PricingCatalogItem[]
}

const FLAT_VIDEO_ACTIONS = new Set([
  'video.generate.chengmeng',
  'video.generate.chengmeng_seedance2',
  'video.generate.grok.1_5_pro',
  'video.generate.grok.1_5_max',
  'video.generate.grok.3_pro',
  'video.generate.grok.3_max',
  'video.generate.doubao_training',
  'video.generate.aistarslab',
  'video.generate.xyq.seedance2_fast',
  'video.generate.xyq.seedance2',
  'video.generate.xyq.mini',
  'video.generate.xyq.mini_trial',
  'video.generate.aigccc.mini',
  'video.generate.aigccc.pro',
  'video.generate.comfy_h3.hailuo3',
])

const MATRIX_REF_ACTIONS = new Set([
  'video.generate.seedance2',
  'video.generate.seedance2_fast',
  'video.generate.seedance2_mini',
  'video.generate.seedance2_fast_hd',
  'video.generate.seedance25',
])

const PER_SECOND_ACTIONS = new Set([
  'video.generate',
  'video.generate.jimeng',
  'video.generate.jimeng.seedance2_fast',
  'video.generate.jimeng.seedance2',
  'video.generate.jimeng.seedance25',
  'video.generate.jimeng.seedance25_flash',
  'video.generate.xyq.seedance25',
  'video.generate.xyq.seedance25_flash',
  'video.generate.coze.seedance2_fast',
  'video.generate.coze.seedance2',
  'video.upscale.seedvr2',
  'video.upscale.volc.enhance',
  'subtitle.erase',
])

/** 隐藏对用户无意义的内部/兼容项 */
const HIDDEN_ACTIONS = new Set([
  'agent.run',
  'assistant.chat',
  'character.voice_sample',
  'storyboard.tts',
  'tts.generate',
  'image.generate.apimart',
  'image.generate',
  'image.generate.nano_banana_2',
  'image.generate.dream50_pro.1k',
  'image.generate.dream50_pro.2k',
  'image.generate.dream50_pro.4k',
  'video.generate.seedance2_fast_hd',
  'video.generate.seedance2_mini',
  'video.generate.doubao_training',
  'video.generate.xyq.mini_trial',
  'video.generate.xyq.mini',
  'video.generate.jimeng', // 兼容旧项
  'video.generate.aistarslab', // 兼容旧项
  'video.generate', // 通用未归类
  'video.generate.grok.1_5_pro',
  'video.generate.grok.1_5_max',
  'video.generate.grok.3_pro',
  'video.generate.grok.3_max',
  'video.generate.xingyuemeng.seedance2_mini',
  'video.generate.spark_hub.seedance2_mini',
  'video.generate.blobdraw.pp25_900',
  'video.generate.blobdraw.mj25_900',
  'video.generate.blobdraw.ww25_301010',
  'video.generate.blobdraw.mw25_3010',
  'video.generate.blobdraw.sd25_10',
  'video.generate.blobdraw.sd25_30',
])

/**
 * 前台仍可选的定价项白名单（仅展示在用模型；未列入的视频项一律不展示）
 */
const ACTIVE_PUBLIC_VIDEO_ACTIONS = new Set([
  // S通道2
  'video.generate.seedance2',
  'video.generate.seedance2_fast',
  'video.generate.seedance25',
  // S通道4 / 通道4新
  'video.generate.jimeng.seedance2_fast',
  'video.generate.jimeng.seedance2',
  'video.generate.jimeng.seedance25',
  'video.generate.jimeng.seedance25_flash',
  // 通道5
  'video.generate.xyq.seedance25',
  'video.generate.xyq.seedance25_flash',
  'video.generate.xyq.seedance2_fast',
  'video.generate.xyq.seedance2',
  // 通道10
  'video.generate.spark_hub.seedance2_5',
  'video.generate.spark_hub.seedance2_fast',
  'video.generate.spark_hub.seedance2',
  // 特价通道
  'video.generate.special',
  // 通道11
  'video.generate.blobdraw.sd25_tja_a',
  'video.generate.blobdraw.wan30_vt',
  'video.generate.blobdraw.sd25_tw_a',
  'video.generate.blobdraw.sd25_bo_a',
  // 通道12
  'video.generate.comfy_h3.hailuo3',
])

/** 前台图片工作台在用：Image 2 / Image 2.6 Sunburst / seedream 5.5 */
const ACTIVE_PUBLIC_IMAGE_ACTIONS = new Set([
  'image.generate.apimart.1k',
  'image.generate.apimart.2k',
  'image.generate.linglu.image25',
  'image.generate.linglu.image25.2k',
  'image.generate.linglu.image25.4k',
  'image.generate.seedream55',
])

const ACTIVE_PUBLIC_TOOL_ACTIONS = new Set([
  'video.upscale.seedvr2',
  'video.upscale.volc.enhance',
  'subtitle.erase',
])

function isActivePublicAction(action: string): boolean {
  const a = String(action || '')
  if (a.startsWith('video.generate.')) return ACTIVE_PUBLIC_VIDEO_ACTIONS.has(a)
  if (a.startsWith('image.') || a.startsWith('character.') || a.startsWith('scene.') || a.startsWith('grid.') || a.startsWith('portrait.')) {
    return ACTIVE_PUBLIC_IMAGE_ACTIONS.has(a)
  }
  if (a.startsWith('music.')) return true
  if (a.startsWith('video.upscale.') || a.startsWith('subtitle.')) return ACTIVE_PUBLIC_TOOL_ACTIONS.has(a)
  return false
}

type GroupDef = {
  id: string
  title: string
  category: PricingCatalogGroup['category']
  path: string | null
  hint: string
  match: (action: string) => boolean
  order: number
}

/** 价格表不展示这些通道（仍计费，仅隐藏报价） */
function isHiddenPublicChannelAction(action: string): boolean {
  const a = String(action || '')
  // 通道1
  if (a === 'video.generate.chengmeng' || a === 'video.generate.chengmeng_seedance2') return true
  if (/^video\.generate\.chengmeng\.\d+$/i.test(a)) return true
  // 通道3
  if (a === 'video.generate.aistarslab' || a.startsWith('video.generate.aistarslab.')) return true
  // 通道6
  if (a.startsWith('video.generate.aigccc.')) return true
  // 通道7
  if (a.startsWith('video.generate.coze.')) return true
  // 通道8
  if (a.startsWith('video.generate.funshion.')) return true
  if (a === 'video.upscale.funshion.2k') return true
  // 通道9
  if (a.startsWith('video.generate.xingyuemeng.')) return true
  return false
}

const GROUP_DEFS: GroupDef[] = [
  {
    id: 'video-special',
    title: '活动通道',
    category: 'video',
    path: '/videos/special',
    hint: '计费：Seedance 按条；Magi / minimax-h3 / wan-3 上游+10%；minimax-h3按条 2 元/条；minimax-h3 wudou 150积分/条',
    match: (a) => a === 'video.generate.special',
    order: 5,
  },
  {
    id: 'video-ch2',
    title: 'S通道2',
    category: 'video',
    path: '/videos/official',
    hint: '计费：按时长×分辨率一口价（下表价格为 5秒·480p 参考价）',
    match: (a) => MATRIX_REF_ACTIONS.has(a) || a.startsWith('video.generate.seedance'),
    order: 20,
  },
  {
    id: 'video-ch4',
    title: 'S通道4 / 通道4新',
    category: 'video',
    path: '/videos/jimeng-new',
    hint: '计费：按秒（积分 × 视频秒数；部分档位含参考视频加价）',
    match: (a) => a === 'video.generate.jimeng' || a.startsWith('video.generate.jimeng.'),
    order: 40,
  },
  {
    id: 'video-ch5',
    title: '通道5',
    category: 'video',
    path: '/videos/xyq',
    hint: '计费：S 2.5 按秒；S 2.0 Fast / VIP 按条',
    match: (a) => a.startsWith('video.generate.xyq.'),
    order: 50,
  },
  {
    id: 'video-ch10',
    title: '通道10 / 通道10新',
    category: 'video',
    path: '/videos/channel-10-new',
    hint: '计费：按秒（积分 × 视频秒数）',
    match: (a) => a.startsWith('video.generate.spark_hub.'),
    order: 100,
  },
  {
    id: 'video-ch11',
    title: '通道11',
    category: 'video',
    path: '/videos/channel-11',
    hint: '计费：按条（每生成一条固定积分）',
    match: (a) => a.startsWith('video.generate.blobdraw.'),
    order: 110,
  },
  {
    id: 'video-ch12',
    title: '通道12',
    category: 'video',
    path: '/videos/channel-12',
    hint: '计费：按条（每生成一条固定积分）',
    match: (a) => a.startsWith('video.generate.comfy_h3.'),
    order: 120,
  },
  {
    id: 'image',
    title: '图片生成',
    category: 'image',
    path: '/images',
    hint: '计费：按张',
    match: (a) => ACTIVE_PUBLIC_IMAGE_ACTIONS.has(a),
    order: 200,
  },
  {
    id: 'music',
    title: '音乐生成',
    category: 'music',
    path: '/music',
    hint: '计费：按次',
    match: (a) => a.startsWith('music.'),
    order: 300,
  },
  {
    id: 'tool',
    title: '工具（超分 / 去字幕等）',
    category: 'tool',
    path: null,
    hint: '计费方式见下表「计费方式」列',
    match: (a) => ACTIVE_PUBLIC_TOOL_ACTIONS.has(a),
    order: 400,
  },
]

/** 展示文案中抹去上游品牌 / 站点 / 内部键名 */
function sanitizePublicText(input: string): string {
  let s = String(input || '')
  const rules: Array<[RegExp, string]> = [
    [/wan3\.0-video/gi, 's2.5 ww'],
    [/wan-?3\.0(?:-video)?/gi, 's2.5 ww'],
    [/BlobDraw/gi, ''],
    [/blobdraw/gi, ''],
    [/iblob(?:\.cc)?/gi, ''],
    [/橙盟/g, ''],
    [/chengmeng/gi, ''],
    [/即梦(?:官网|通道)?/g, ''],
    [/jimeng(?:_web)?/gi, ''],
    [/剪映/g, ''],
    [/jianying/gi, ''],
    [/小云雀/g, ''],
    [/\bxyq\b/gi, ''],
    [/扣子/g, ''],
    [/\bcoze\b/gi, ''],
    [/橙星梦工厂/g, ''],
    [/梦工厂专用/g, ''],
    [/梦工厂/g, ''],
    [/橙星/g, ''],
    [/funshion/gi, ''],
    [/星月梦/g, ''],
    [/xingyuemeng/gi, ''],
    [/星火社区/g, ''],
    [/星火/g, ''],
    [/spark[_-]?hub/gi, ''],
    [/aigccc?666/gi, ''],
    [/\baigccc?\b/gi, ''],
    [/GeekNow/gi, ''],
    [/geek\.?closeai(?:\.icu)?/gi, ''],
    [/豆包/g, ''],
    [/doubao/gi, ''],
    [/ComfyUI/gi, ''],
    [/Hailuo\s*3?/gi, 'H3'],
    [/MiniMax/gi, ''],
    [/RunningHub/gi, ''],
    [/火山方舟/g, ''],
    [/火山/g, ''],
    [/方舟/g, ''],
    [/volces(?:\.com)?/gi, ''],
    [/APIMart/gi, ''],
    [/apimart/gi, ''],
    [/启灵泽/g, ''],
    [/Seedream(?:\s*5\.0\s*Pro)?/gi, ''],
    [/Seedance/gi, 'S'],
    [/上游[^，。；\n]*/g, ''],
    [/对齐官网实付[：:]?/g, ''],
    [/对齐官网[：:]?/g, ''],
    [/官网实付[：:]?/g, ''],
    [/model[_ ]?id\s*=\s*\d+/gi, ''],
    [/video\.generate(?:\.[a-z0-9_.-]+)?/gi, ''],
    [/管理端[^，。；\n]*/g, ''],
    [/历史任务对账[：:]?/g, ''],
    [/已下线。?/g, '已下线'],
  ]
  for (const [re, rep] of rules) s = s.replace(re, rep)
  s = s
    .replace(/[（(]\s*[）)]/g, '')
    .replace(/\s*·\s*·+/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*([，。；])/g, '$1')
    .replace(/^[·\s，。；:：/-]+|[·\s，。；:：/-]+$/g, '')
    .trim()
  return s
}

/** 按 action 给出更干净的对外名称（优先于原始 label） */
function publicLabelForAction(action: string, rawLabel: string): string {
  const presets: Record<string, string> = {
    'video.generate.chengmeng': 'S 2.0 Fast（S通道1）',
    'video.generate.chengmeng_seedance2': 'S 2.0（S通道1）',
    'video.generate.seedance2': 'S 2.0（S通道2）',
    'video.generate.seedance2_fast': 'S 2.0 Fast（S通道2）',
    'video.generate.seedance2_mini': 'S 2.0 Mini（S通道2）',
    'video.generate.seedance25': 'S 2.5（S通道2）',
    'video.generate.special': '活动通道',
    'video.generate.blobdraw.wan30': 's2.5 ww（通道11）',
    'video.generate.blobdraw.sd25_tja_a': 'Seedance2.5-TJA渠道A（通道11）',
    'video.generate.blobdraw.happy_horse_vt': 'Happy-horse-2.0-VT渠道（通道11·已下线）',
    'video.generate.blobdraw.happy_horse_prime_vt': 'Happy-horse-2.0-prime-VT渠道（通道11·已下线）',
    'video.generate.blobdraw.wan30_vt': 'WAN3.0-VT渠道（通道11）',
    'video.generate.blobdraw.sd25_tw_a': 'Seedance2.5-TW渠道A（通道11·已下线）',
    'video.generate.blobdraw.sd25_ap_a': 'Seedance2.5-AP渠道A（通道11·已下线）',
    'video.generate.blobdraw.sd25_bo_a': 'Seedance2.5-BO渠道A（通道11·已下线）',
    'video.generate.blobdraw.dd25_3010': 'S 2.5 DD（通道11）',
    'video.generate.blobdraw.minimax_h3': 'H3（通道11）',
    'video.generate.jimeng.seedance25': 'S 2.5（S通道4）',
    'video.generate.jimeng.seedance25_flash': 'S 2.5 Flash（S通道4）',
    'video.generate.jimeng.seedance2_fast': 'S 2.0 Fast VIP（S通道4）',
    'video.generate.jimeng.seedance2': 'S 2.0 VIP（S通道4）',
    'video.generate.funshion.seedance2_fast': 'S 2.0 Fast（通道8）',
    'video.generate.funshion.seedance2': 'S 2.0（通道8）',
    'video.generate.funshion.seedance2_5': 'S 2.5（通道8·已下线）',
    'video.generate.funshion.seedance2_5_puhui': 'S 2.5 Plus（通道8）',
    'video.upscale.funshion.2k': '通道8 超分 2K',
    'image.generate.apimart.1k': 'Image 2 · 1K',
    'image.generate.apimart.2k': 'Image 2 · 2K',
  }
  if (presets[action]) return presets[action]

  const chengmengModel = action.match(/^video\.generate\.chengmeng\.(\d+)$/i)
  if (chengmengModel) {
    const cleaned = sanitizePublicText(rawLabel) || `模型 ${chengmengModel[1]}`
    return cleaned.includes('通道') ? cleaned : `${cleaned}（S通道1）`
  }

  return sanitizePublicText(rawLabel) || '未命名定价项'
}

function publicItemId(action: string): string {
  let h = 2166136261
  for (let i = 0; i < action.length; i++) {
    h ^= action.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `p${(h >>> 0).toString(36)}`
}

/** 对外计费方式文案：明确按秒 / 按条 / 一口价 */
function resolveUnit(action: string, _label: string, _description: string): string {
  // S通道2：时长×分辨率矩阵一口价
  if (MATRIX_REF_ACTIONS.has(action) || action.startsWith('video.generate.seedance')) {
    return '一口价（下表为 5 秒参考价）'
  }
  // 通道5：S 2.5 按秒，Fast/VIP 按条
  if (action === 'video.generate.xyq.seedance25' || action === 'video.generate.xyq.seedance25_flash') return '按秒（积分×秒数）'
  if (action === 'video.generate.xyq.seedance2_fast' || action === 'video.generate.xyq.seedance2') {
    return '按条（每条固定）'
  }
  if (action === 'video.generate.special') return '按条（每条固定）'
  // 通道4 / 通道10：按秒
  if (
    action.startsWith('video.generate.jimeng.')
    || action.startsWith('video.generate.spark_hub.')
    || PER_SECOND_ACTIONS.has(action)
  ) {
    return '按秒（积分×秒数）'
  }
  // 通道11 / 12 等固定按条
  if (
    FLAT_VIDEO_ACTIONS.has(action)
    || action.startsWith('video.generate.blobdraw.')
    || action.startsWith('video.generate.comfy_h3.')
  ) {
    return '按条（每条固定）'
  }
  if (action.startsWith('image.')) return '按张'
  if (action.startsWith('music.')) return '按次'
  if (action === 'video.upscale.seedvr2' || action === 'video.upscale.volc.enhance' || action === 'subtitle.erase') {
    return '按秒（积分×片源秒数）'
  }
  return '按次'
}

function channel2ModelForAction(action: string): string | null {
  if (action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_5) return OFFICIAL_CHANNEL2_V25_MODEL
  if (action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0_FAST) return OFFICIAL_CHANNEL2_DEFAULT_MODEL
  if (action === CREDIT_ACTIONS.VIDEO_GENERATE_SEEDANCE_2_0) return OFFICIAL_CHANNEL2_STANDARD_MODEL
  return null
}

function sparkHubModelForAction(action: string): string | null {
  if (action === 'video.generate.spark_hub.seedance2_5') return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_5
  if (action === 'video.generate.spark_hub.seedance2_fast') return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0_FAST
  if (action === 'video.generate.spark_hub.seedance2') return SPARK_HUB_VIDEO_MODELS.SEEDANCE_2_0
  return null
}

/** 按模型展开实际支持的分辨率价；无分辨率差异则返回空 */
function buildResolutionPrices(action: string, baseCost: number): PricingResolutionPrice[] {
  const cost = Math.max(0, Math.floor(Number(baseCost) || 0))

  // S通道2：一口价矩阵，前台仅 480p / 720p
  const ch2Model = channel2ModelForAction(action)
  if (ch2Model) {
    const refSec = 5
    const out: PricingResolutionPrice[] = []
    for (const res of ['480p', '720p'] as const) {
      out.push({
        resolution: res,
        cost: resolveOfficialChannel2UserCreditCost(ch2Model, refSec, res),
      })
    }
    return out
  }

  // 通道4 · S 2.5：按秒，480 / 720 / 1080
  if (action === 'video.generate.jimeng.seedance25_flash') {
    return (['480p', '720p'] as const).map((res) => ({
      resolution: res,
      cost: resolveJimengSeedance25FlashCreditsPerSecond(res, cost || undefined),
    }))
  }
  if (action === 'video.generate.jimeng.seedance25') {
    return (['480p', '720p', '1080p'] as const).map((res) => ({
      resolution: res,
      cost: resolveJimengSeedance25CreditsPerSecond(res, cost || undefined),
    }))
  }
  // 通道4 · Fast / VIP：固定 720p 按秒
  if (
    action === 'video.generate.jimeng.seedance2_fast'
    || action === 'video.generate.jimeng.seedance2'
  ) {
    return [{ resolution: '720p', cost }]
  }

  // 通道10：按秒，按模型开放分辨率
  const sparkModel = sparkHubModelForAction(action)
  if (sparkModel) {
    const refSec = 5
    const out: PricingResolutionPrice[] = []
    for (const res of sparkHubResolutionsForModel(sparkModel)) {
      if (res !== '480p' && res !== '720p' && res !== '1080p') continue
      const total = resolveSparkHubUserCreditCost(sparkModel, refSec, res)
      // 展示按秒单价（与计费方式一致）
      out.push({
        resolution: res,
        cost: Math.max(1, Math.round(total / refSec)),
      })
    }
    return out
  }

  if (action === 'video.generate.blobdraw.sd25_tja_a') {
    return (['480p'] as const).map((res) => ({
      resolution: res,
      cost: resolveBlobdrawUserCreditCost(BLOBDRAW_VIDEO_MODELS.SD25_TJA_A, res),
    }))
  }

  const blobdrawByAction: Record<string, string> = {
    'video.generate.blobdraw.happy_horse_vt': BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT,
    'video.generate.blobdraw.happy_horse_prime_vt': BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT,
    'video.generate.blobdraw.wan30_vt': BLOBDRAW_VIDEO_MODELS.WAN30_VT,
  }
  const blobdrawModel = blobdrawByAction[action]
  if (blobdrawModel) {
    return (['720p', '1080p'] as const).map((res) => ({
      resolution: res,
      cost: resolveBlobdrawUserCreditCost(blobdrawModel, res),
    }))
  }

  if (action === 'video.generate.blobdraw.sd25_tw_a') {
    return (['480p', '720p'] as const).map((res) => ({
      resolution: res,
      cost: resolveBlobdrawUserCreditCost(BLOBDRAW_VIDEO_MODELS.SD25_TW_A, res),
    }))
  }

  // 其余：无分辨率差异（按条 / 按张 / 通道5 统一定价等）
  return []
}

function parseChengmengModelId(action: string): string | null {
  if (action === 'video.generate.chengmeng') return '53'
  if (action === 'video.generate.chengmeng_seedance2') return '32'
  const m = action.match(/^video\.generate\.chengmeng\.(\d+)$/i)
  return m?.[1] ?? null
}

function parseAistarslabChannel(action: string): string | null {
  const m = action.match(/^video\.generate\.aistarslab\.(\d+)\./i)
  return m?.[1] ?? null
}

function findGroup(action: string): GroupDef | null {
  for (const def of GROUP_DEFS) {
    if (def.match(action)) return def
  }
  return null
}

export function buildPricingCatalog() {
  const items = listCreditPricing()
  const chengmengEnabled = getChengmengModelEnabledMap()
  const aistarslabEnabled = getAistarslabChannelEnabledMap()

  const groups = new Map<string, PricingCatalogGroup>()
  for (const def of GROUP_DEFS) {
    groups.set(def.id, {
      id: def.id,
      title: def.title,
      category: def.category,
      path: def.path,
      hint: def.hint,
      items: [],
    })
  }

  for (const row of items) {
    const action = String(row.action || '')
    if (!action || HIDDEN_ACTIONS.has(action)) continue
    if (isHiddenPublicChannelAction(action)) continue
    if (!isActivePublicAction(action)) continue
    if (Number(row.cost) <= 0) continue

    const labelText = `${row.label || ''} ${row.description || ''}`
    if (/已下线|已下架|历史项|兼容项/.test(labelText)) continue

    const def = findGroup(action)
    if (!def) continue
    const group = groups.get(def.id)!
    const modelId = parseChengmengModelId(action)
    const channelLine = parseAistarslabChannel(action)
    // 管理端禁用的模型不展示
    if (modelId != null && chengmengEnabled[modelId] === false) continue
    if (channelLine != null && aistarslabEnabled[channelLine] === false) continue

    const unit = resolveUnit(action, row.label, row.description || '')
    const cost = Number(row.cost) || 0
    const resolutionPrices = buildResolutionPrices(action, cost)
    group.items.push({
      id: publicItemId(action),
      label: publicLabelForAction(action, row.label),
      cost,
      unit,
      enabled: true,
      resolution_prices: resolutionPrices,
    })
  }

  const result = [...groups.values()]
    .filter((g) => g.items.length > 0)
    .map((g) => ({
      ...g,
      items: g.items.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN')),
    }))
    .sort((a, b) => {
      const oa = GROUP_DEFS.find((d) => d.id === a.id)?.order ?? 999
      const ob = GROUP_DEFS.find((d) => d.id === b.id)?.order ?? 999
      return oa - ob
    })

  const totalModels = result.reduce((n, g) => n + g.items.length, 0)
  return {
    groups: result,
    stats: {
      groups: result.length,
      items: totalModels,
    },
    note: '价格以当前系统设置为准。「按秒」= 表内单价 × 视频秒数；「按条」= 每生成一条固定积分；「一口价」= 按时长与分辨率查价（分辨率列为 5 秒参考价）。仅列出该模型实际支持的分辨率。',
  }
}
