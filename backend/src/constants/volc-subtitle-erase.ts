/**
 * 火山官方 · 字幕擦除精细版（AI MediaKit / LAS）
 * 注意：这不是方舟 Seedance 的 ark- API Key，也不是 RunningHub Key。
 */
export const VOLC_MEDIAKIT_API_BASE = 'https://amk.cn-beijing.volces.com'
export const VOLC_MEDIAKIT_ERASE_PRO_PATH = '/api/v1/tools/erase-video-subtitle-pro'
/** 画质增强（大模型版 / 生成式） */
export const VOLC_MEDIAKIT_ENHANCE_GENERATIVE_PATH = '/api/v1/tools/enhance-video-generative'
export const VOLC_MEDIAKIT_QUERY_TASK_PATH = '/api/v1/tasks'
export const VOLC_MEDIAKIT_DOCS_URL =
  'https://console.volcengine.com/imp/ai-mediakit/settings'

/** LAS 在线算子（同能力备用） */
export const VOLC_LAS_API_BASE = 'https://operator.las.cn-beijing.volces.com'
export const VOLC_LAS_SUBMIT_PATH = '/api/v1/submit'
export const VOLC_LAS_POLL_PATH = '/api/v1/poll'
export const VOLC_LAS_OPERATOR_ID = 'las_subtitle_erase_pro'
export const VOLC_LAS_OPERATOR_VERSION = 'v1'

export const VOLC_OFFICIAL_SUBTITLE_ERASE_PROVIDER = 'volc_mediakit_subtitle_erase_pro'
/** 兼容历史任务 instance_type（原 RunningHub 转发名） */
export const VOLC_OFFICIAL_SUBTITLE_ERASE_INSTANCE_TYPE = 'runninghub_volc_subtitle_erase_pro' as const
