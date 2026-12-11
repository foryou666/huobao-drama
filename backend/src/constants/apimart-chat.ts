/** 剧本助手：APIMart DeepSeek 多轮 Chat Completions */

export const APIMART_CHAT_MODEL = 'deepseek-v4.1-flash'
export const APIMART_CHAT_MODEL_FALLBACKS = [
  'deepseek-v4.1-flash',
  'deepseek-v4-flash',
] as const

/** 带图时仍走 APIMart；先试 DeepSeek，不行再换网关里能看图的模型 */
export const APIMART_VISION_MODELS = [
  'deepseek-v4.1-flash',
  'deepseek-v4-flash',
  'gemini-3.5-flash',
  'chatgpt-4o-latest',
] as const

/** 模型理论上限约 384k；站内默认 32k，减轻整集分镜截断，仍控成本 */
export const APIMART_CHAT_MAX_OUTPUT_TOKENS = 32_768
export const APIMART_CHAT_TIMEOUT_MS = 180_000
export const APIMART_CHAT_HISTORY_TURNS = 40
export const APIMART_CHAT_MESSAGE_CLIP = 12_000
export const APIMART_CHAT_USER_INPUT_MAX = 16_000
