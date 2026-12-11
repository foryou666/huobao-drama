import { createHash, randomBytes } from 'crypto'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { now } from '../utils/response.js'
import { hashPassword } from '../utils/password.js'
import { ensureUserPersonalTeam } from './teams.js'
import { getUserBalance, grantCredits, listCreditTransactions } from './credits.js'
import { signUserToken, type AuthUser } from '../middleware/auth.js'

export type PartnerRow = typeof schema.partners.$inferSelect
export type PartnerTokenRow = typeof schema.partnerApiTokens.$inferSelect

const TOKEN_PREFIX = 'pk_'

export function hashPartnerToken(raw: string) {
  return createHash('sha256').update(String(raw)).digest('hex')
}

export function generatePartnerToken() {
  const secret = randomBytes(32).toString('hex')
  const raw = `${TOKEN_PREFIX}${secret}`
  return {
    raw,
    prefix: raw.slice(0, 11),
    hash: hashPartnerToken(raw),
  }
}

export function getPublicBaseUrl() {
  return String(process.env.PUBLIC_BASE_URL || process.env.APP_PUBLIC_URL || 'https://ai.weikuaiche.cn')
    .trim()
    .replace(/\/+$/, '')
}

export function getInternalApiBase() {
  return String(process.env.INTERNAL_API_BASE || `http://127.0.0.1:${process.env.PORT || 5679}`)
    .trim()
    .replace(/\/+$/, '')
}

export function publicMediaUrl(input?: string | null) {
  const raw = String(input || '').trim()
  if (!raw) return null
  // data:/asset: 必须原样返回；否则会拼成 https://host/data:image... 导致上游拒收
  if (/^(data:|asset:)/i.test(raw)) return raw
  if (/^https?:\/\//i.test(raw)) {
    // 容错：历史错误拼接 https://host/data:... → 还原为 data:
    const stripped = raw.replace(/^https?:\/\/[^/]+\/+(?=data:)/i, '')
    return stripped.startsWith('data:') ? stripped : raw
  }
  const path = raw.replace(/^\/+/, '')
  return `${getPublicBaseUrl()}/${path}`
}

function partnerUsername(code: string) {
  return `partner_${code}`
}

export function getPartnerById(id: number) {
  const [row] = db.select().from(schema.partners).where(eq(schema.partners.id, id)).all()
  return row || null
}

export function getPartnerByCode(code: string) {
  const [row] = db.select().from(schema.partners).where(eq(schema.partners.code, code)).all()
  return row || null
}

export function getPartnerByUserId(userId: number) {
  const [row] = db.select().from(schema.partners).where(eq(schema.partners.userId, userId)).all()
  return row || null
}

export function listPartners() {
  return db.select().from(schema.partners).orderBy(desc(schema.partners.id)).all()
}

export function partnerAuthUser(partner: PartnerRow): AuthUser | null {
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, partner.userId)).all()
  if (!user || !user.isActive) return null
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName || user.username,
    role: 'partner',
  }
}

export function serializePartner(partner: PartnerRow) {
  const [user] = db.select().from(schema.users).where(eq(schema.users.id, partner.userId)).all()
  return {
    id: partner.id,
    code: partner.code,
    name: partner.name,
    user_id: partner.userId,
    drama_id: partner.dramaId,
    site_name: partner.siteName,
    logo_url: partner.logoUrl,
    public_base_url: partner.publicBaseUrl,
    is_active: Boolean(partner.isActive),
    credits_balance: getUserBalance(partner.userId),
    username: user?.username || null,
    created_at: partner.createdAt,
    updated_at: partner.updatedAt,
  }
}

