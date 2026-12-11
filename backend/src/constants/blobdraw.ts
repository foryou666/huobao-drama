/**
 * 通道11 · BlobDraw（www.iblob.cc）
 * 文档: https://www.iblob.cc/#/api-docs
 * Header: X-API-Key
 */

export const BLOBDRAW_DEFAULT_BASE_URL = 'https://www.iblob.cc/api/v1'
export const BLOBDRAW_MODELS_PATH = '/models'
export const BLOBDRAW_GENERATIONS_PATH = '/generations'
export const BLOBDRAW_TASKS_PATH = '/generation-tasks'
export const BLOBDRAW_ASSETS_PATH = '/assets'

export const BLOBDRAW_VIDEO_MODELS = {
  /** 当前启用 */
  SD25_TJA_A: 'Seedance2.5-TJA渠道A',
  /** Happy Horse 2.0 按条。本站价 = 上游积分 + 100（1 元） */
  HAPPY_HORSE_VT: 'Happy-horse-2.0-VT渠道',
  HAPPY_HORSE_PRIME_VT: 'Happy-horse-2.0-prime-VT渠道',
  /** Wan 3.0 VT 按条。本站价 = 上游积分 + 100（1 元） */
  WAN30_VT: 'WAN3.0-VT渠道',
  /** 以下仅历史任务对账 / 特价通道2 */
  SD25_TW_A: 'Seedance2.5-TW渠道A',
  SD25_AP_A: 'Seedance2.5-AP渠道A',
  SD25_BO_A: 'Seedance2.5-BO渠道A',
  MINIMAX_H3: 'MiniMax-H3',
  DD_2_5_3010: 'DD-2.5-3010',
  WAN_3_0_VIDEO: 'wan3.0-video',
  /** 特价通道2 先接入这一档，不进通道11 货架 */
  SD25_BB_A: 'Seedance2.5-BB渠道A',
  MM_2_5_900: 'mm-2.5-900',
  MM_2_5_301010: 'mm-2.5-301010',
  HSS_SD_2_0_933: 'hss-seedance-2.0-933',
  HSS_SD_2_5_301010: 'hss-seedance-2.5-301010',
  PP_2_5_900: 'PP-2.5-900',
  MJ_2_5_900: 'mj-2.5-900',
  WW_2_5_301010: 'ww-2.5-301010',
  MW_SD_2_5_3010: 'mw-sd-2.5-3010',
  SD_2_5_10: 'mx-sd-2.5-101010',
  SD_2_5_30: 'mx-sd-2.5-301010',
} as const

export type BlobdrawVideoModel =
  (typeof BLOBDRAW_VIDEO_MODELS)[keyof typeof BLOBDRAW_VIDEO_MODELS]

export const BLOBDRAW_DEFAULT_VIDEO_MODEL = BLOBDRAW_VIDEO_MODELS.SD25_TJA_A

export const BLOBDRAW_ENABLED_VIDEO_MODELS: readonly BlobdrawVideoModel[] = [
  BLOBDRAW_VIDEO_MODELS.SD25_TJA_A,
  BLOBDRAW_VIDEO_MODELS.WAN30_VT,
]

/** 上游 GET /models 返回的平台数字 ID */
export const BLOBDRAW_UPSTREAM_MODEL_IDS: Record<BlobdrawVideoModel, number> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: 432,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: 455,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: 456,
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: 457,
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: 427,
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: 406,
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: 385,
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: 289,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: 73,
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: 266,
  /** 上游已下架；保留历史对账，新提交勿再用 */
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: 71,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 41,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 40,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: 0,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: 0,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: 25,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: 36,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: 34,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 1,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: 7,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: 8,
}

/**
 * 上游积分成本（盈亏估算用）。
 * MiniMax-H3 为按秒 20 积分，表内写「每秒」单价；其它为按条。
 */
export const BLOBDRAW_UPSTREAM_CREDIT_COST: Record<BlobdrawVideoModel, number> = {
  /** Seedance2.5-TJA渠道A：480p 400 / 720p 520；本站仅开放 480p */
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: 400,
  /** Happy-horse-2.0-VT：720p 380 / 1080p 450 */
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: 380,
  /** Happy-horse-2.0-prime-VT：720p 420 / 1080p 490 */
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: 420,
  /** WAN3.0-VT：720p 350 / 1080p 400 */
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: 350,
  /** Seedance2.5-TW渠道A（已下架）：480p 350 / 720p 450，默认按 480p */
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: 350,
  /** Seedance2.5-AP渠道A（已下架）：仅 720p，按条 580 */
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: 580,
  /** Seedance2.5-BO渠道A（已下架）：刊例默认 480p=480；720p 见 BY_RESOLUTION */
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: 480,
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: 450,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: 20,
  /** Seedance2.5-BB渠道A：按条 690 积分 */
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: 690,
  /** wan3.0-video 刊例：720p 280 / 480p 210（按条）；本站固定走 480p */
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: 210,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 58,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 63,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: 0,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: 0,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: 60,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: 58,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: 55,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 25,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: 38,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: 55,
}

