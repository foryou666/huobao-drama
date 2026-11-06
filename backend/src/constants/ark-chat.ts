import { SEEDANCE_ARK_BASE_URL } from './seedance.js'

/** 剧本助手：火山方舟 Chat（hanqiaoyuan） */
export const ARK_CHAT_BASE_URL = SEEDANCE_ARK_BASE_URL
export const ARK_CHAT_ACCOUNT = 'hanqiaoyuan'
export const ARK_CHAT_ENV_KEY_NAME = 'huoshankey_hanqiaoyuan'

/** DeepSeek V4.1 Flash 经济版 */
export const ARK_CHAT_MODEL = 'deepseek-v4-1-flash-economy-261017'
export const ARK_CHAT_MODEL_FALLBACKS = [
  'deepseek-v4-1-flash-economy-261017',
] as const

/** 看图分析：方舟视觉模型（同一 hanqiaoyuan 密钥）；可用 ARK_VISION_MODEL 覆盖 */
export const ARK_VISION_MODELS = [
  String(process.env.ARK_VISION_MODEL || '').trim(),
  'doubao-seed-1-6-vision-250815',
  'doubao-seed-1.6-vision',
  'doubao-1-5-vision-pro-32k-250115',
  'doubao-1-5-vision-lite-250315',
].filter(Boolean)

export const ARK_CHAT_MAX_OUTPUT_TOKENS = 8192
export const ARK_CHAT_TIMEOUT_MS = 90_000
export const ARK_CHAT_HISTORY_TURNS = 40
export const ARK_CHAT_MESSAGE_CLIP = 12_000
export const ARK_CHAT_USER_INPUT_MAX = 16_000
