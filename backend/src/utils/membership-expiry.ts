/** 学员账号有效期：到期后禁止登录 */

export function parseMembershipExpiresAt(
  raw: unknown,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw == null || raw === false) return { ok: true, value: null }
  const s = String(raw).trim()
  if (!s || s === 'null' || s === 'none' || s === 'unlimited') return { ok: true, value: null }
  const t = Date.parse(s)
  if (!Number.isFinite(t)) return { ok: false, error: '到期时间格式不正确' }
  return { ok: true, value: new Date(t).toISOString() }
}

export function isMembershipExpired(
  expiresAt?: string | null,
  role?: string | null,
): boolean {
  if (String(role || '').toLowerCase() === 'admin') return false
  const raw = String(expiresAt || '').trim()
  if (!raw) return false
  const t = Date.parse(raw)
  return Number.isFinite(t) && t <= Date.now()
}

export function membershipExpiryPublic(expiresAt?: string | null, role?: string | null) {
  const raw = String(expiresAt || '').trim() || null
  const expired = isMembershipExpired(raw, role)
  const status = !raw ? 'unlimited' : expired ? 'expired' : 'active'
  return {
    membership_expires_at: raw,
    membership_expired: expired,
    membership_status: status as 'unlimited' | 'expired' | 'active',
  }
}