/** 上游按秒计费的型号（盈亏 = 单价 × 时长） */
export const BLOBDRAW_UPSTREAM_PER_SECOND_MODELS: ReadonlySet<BlobdrawVideoModel> = new Set([
  BLOBDRAW_VIDEO_MODELS.MINIMAX_H3,
])

/** 上游按分辨率分档成本（盈亏估算；不对用户暴露） */
export const BLOBDRAW_UPSTREAM_CREDIT_COST_BY_RESOLUTION: Partial<
  Record<BlobdrawVideoModel, Record<string, number>>
> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: { '480p': 400, '720p': 520 },
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: { '720p': 380, '1080p': 450 },
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: { '720p': 420, '1080p': 490 },
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: { '720p': 350, '1080p': 400 },
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: { '480p': 350, '720p': 450 },
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: { '720p': 580 },
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: { '480p': 480, '720p': 630 },
}

export type BlobdrawDurationSpec = {
  min: number
  max: number
  defaultSec: number
  options: readonly number[]
}

export const BLOBDRAW_DURATION_BOUNDS: BlobdrawDurationSpec = {
  min: 4,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 27 }, (_, i) => 4 + i),
}

const MM900_DURATION: BlobdrawDurationSpec = { min: 15, max: 30, defaultSec: 15, options: [15, 30] }
const MM30_DURATION: BlobdrawDurationSpec = BLOBDRAW_DURATION_BOUNDS
const PP_DURATION: BlobdrawDurationSpec = { min: 5, max: 30, defaultSec: 5, options: [5, 10, 15, 30] }
const MJ_DURATION: BlobdrawDurationSpec = { min: 15, max: 30, defaultSec: 15, options: [15, 30] }
const WW_DURATION: BlobdrawDurationSpec = { min: 30, max: 30, defaultSec: 30, options: [30] }
const MINIMAX_H3_DURATION: BlobdrawDurationSpec = {
  min: 4,
  max: 15,
  defaultSec: 5,
  options: Array.from({ length: 12 }, (_, i) => 4 + i),
}
const BB_A_DURATION: BlobdrawDurationSpec = {
  min: 5,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 26 }, (_, i) => 5 + i),
}
const BO_A_DURATION: BlobdrawDurationSpec = BLOBDRAW_DURATION_BOUNDS
const WAN_3_0_DURATION: BlobdrawDurationSpec = {
  min: 2,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 29 }, (_, i) => 2 + i),
}

const AP_A_DURATION: BlobdrawDurationSpec = BB_A_DURATION
const TW_A_DURATION: BlobdrawDurationSpec = BLOBDRAW_DURATION_BOUNDS
const TJA_A_DURATION: BlobdrawDurationSpec = BLOBDRAW_DURATION_BOUNDS
/** Happy Horse 2.0：上游时长 3–45 秒 */
const HAPPY_HORSE_DURATION: BlobdrawDurationSpec = {
  min: 3,
  max: 45,
  defaultSec: 5,
  options: Array.from({ length: 43 }, (_, i) => 3 + i),
}
/** WAN3.0-VT：上游时长 3–30 秒 */
const WAN30_VT_DURATION: BlobdrawDurationSpec = {
  min: 3,
  max: 30,
  defaultSec: 5,
  options: Array.from({ length: 28 }, (_, i) => 3 + i),
}
const VT_VIDEO_MODES = ['文生视频', '图生视频', '多模态', '首帧', '首尾帧'] as const
const VT_ASPECT_RATIOS = ['auto', '16:9', '9:16', '4:3', '3:4', '21:9', '1:1'] as const

