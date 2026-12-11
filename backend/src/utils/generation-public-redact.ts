/**
 * 对他人成片做脱敏，只保留可播媒体与版式字段。
 * 普通队员：可看团队成片，但不能复用/抄袭他人提示词。
 * 本站管理员、团队负责人（owner/admin）：可看提示词与模型。
 */
import type { AuthUser } from '../middleware/auth.js'
import { canManageTeamMembers, getUserTeams } from '../services/teams.js'

export type RedactViewerOpts = {
  /** 当前「查看全部」所在团队；负责人可看该队成员提示词/模型 */
  activeTeamId?: number | null
}

/** 是否应对「他人」生成记录隐藏提示词 / 模型等内部字段 */
export function viewerMustRedactOthersGenerationMeta(
  user: AuthUser,
  opts?: RedactViewerOpts,
): boolean {
  if (!user?.id || user.role === 'admin') return false
  const teamId = Number(opts?.activeTeamId)
  if (Number.isFinite(teamId) && teamId > 0 && canManageTeamMembers(user.id, teamId)) {
    return false
  }
  // 无活跃团队上下文时：任一团队的负责人也不脱敏（便于团长切到「全部」）
  if (opts?.activeTeamId == null) {
    const teams = getUserTeams(user.id)
    if (teams.some((t) => t.role === 'owner' || t.role === 'admin')) return false
  }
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
  // 团队「查看全部」需保留操作人，便于区分谁的成片；提示词/模型仍脱敏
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
