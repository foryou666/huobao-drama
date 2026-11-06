/**
 * 对他人成片做脱敏，只保留可播媒体与版式字段。
 * 非管理员一律脱敏：可看团队成片，但不能复用/抄袭他人提示词。
 */
import type { AuthUser } from '../middleware/auth.js'

/** 是否应对「他人」生成记录隐藏提示词 / 模型 / 操作人等内部字段 */
export function viewerMustRedactOthersGenerationMeta(user: AuthUser): boolean {
  if (!user?.id || user.role === 'admin') return false
  return true
}

const REDACTED_STRING_KEYS = [
  'prompt',
  'model',
  'provider',
  'task_id',
  'taskId',
  'error_msg',
  'errorMsg',
  'drama_title',
  'dramaTitle',
  'episode_title',
  'episodeTitle',
  'storyboard_title',
  'storyboardTitle',
  'operator_name',
  'operatorName',
  'username',
  'display_name',
  'displayName',
  'reference_mode',
  'referenceMode',
] as const

const REDACTED_NULL_KEYS = [
  'drama_id',
  'dramaId',
  'storyboard_id',
  'storyboardId',
  'episode_id',
  'episodeId',
  'episode_number',
  'episodeNumber',
  'storyboard_number',
  'storyboardNumber',
  'operator_id',
  'operatorId',
] as const

const REDACTED_EMPTY_ARRAY_KEYS = [
  'reference_images',
  'referenceImages',
  'reference_videos',
  'referenceVideos',
  'reference_audios',
  'referenceAudios',
] as const

/** 就地脱敏一条列表/详情记录（snake 或 camel 均可） */
export function redactOthersGenerationMeta<T extends Record<string, unknown>>(item: T): T {
  const next = { ...item } as Record<string, unknown>
  for (const key of REDACTED_STRING_KEYS) {
    if (key in next) next[key] = null
  }
  for (const key of REDACTED_NULL_KEYS) {
    if (key in next) next[key] = null
  }
  for (const key of REDACTED_EMPTY_ARRAY_KEYS) {
    if (key in next) next[key] = []
  }
  if ('storyboard_exists' in next) next.storyboard_exists = false
  if ('storyboardExists' in next) next.storyboardExists = false
  return next as T
}