export const BLOBDRAW_DURATION_BY_MODEL: Record<BlobdrawVideoModel, BlobdrawDurationSpec> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: TJA_A_DURATION,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: HAPPY_HORSE_DURATION,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: HAPPY_HORSE_DURATION,
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: WAN30_VT_DURATION,
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: TW_A_DURATION,
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: AP_A_DURATION,
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: BO_A_DURATION,
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: BLOBDRAW_DURATION_BOUNDS,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: MINIMAX_H3_DURATION,
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: BB_A_DURATION,
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: WAN_3_0_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: MM900_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: MM30_DURATION,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: MM900_DURATION,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: MM30_DURATION,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: PP_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: MJ_DURATION,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: WW_DURATION,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: BLOBDRAW_DURATION_BOUNDS,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: BLOBDRAW_DURATION_BOUNDS,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: BLOBDRAW_DURATION_BOUNDS,
}

export const BLOBDRAW_DURATION_OPTIONS = [...BLOBDRAW_DURATION_BOUNDS.options]

export const BLOBDRAW_ASPECT_RATIOS = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9', 'adaptive'] as const
export const BLOBDRAW_DEFAULT_ASPECT_RATIO = '9:16'
/** 默认清晰度（按型号见 BLOBDRAW_RESOLUTIONS_BY_MODEL） */
export const BLOBDRAW_RESOLUTIONS = ['480p', '768p'] as const
export const BLOBDRAW_DEFAULT_RESOLUTION = '480p'

