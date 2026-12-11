import type { AuthUser } from '../middleware/auth.js'

/** 可查看其他用户的操作与积分轨迹，不能改账号 */
const USER_TRAIL_VIEW_USERNAMES = new Set(['qiao1'])

export function canViewUserTrails(user: Pick<AuthUser, 'role' | 'username'> | null | undefined): boolean {
  if (!user) return false
  if (user.role === 'admin') return true
  const username = String(user.username || '').trim().toLowerCase()
  return USER_TRAIL_VIEW_USERNAMES.has(username)
}
