/**
 * 通道11 · BlobDraw 语言模型（剧本助手）
 * GET /models → type=language；POST /generations type=language
 */

export const BLOBDRAW_LANGUAGE_TYPE = 'language' as const

export const BLOBDRAW_LANGUAGE_MODELS = {
  DEEPSEEK_V41_FLASH: 'deepseek-v4.1-flash',
} as const

export type BlobdrawLanguageModel =
  (typeof BLOBDRAW_LANGUAGE_MODELS)[keyof typeof BLOBDRAW_LANGUAGE_MODELS]

export const BLOBDRAW_DEFAULT_LANGUAGE_MODEL = BLOBDRAW_LANGUAGE_MODELS.DEEPSEEK_V41_FLASH

/** 上游数字 ID（可由 /models 覆盖） */
export const BLOBDRAW_LANGUAGE_UPSTREAM_IDS: Record<BlobdrawLanguageModel, number> = {
  [BLOBDRAW_LANGUAGE_MODELS.DEEPSEEK_V41_FLASH]: 255,
}

/** 与上游校验一致：提示词须为 1～10000 字符 */
export const BLOBDRAW_LANGUAGE_PROMPT_MAX = 10000
export const BLOBDRAW_LANGUAGE_POLL_INTERVAL_MS = 1200
export const BLOBDRAW_LANGUAGE_POLL_MAX_MS = 90_000