export const BLOBDRAW_RESOLUTIONS_BY_MODEL: Record<BlobdrawVideoModel, readonly string[]> = {
  /** 本站仅开放 480p（上游另有 720p） */
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: ['480p'],
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: ['720p', '1080p'],
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: ['720p', '1080p'],
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: ['720p', '1080p'],
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: ['480p', '720p'],
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: ['480p', '720p'],
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: ['480p'],
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: ['768p'],
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: ['480p'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: ['720p'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: ['720p'],
}

export const BLOBDRAW_REF_LIMITS: Record<BlobdrawVideoModel, { images: number; videos: number; audios: number }> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: { images: 10, videos: 5, audios: 5 },
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: { images: 30, videos: 0, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: { images: 30, videos: 0, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: { images: 9, videos: 3, audios: 3 },
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: { images: 10, videos: 3, audios: 3 },
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: { images: 9, videos: 0, audios: 0 },
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: { images: 9, videos: 3, audios: 3 },
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: { images: 9, videos: 0, audios: 0 },
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: { images: 9, videos: 0, audios: 0 },
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: { images: 30, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: { images: 10, videos: 0, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: { images: 10, videos: 10, audios: 10 },
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: { images: 30, videos: 10, audios: 10 },
}

export const BLOBDRAW_VIDEO_MODES: Record<BlobdrawVideoModel, readonly string[]> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: VT_VIDEO_MODES,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: VT_VIDEO_MODES,
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: VT_VIDEO_MODES,
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: ['文生视频', '图生视频', '多模态', '首帧', '首尾帧'],
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: ['文生视频', '图生视频', '多模态', '首帧', '尾帧', '首尾帧'],
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: ['文生视频', '图生视频', '多模态', '首帧', '首尾帧'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: ['文生视频', '图生视频'],
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: ['文生视频', '图生视频'],
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: ['文生视频', '图生视频', '多模态'],
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: ['文生视频', '图生视频', '多模态'],
}

/** 上游 100 积分 = 1 元（盈亏估算用；与本站 1:100 同量级） */
export const BLOBDRAW_UPSTREAM_CREDITS_PER_YUAN = 100

/**
 * 本站按条一口价（积分）。
 * Seedance2.5-TJA：仅 480p=980。
 * Seedance2.5-TW（已下架）：480p=980，720p=1200。
 * Seedance2.5-AP（已下架）：仅 720p=980。
 * Seedance2.5-BO（已下架）：默认 480p=980；720p 见 BY_RESOLUTION。
 * MiniMax-H3 / 历史 DD / wan 均为 980。
 * Happy Horse VT 720p 为本站最低价 450 积分（4.5 元）；其 1080p 与 prime、WAN3.0-VT 仍为上游积分 + 100。默认记 720p。
 */
export const BLOBDRAW_USER_CREDIT_COST: Record<BlobdrawVideoModel, number> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: 980,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: 450,
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: 520,
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: 450,
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: 980,
  [BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]: 980,
  [BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD25_BB_A]: 759,
  [BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]: 980,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_900]: 980,
  [BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]: 1480,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]: 980,
  [BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]: 1480,
  [BLOBDRAW_VIDEO_MODELS.PP_2_5_900]: 980,
  [BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]: 980,
  [BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]: 1480,
  [BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_10]: 980,
  [BLOBDRAW_VIDEO_MODELS.SD_2_5_30]: 1480,
}

/** 本站按分辨率分档一口价（仅对用户展示本表，不暴露上游价） */
export const BLOBDRAW_USER_CREDIT_COST_BY_RESOLUTION: Partial<
  Record<BlobdrawVideoModel, Record<string, number>>
> = {
  [BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]: { '480p': 980 },
  [BLOBDRAW_VIDEO_MODELS.SD25_TW_A]: { '480p': 980, '720p': 1200 },
  [BLOBDRAW_VIDEO_MODELS.SD25_AP_A]: { '720p': 980 },
  [BLOBDRAW_VIDEO_MODELS.SD25_BO_A]: { '480p': 980, '720p': 1200 },
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]: { '720p': 450, '1080p': 550 },
  [BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]: { '720p': 520, '1080p': 590 },
  [BLOBDRAW_VIDEO_MODELS.WAN30_VT]: { '720p': 450, '1080p': 500 },
}

export function isBlobdrawProvider(provider?: string | null): boolean {
  const raw = String(provider || '').trim().toLowerCase()
  return raw === 'blobdraw' || raw === 'iblob' || raw === 'blob_draw'
}

export function matchStoredBlobdrawModel(raw: string): BlobdrawVideoModel | null {
  const lower = raw.trim().toLowerCase()
  if (!lower) return null
  // 活动通道 minimax-h3 wudou，不是通道11 的 H3
  if (lower === 'minimax-h3-wudou' || lower === 'minimax-h3 wudou') return null
  if (lower.includes('happy-horse-2.0-prime') || lower.includes('happy-horse-prime')) {
    return BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT
  }
  if (lower.includes('happy-horse')) return BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT
  if (lower.includes('wan3.0-vt') || lower.includes('wan-3.0-vt')) {
    return BLOBDRAW_VIDEO_MODELS.WAN30_VT
  }
  if (
    lower === 'minimax-h3'
    || lower.includes('minimax-h3')
    || lower.includes('minimax_h3')
    || (lower.includes('minimax') && lower.includes('h3'))
  ) {
    return BLOBDRAW_VIDEO_MODELS.MINIMAX_H3
  }
  if (
    lower === 'wan3.0-video'
    || lower === 'wan3.0'
    || lower === 'wan-3.0-video'
    || lower.includes('wan3.0-video')
    || lower.includes('wan3.0')
  ) {
    return BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO
  }
  if (
    lower.includes('seedance2.5-tja')
    || lower.includes('seedance-2.5-tja')
    || lower.includes('2.5-tja')
  ) {
    return BLOBDRAW_VIDEO_MODELS.SD25_TJA_A
  }
  if (
    lower.includes('seedance2.5-tw')
    || lower.includes('seedance-2.5-tw')
    || lower.includes('2.5-tw')
  ) {
    return BLOBDRAW_VIDEO_MODELS.SD25_TW_A
  }
  if (
    lower.includes('seedance2.5-ap')
    || lower.includes('seedance-2.5-ap')
    || lower.includes('2.5-ap')
  ) {
    return BLOBDRAW_VIDEO_MODELS.SD25_AP_A
  }
  if (
    lower.includes('seedance2.5-bo')
    || lower.includes('seedance-2.5-bo')
    || lower.includes('2.5-bo')
    || lower === 'bo-2.5-301010'
    || lower.includes('bo-2.5-301010')
  ) {
    return BLOBDRAW_VIDEO_MODELS.SD25_BO_A
  }
  if (
    lower.includes('seedance2.5-bb')
    || lower.includes('seedance-2.5-bb')
    || lower.includes('2.5-bb')
  ) {
    return BLOBDRAW_VIDEO_MODELS.SD25_BB_A
  }
  if (
    lower === 'dd-2.5-3010'
    || lower.includes('dd-2.5-3010')
    || lower.includes('seedance2.5-dd')
    || lower.includes('seedance-2.5-dd')
    || lower.includes('2.5-dd')
  ) {
    return BLOBDRAW_VIDEO_MODELS.DD_2_5_3010
  }
  if (lower === 'hss-seedance-2.5-301010' || lower.includes('hss-seedance-2.5-301010')) {
    return BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010
  }
  if (lower === 'hss-seedance-2.0-933' || lower.includes('hss-seedance-2.0-933')) {
    return BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933
  }
  // 先匹配更长的 301010，避免被 900 误伤
  if (lower === 'mm-2.5-301010' || lower.includes('mm-2.5-301010')) {
    return BLOBDRAW_VIDEO_MODELS.MM_2_5_301010
  }
  if (lower === 'mm-2.5-900' || lower.includes('mm-2.5-900')) {
    return BLOBDRAW_VIDEO_MODELS.MM_2_5_900
  }
  if (lower === 'mj-2.5-900' || lower.includes('mj-2.5-900') || lower.includes('mj25')) {
    return BLOBDRAW_VIDEO_MODELS.MJ_2_5_900
  }
  if (lower === 'pp-2.5-900' || lower === 'pp-2.5' || lower.includes('pp-2.5-900') || lower.includes('pp25')) {
    return BLOBDRAW_VIDEO_MODELS.PP_2_5_900
  }
  if (lower === 'ww-2.5-301010' || lower.includes('ww-2.5-301010') || lower.includes('ww-2.5')) {
    return BLOBDRAW_VIDEO_MODELS.WW_2_5_301010
  }
  if (lower === BLOBDRAW_VIDEO_MODELS.SD_2_5_30 || lower.includes('mx-sd-2.5-301010') || lower.includes('30图')) {
    return BLOBDRAW_VIDEO_MODELS.SD_2_5_30
  }
  if (lower === BLOBDRAW_VIDEO_MODELS.SD_2_5_10 || lower.includes('101010') || lower.includes('10图')) {
    return BLOBDRAW_VIDEO_MODELS.SD_2_5_10
  }
  if (
    lower === BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010
    || lower.includes('mw-sd-2.5-3010')
    || lower.includes('mw-sd-2.5')
    || lower.includes('mwp-sd-2.5-3010')
  ) {
    return BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010
  }
  return null
}

function isEnabledBlobdrawModel(id: BlobdrawVideoModel): boolean {
  return (BLOBDRAW_ENABLED_VIDEO_MODELS as readonly string[]).includes(id)
}

/** 库内历史任务用：旧档保持原价，便于对账 */
export function resolveStoredBlobdrawVideoModel(model?: string | null): BlobdrawVideoModel {
  return matchStoredBlobdrawModel(String(model || '')) || BLOBDRAW_DEFAULT_VIDEO_MODEL
}

/** 新提交：仅落到当前启用档 */
export function normalizeBlobdrawVideoModel(model?: string | null): BlobdrawVideoModel {
  const matched = matchStoredBlobdrawModel(String(model || ''))
  if (matched && (isEnabledBlobdrawModel(matched) || matched === BLOBDRAW_VIDEO_MODELS.SD25_BB_A)) return matched
  return BLOBDRAW_DEFAULT_VIDEO_MODEL
}

export function isBlobdrawVideoModel(model?: string | null): boolean {
  const raw = String(model || '').trim()
  if (!raw) return false
  if (matchStoredBlobdrawModel(raw)) return true
  return (BLOBDRAW_ENABLED_VIDEO_MODELS as readonly string[]).some(id => id.toLowerCase() === raw.toLowerCase())
}

/** 对用户可见文案：不暴露上游型号与上游积分价 */
export function publicizeUpstreamModelCopy(text: string | null | undefined): string {
  let s = String(text || '')
  if (!s) return ''
  const rules: Array<[RegExp, string]> = [
    [/wan3\.0-video/gi, 's2.5 ww'],
    [/wan-?3\.0(?!-vt)(?:-video)?/gi, 's2.5 ww'],
    [/\bwan3\b(?!\.0)/gi, 's2.5 ww'],
    [/video\.generate\.blobdraw\.wan30/gi, 's2.5 ww（通道11）'],
    [/video\.generate\.blobdraw\.sd25_tja_a/gi, 'Seedance2.5-TJA渠道A（通道11）'],
    [/video\.generate\.blobdraw\.sd25_tw_a/gi, 'Seedance2.5-TW渠道A（通道11）'],
    [/video\.generate\.blobdraw\.sd25_ap_a/gi, 'Seedance2.5-AP渠道A（通道11）'],
    [/video\.generate\.blobdraw\.sd25_bo_a/gi, 'Seedance2.5-BO渠道A（通道11）'],
    [/video\.generate\.blobdraw\.minimax_h3/gi, 'H3（通道11）'],
    [/\bBO-2\.5-301010\b/gi, 'Seedance2.5-BO渠道A'],
    [/\bbo-2\.5-301010\b/gi, 'Seedance2.5-BO渠道A'],
    [/\bdd-2\.5-3010\b/gi, 'Seedance2.5-DD'],
    [/MiniMax[\s_-]*H3/gi, 'H3'],
    [/\bminimax-hailuo-0?2\b/gi, 'H3'],
    [/Hailuo[\s_-]*3/gi, 'H3'],
    [/MiniMax/gi, ''],
    /** 抹掉可能泄漏的上游刊例价（480/630），勿动本站 980/1200 */
    [/上游[^。；;\n]{0,24}?(?:480|630)\s*积分/gi, ''],
    [/(?:iblob|BlobDraw)[^。；;\n]{0,24}?(?:480|630)\s*积分/gi, ''],
    /** 积分明细：勿对用户暴露「上游×2 / 按条，上游×2」 */
    [/[（(]\s*按条[，,]\s*上游\s*[×xX*]\s*2\s*[）)]/g, ''],
    [/按条[，,]\s*上游\s*[×xX*]\s*2/g, '按条'],
    [/上游\s*[×xX*]\s*2/g, ''],
    [/上游单价\s*[×xX*]\s*2/g, ''],
    [/售价\s*=\s*灵鹿上游单价\s*[×xX*]\s*2[^，。；\n]*/g, '按条计费'],
  ]
  for (const [re, rep] of rules) s = s.replace(re, rep)
  return s
    .replace(/[（(]\s*[）)]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[·\s，。；:：/-]+|[·\s，。；:：/-]+$/g, '')
    .trim()
}

export function blobdrawVideoModelLabel(model?: string | null): string {
  const id = resolveStoredBlobdrawVideoModel(model)
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_TJA_A) return 'Seedance2.5-TJA渠道A'
  if (id === BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT) return 'Happy-horse-2.0-VT渠道（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT) return 'Happy-horse-2.0-prime-VT渠道（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.WAN30_VT) return BLOBDRAW_VIDEO_MODELS.WAN30_VT
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_TW_A) return 'Seedance2.5-TW渠道A'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_AP_A) return 'Seedance2.5-AP渠道A'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_BO_A) return 'Seedance2.5-BO渠道A'
  if (id === BLOBDRAW_VIDEO_MODELS.DD_2_5_3010) return 'Seedance2.5-DD'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_BB_A) return 'Seedance2.5-BB渠道A'
  if (id === BLOBDRAW_VIDEO_MODELS.MINIMAX_H3) return 'MiniMax-H3（已下线）'
  /** 对用户展示名：不暴露上游 wan3.0；分辨率由前端拼成「s2.5 ww 720p」 */
  if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return 's2.5 ww'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933) return 'hss · 2.0 · 933（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010) return 'hss · 2.5 · 301010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_900) return 'mm-2.5-900（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_301010) return 'mm-2.5-301010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_30) return 'S 2.5 · 30图（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_10) return 'S 2.5 · 10图（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010) return 'mw-sd-2.5-3010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.MJ_2_5_900) return 'mj-2.5-900（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.WW_2_5_301010) return 'ww-2.5-301010（已下线）'
  if (id === BLOBDRAW_VIDEO_MODELS.PP_2_5_900) return 'PP-2.5-900（已下线）'
  return 'Seedance2.5-TJA渠道A'
}

