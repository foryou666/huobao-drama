import { getUserTeams } from '../services/teams.js'

/** 与即梦 bootstrap 一致：团队名匹配 lingjing / 灵境 */
export const LINGJING_TEAM_NAME_RE = /lingjing|灵境/i

export function isLingjingTeamName(name?: string | null): boolean {
  return LINGJING_TEAM_NAME_RE.test(String(name || ''))
}

/** 通道11 / 通道12：用户任意所属团队名为 lingjing/灵境 即可（不要求当前激活团队） */
export function userCanUseBlobdrawChannel(userId?: number | null): boolean {
  const id = Number(userId)
  if (!Number.isFinite(id) || id <= 0) return false
  return getUserTeams(id).some(t => isLingjingTeamName(t.name))
}

/** 通道12 与通道11 同口径：仅 lingjing / 灵境 团队 */
export function userCanUseComfyH3Channel(userId?: number | null): boolean {
  return userCanUseBlobdrawChannel(userId)
}