function ensurePartnerDrama(partnerId: number, userId: number, name: string, teamId: number) {
  const existing = getPartnerById(partnerId)
  if (existing?.dramaId) {
    const [drama] = db.select().from(schema.dramas).where(eq(schema.dramas.id, existing.dramaId)).all()
    if (drama && !drama.deletedAt) return drama.id
  }
  const ts = now()
  const res = db.insert(schema.dramas).values({
    title: `[合作商] ${name}`,
    description: `合作商成片归属剧本（partner#${partnerId}）`,
    genre: 'partner',
    style: 'realistic',
    status: 'draft',
    metadata: JSON.stringify({ partner_id: partnerId, kind: 'partner_vault' }),
    teamId,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const dramaId = Number(res.lastInsertRowid)
  db.insert(schema.episodes).values({
    dramaId,
    episodeNumber: 1,
    title: '第1集',
    content: '',
    scriptContent: '',
    status: 'draft',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  db.update(schema.partners)
    .set({ dramaId, updatedAt: ts })
    .where(eq(schema.partners.id, partnerId))
    .run()
  return dramaId
}

export function createPartner(input: {
  code: string
  name: string
  siteName?: string | null
  logoUrl?: string | null
  publicBaseUrl?: string | null
  initialCredits?: number
  password?: string
}) {
  const code = String(input.code || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
  if (!code || code.length < 2) throw new Error('code 至少 2 位，仅字母数字下划线短横线')
  const name = String(input.name || '').trim()
  if (!name) throw new Error('name 必填')
  if (getPartnerByCode(code)) throw new Error('合作商 code 已存在')

  const username = partnerUsername(code)
  const [dup] = db.select().from(schema.users).where(eq(schema.users.username, username)).all()
  if (dup) throw new Error(`用户名 ${username} 已存在`)

  const ts = now()
  const password = String(input.password || randomBytes(12).toString('base64url'))
  const userRes = db.insert(schema.users).values({
    username,
    passwordHash: hashPassword(password),
    displayName: name,
    role: 'partner',
    isActive: true,
    creditsBalance: 0,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const userId = Number(userRes.lastInsertRowid)
  const teamId = ensureUserPersonalTeam(userId, name)

  const partnerRes = db.insert(schema.partners).values({
    code,
    name,
    userId,
    siteName: input.siteName?.trim() || name,
    logoUrl: input.logoUrl?.trim() || null,
    publicBaseUrl: input.publicBaseUrl?.trim() || null,
    isActive: true,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  const partnerId = Number(partnerRes.lastInsertRowid)
  const dramaId = ensurePartnerDrama(partnerId, userId, name, teamId)

  const initial = Math.floor(Number(input.initialCredits || 0))
  if (initial > 0) {
    grantCredits(userId, initial, userId, `合作商 ${code} 初始批发积分`)
  }

  const partner = getPartnerById(partnerId)!
  return {
    partner: serializePartner({ ...partner, dramaId }),
    wallet_password: password,
  }
}

export function updatePartner(
  id: number,
  patch: {
    name?: string
    siteName?: string | null
    logoUrl?: string | null
    publicBaseUrl?: string | null
    isActive?: boolean
  },
) {
  const partner = getPartnerById(id)
  if (!partner) throw new Error('合作商不存在')
  const ts = now()
  db.update(schema.partners).set({
    name: patch.name != null ? String(patch.name).trim() || partner.name : partner.name,
    siteName: patch.siteName !== undefined ? (patch.siteName?.trim() || null) : partner.siteName,
    logoUrl: patch.logoUrl !== undefined ? (patch.logoUrl?.trim() || null) : partner.logoUrl,
    publicBaseUrl: patch.publicBaseUrl !== undefined ? (patch.publicBaseUrl?.trim() || null) : partner.publicBaseUrl,
    isActive: patch.isActive !== undefined ? !!patch.isActive : partner.isActive,
    updatedAt: ts,
  }).where(eq(schema.partners.id, id)).run()

  if (patch.isActive === false) {
    db.update(schema.users).set({ isActive: false, updatedAt: ts }).where(eq(schema.users.id, partner.userId)).run()
  } else if (patch.isActive === true) {
    db.update(schema.users).set({ isActive: true, updatedAt: ts }).where(eq(schema.users.id, partner.userId)).run()
  }
  return serializePartner(getPartnerById(id)!)
}

export function issuePartnerToken(partnerId: number, name = 'default') {
  const partner = getPartnerById(partnerId)
  if (!partner) throw new Error('合作商不存在')
  if (!partner.isActive) throw new Error('合作商已停用')
  const token = generatePartnerToken()
  const ts = now()
  const res = db.insert(schema.partnerApiTokens).values({
    partnerId,
    name: String(name || 'default').trim() || 'default',
    tokenPrefix: token.prefix,
    tokenHash: token.hash,
    createdAt: ts,
  }).run()
  return {
    id: Number(res.lastInsertRowid),
    partner_id: partnerId,
    name: String(name || 'default').trim() || 'default',
    token: token.raw,
    token_prefix: token.prefix,
    created_at: ts,
  }
}

export function listPartnerTokens(partnerId: number) {
  return db.select().from(schema.partnerApiTokens)
    .where(eq(schema.partnerApiTokens.partnerId, partnerId))
    .orderBy(desc(schema.partnerApiTokens.id))
    .all()
    .map((t) => ({
      id: t.id,
      partner_id: t.partnerId,
      name: t.name,
      token_prefix: t.tokenPrefix,
      last_used_at: t.lastUsedAt,
      revoked_at: t.revokedAt,
      created_at: t.createdAt,
      is_active: !t.revokedAt,
    }))
}

export function revokePartnerToken(partnerId: number, tokenId: number) {
  const [row] = db.select().from(schema.partnerApiTokens)
    .where(and(eq(schema.partnerApiTokens.id, tokenId), eq(schema.partnerApiTokens.partnerId, partnerId)))
    .all()
  if (!row) throw new Error('Token 不存在')
  if (row.revokedAt) return { id: row.id, revoked_at: row.revokedAt }
  const ts = now()
  db.update(schema.partnerApiTokens)
    .set({ revokedAt: ts })
    .where(eq(schema.partnerApiTokens.id, tokenId))
    .run()
  return { id: row.id, revoked_at: ts }
}

export type PartnerAuthContext = {
  partner: PartnerRow
  token: PartnerTokenRow
  user: AuthUser
}

export function resolvePartnerToken(rawToken: string): PartnerAuthContext | null {
  const raw = String(rawToken || '').trim()
  if (!raw.startsWith(TOKEN_PREFIX) || raw.length < 20) return null
  const hash = hashPartnerToken(raw)
  const [token] = db.select().from(schema.partnerApiTokens)
    .where(and(eq(schema.partnerApiTokens.tokenHash, hash), isNull(schema.partnerApiTokens.revokedAt)))
    .all()
  if (!token) return null
  const partner = getPartnerById(token.partnerId)
  if (!partner || !partner.isActive) return null
  const user = partnerAuthUser(partner)
  if (!user) return null
  db.update(schema.partnerApiTokens)
    .set({ lastUsedAt: now() })
    .where(eq(schema.partnerApiTokens.id, token.id))
    .run()
  return { partner, token, user }
}

export function findPartnerJobByIdempotency(partnerId: number, key: string) {
  const idem = String(key || '').trim()
  if (!idem) return null
  const [row] = db.select().from(schema.partnerJobs)
    .where(and(eq(schema.partnerJobs.partnerId, partnerId), eq(schema.partnerJobs.idempotencyKey, idem)))
    .all()
  return row || null
}

export function recordPartnerJob(input: {
  partnerId: number
  partnerUserId: string
  idempotencyKey?: string | null
  resourceType: string
  resourceId: number
  requestMeta?: Record<string, unknown> | null
}) {
  const ts = now()
  const res = db.insert(schema.partnerJobs).values({
    partnerId: input.partnerId,
    partnerUserId: String(input.partnerUserId || '').trim() || 'unknown',
    idempotencyKey: input.idempotencyKey?.trim() || null,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    requestMeta: input.requestMeta ? JSON.stringify(input.requestMeta) : null,
    createdAt: ts,
  }).run()
  return Number(res.lastInsertRowid)
}

export function getPartnerJobForResource(partnerId: number, resourceType: string, resourceId: number) {
  const [row] = db.select().from(schema.partnerJobs)
    .where(and(
      eq(schema.partnerJobs.partnerId, partnerId),
      eq(schema.partnerJobs.resourceType, resourceType),
      eq(schema.partnerJobs.resourceId, resourceId),
    ))
    .all()
  return row || null
}

export async function signPartnerWalletJwt(user: AuthUser) {
  return signUserToken(user)
}

export function partnerBalance(partner: PartnerRow) {
  return { balance: getUserBalance(partner.userId), user_id: partner.userId }
}

export function partnerTransactions(partner: PartnerRow, limit = 50, offset = 0) {
  return listCreditTransactions({ userIds: [partner.userId], limit, offset })
}

export function serializePartnerVideo(
  row: typeof schema.videoGenerations.$inferSelect,
  extra?: { partner_user_id?: string | null; partner_id?: number | null },
) {
  const media = publicMediaUrl(row.localPath) || publicMediaUrl(row.videoUrl) || publicMediaUrl(row.minioUrl)
  return {
    id: row.id,
    status: row.status,
    model: row.model,
    provider: row.provider,
    duration: row.duration,
    resolution: row.resolution,
    aspect_ratio: row.aspectRatio,
    drama_id: row.dramaId,
    video_url: media,
    local_path: row.localPath,
    error_msg: row.errorMsg,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    completed_at: row.completedAt,
    partner_id: extra?.partner_id ?? null,
    partner_user_id: extra?.partner_user_id ?? null,
  }
}