export function blobdrawVideoCreditAction(model?: string | null): string {
  const id = resolveStoredBlobdrawVideoModel(model)
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_TJA_A) return 'video.generate.blobdraw.sd25_tja_a'
  if (id === BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT) return 'video.generate.blobdraw.happy_horse_vt'
  if (id === BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT) return 'video.generate.blobdraw.happy_horse_prime_vt'
  if (id === BLOBDRAW_VIDEO_MODELS.WAN30_VT) return 'video.generate.blobdraw.wan30_vt'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_TW_A) return 'video.generate.blobdraw.sd25_tw_a'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_AP_A) return 'video.generate.blobdraw.sd25_ap_a'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_BO_A) return 'video.generate.blobdraw.sd25_bo_a'
  if (id === BLOBDRAW_VIDEO_MODELS.DD_2_5_3010) return 'video.generate.blobdraw.dd25_3010'
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_BB_A) return 'video.generate.blobdraw.sd25_bb_a'
  if (id === BLOBDRAW_VIDEO_MODELS.MINIMAX_H3) return 'video.generate.blobdraw.minimax_h3'
  if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return 'video.generate.blobdraw.wan30'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933) return 'video.generate.blobdraw.hss20_933'
  if (id === BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010) return 'video.generate.blobdraw.hss25_301010'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_900) return 'video.generate.blobdraw.mm25_900'
  if (id === BLOBDRAW_VIDEO_MODELS.MM_2_5_301010) return 'video.generate.blobdraw.mm25_301010'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_30) return 'video.generate.blobdraw.sd25_30'
  if (id === BLOBDRAW_VIDEO_MODELS.SD_2_5_10) return 'video.generate.blobdraw.sd25_10'
  if (id === BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010) return 'video.generate.blobdraw.mw25_3010'
  if (id === BLOBDRAW_VIDEO_MODELS.MJ_2_5_900) return 'video.generate.blobdraw.mj25_900'
  if (id === BLOBDRAW_VIDEO_MODELS.WW_2_5_301010) return 'video.generate.blobdraw.ww25_301010'
  return 'video.generate.blobdraw.sd25_tja_a'
}

export function blobdrawDurationSpec(model?: string | null): BlobdrawDurationSpec {
  return BLOBDRAW_DURATION_BY_MODEL[normalizeBlobdrawVideoModel(model)]
}

const liveUpstreamModelIds = new Map<string, number>()

/** 用上游 GET /models 的 name→id 覆盖静态表（即将上新的型号静态 id 为 0） */
export function noteBlobdrawLiveModelId(name: string, id: number, overwrite = true) {
  const key = String(name || '').trim().toLowerCase()
  const n = Math.floor(Number(id))
  if (!key || !Number.isFinite(n) || n <= 0) return
  if (!overwrite && liveUpstreamModelIds.has(key)) return
  liveUpstreamModelIds.set(key, n)
}

export function blobdrawUpstreamModelId(model?: string | null): number {
  const id = normalizeBlobdrawVideoModel(model)
  const live = liveUpstreamModelIds.get(String(id).toLowerCase())
  if (live && live > 0) return live
  const staticId = BLOBDRAW_UPSTREAM_MODEL_IDS[id]
  if (staticId > 0) return staticId
  throw new Error(`上游尚未返回模型 ${id} 的编号，请等开通后再提交`)
}

export function blobdrawRefLimits(model?: string | null) {
  return BLOBDRAW_REF_LIMITS[normalizeBlobdrawVideoModel(model)]
}

export function blobdrawVideoModes(model?: string | null): readonly string[] {
  return BLOBDRAW_VIDEO_MODES[normalizeBlobdrawVideoModel(model)]
}

export function blobdrawAspectRatios(model?: string | null): readonly string[] {
  const id = normalizeBlobdrawVideoModel(model)
  if (
    id === BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT
    || id === BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT
    || id === BLOBDRAW_VIDEO_MODELS.WAN30_VT
  ) return VT_ASPECT_RATIOS
  return BLOBDRAW_ASPECT_RATIOS
}

export function normalizeBlobdrawAspectRatio(value?: string | null, model?: string | null): string {
  const raw = String(value || '').trim()
  const allowed = blobdrawAspectRatios(model)
  if (allowed.includes(raw)) return raw
  if (raw === 'square' && allowed.includes('1:1')) return '1:1'
  if (raw === '3:2' && allowed.includes('16:9')) return '16:9'
  if (allowed.includes(BLOBDRAW_DEFAULT_ASPECT_RATIO)) return BLOBDRAW_DEFAULT_ASPECT_RATIO
  return allowed[0] || BLOBDRAW_DEFAULT_ASPECT_RATIO
}

export function blobdrawResolutions(model?: string | null): readonly string[] {
  return BLOBDRAW_RESOLUTIONS_BY_MODEL[normalizeBlobdrawVideoModel(model)]
}

export function blobdrawDefaultResolution(model?: string | null): string {
  return blobdrawResolutions(model)[0] || BLOBDRAW_DEFAULT_RESOLUTION
}

export function normalizeBlobdrawDuration(value?: number | null, model?: string | null): number {
  const spec = blobdrawDurationSpec(model)
  const n = Math.round(Number(value ?? spec.defaultSec))
  if (!Number.isFinite(n)) return spec.defaultSec
  if (spec.options.includes(n)) return n
  let best = spec.options[0]
  let bestDist = Math.abs(n - best)
  for (const opt of spec.options) {
    const d = Math.abs(n - opt)
    if (d < bestDist) {
      best = opt
      bestDist = d
    }
  }
  return best
}

export function normalizeBlobdrawResolution(value?: string | null, model?: string | null): string {
  const id = normalizeBlobdrawVideoModel(model)
  // TJA / wan3.0：本站固定 480p
  if (id === BLOBDRAW_VIDEO_MODELS.SD25_TJA_A) return '480p'
  if (id === BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO) return '480p'
  const allowed = blobdrawResolutions(model)
  const fallback = allowed[0] || BLOBDRAW_DEFAULT_RESOLUTION
  const raw = String(value || '').trim().toLowerCase()
  if (allowed.includes(raw)) return raw
  if (raw === '720p' && allowed.includes('768p')) return '768p'
  if (raw === '768p' && allowed.includes('720p')) return '720p'
  return fallback
}

export function resolveBlobdrawUpstreamYuan(
  model?: string | null,
  durationSec?: number | null,
  resolution?: string | null,
): number {
  const id = resolveStoredBlobdrawVideoModel(model)
  const byRes = BLOBDRAW_UPSTREAM_CREDIT_COST_BY_RESOLUTION[id]
  let unit = BLOBDRAW_UPSTREAM_CREDIT_COST[id]
  if (byRes) {
    const res = String(resolution || '').trim().toLowerCase()
    if (res && byRes[res] != null) unit = byRes[res]
    else if (byRes['480p'] != null) unit = byRes['480p']
  }
  if (!Number.isFinite(unit) || unit <= 0) return 0
  const credits = BLOBDRAW_UPSTREAM_PER_SECOND_MODELS.has(id)
    ? unit * Math.max(1, Math.round(Number(durationSec) || blobdrawDurationSpec(id).defaultSec))
    : unit
  const yuan = credits / BLOBDRAW_UPSTREAM_CREDITS_PER_YUAN
  if (!Number.isFinite(yuan) || yuan <= 0) return 0
  return Math.round(yuan * 10000) / 10000
}

export function resolveBlobdrawUserCreditCost(
  model?: string | null,
  resolution?: string | null,
): number {
  const id = resolveStoredBlobdrawVideoModel(model)
  const byRes = BLOBDRAW_USER_CREDIT_COST_BY_RESOLUTION[id]
  if (byRes) {
    const allowed = BLOBDRAW_RESOLUTIONS_BY_MODEL[id] || []
    const raw = String(resolution || '').trim().toLowerCase()
    const res = (allowed as readonly string[]).includes(raw)
      ? raw
      : (allowed[0] || '480p')
    return byRes[res] ?? byRes['480p'] ?? BLOBDRAW_USER_CREDIT_COST[id]
  }
  return BLOBDRAW_USER_CREDIT_COST[id]
}

export function resolveBlobdrawLiveUserCreditCost(): number {
  return BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_DEFAULT_VIDEO_MODEL]
}

export function buildBlobdrawCreditCostMatrix(model?: string | null): Record<string, Record<number, number>> {
  const spec = blobdrawDurationSpec(model)
  const matrix: Record<string, Record<number, number>> = {}
  for (const res of blobdrawResolutions(model)) {
    const cost = resolveBlobdrawUserCreditCost(model, res)
    const byDuration: Record<number, number> = {}
    for (const sec of spec.options) {
      byDuration[sec] = cost
    }
    matrix[res] = byDuration
  }
  return matrix
}

export const BLOBDRAW_SD25_TJA_A_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD25_TJA_A]
export const BLOBDRAW_HAPPY_HORSE_VT_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_VT]
export const BLOBDRAW_HAPPY_HORSE_PRIME_VT_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.HAPPY_HORSE_PRIME_VT]
export const BLOBDRAW_WAN30_VT_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.WAN30_VT]
export const BLOBDRAW_SD25_TW_A_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD25_TW_A]
export const BLOBDRAW_SD25_AP_A_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD25_AP_A]
export const BLOBDRAW_SD25_BO_A_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD25_BO_A]
export const BLOBDRAW_DD25_3010_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.DD_2_5_3010]
export const BLOBDRAW_MINIMAX_H3_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MINIMAX_H3]
export const BLOBDRAW_WAN30_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.WAN_3_0_VIDEO]
export const BLOBDRAW_MM25_900_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MM_2_5_900]
export const BLOBDRAW_MM25_301010_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MM_2_5_301010]
export const BLOBDRAW_HSS20_933_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.HSS_SD_2_0_933]
export const BLOBDRAW_HSS25_301010_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.HSS_SD_2_5_301010]
export const BLOBDRAW_PP25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.PP_2_5_900]
export const BLOBDRAW_MJ25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MJ_2_5_900]
export const BLOBDRAW_WW25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.WW_2_5_301010]
export const BLOBDRAW_MW25_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.MW_SD_2_5_3010]
export const BLOBDRAW_SD25_10_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD_2_5_10]
export const BLOBDRAW_SD25_30_CREDIT_REF = BLOBDRAW_USER_CREDIT_COST[BLOBDRAW_VIDEO_MODELS.SD_2_5_30]
