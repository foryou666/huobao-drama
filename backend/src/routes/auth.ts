import { Hono } from 'hono'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { randomInt } from 'crypto'
import { db, schema } from '../db/index.js'
import { success, badRequest, unauthorized, serverError, now } from '../utils/response.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import { signUserToken, requireAuth, type AuthVariables } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import { getUserBalance, ensureUserCredits } from '../services/credits.js'
import { getUserTeams, ensureUserPersonalTeam, canEnterReview } from '../services/teams.js'
import { isCampTeamName } from '../services/comic-course.js'
import { getClientIp } from '../utils/client-ip.js'
import {
  createUserLoginSession,
  getUserAuthEpoch,
  revokeUserLoginSession,
} from '../services/user-login-sessions.js'
import { evaluateLoginIpAccess } from '../utils/login-ip.js'
import { isAliyunSmsConfigured, sendAliyunSmsCode } from '../services/aliyun-sms.js'
import { normalizeAccessTier } from '../utils/access-tier.js'
import {
  isSpecialOfferInviteCode,
  SPECIAL_OFFER_SIGNUP_SOURCE,
  specialChannelsForSignup,
} from '../constants/special-offer-invite.js'
import {
  API_INVITE_SIGNUP_SOURCE,
  API_INVITE_WELCOME_CREDITS,
  isApiInviteCode,
  isApiInviteSignupSource,
} from '../constants/api-invite.js'
import {
  isWorkbuddyConnectorInvite,
  WORKBUDDY_SIGNUP_SOURCE,
} from '../constants/workbuddy-invite.js'
import { isMembershipExpired } from '../utils/membership-expiry.js'
import {
  getUserEnabledVideoChannels,
  isStudioOnlyEnabledChannels,
} from '../services/user-enabled-video-channels.js'
import { provisionApiInviteUser } from '../services/api-invite.js'

const PHONE_RE = /^1[3-9]\d{9}$/
const CODE_TTL_MS = 5 * 60 * 1000
const SEND_COOLDOWN_MS = 60 * 1000
const MAX_VERIFY_ATTEMPTS = 5
/** 全站开放手机号注册（婚礼微电影、企业微短剧和主站共用） */
const PUBLIC_REGISTRATION_ENABLED = true
/** 同一 IP 每小时最多发短信次数（防刷） */
const SMS_IP_HOURLY_LIMIT = 20
const smsIpHits = new Map<string, number[]>()

function checkSmsIpAllowed(ip: string): string | null {
  const key = ip || 'unknown'
  const nowMs = Date.now()
  const windowMs = 60 * 60 * 1000
  const prev = (smsIpHits.get(key) || []).filter((t) => nowMs - t < windowMs)
  smsIpHits.set(key, prev)
  if (prev.length >= SMS_IP_HOURLY_LIMIT) {
    return '发送过于频繁，请稍后再试'
  }
  return null
}

function recordSmsIpHit(ip: string) {
  const key = ip || 'unknown'
  const nowMs = Date.now()
  const windowMs = 60 * 60 * 1000
  const prev = (smsIpHits.get(key) || []).filter((t) => nowMs - t < windowMs)
  prev.push(nowMs)
  smsIpHits.set(key, prev)
}

function registrationAccess(body: Record<string, unknown>):
  | { ok: true, viaInvite: boolean, viaApiInvite: boolean, viaWorkbuddy: boolean }
  | { ok: false, message: string } {
  const raw = body.invite_code ?? body.invite
  if (String(raw || '').trim()) {
    if (isWorkbuddyConnectorInvite(raw)) {
      return { ok: true, viaInvite: false, viaApiInvite: false, viaWorkbuddy: true }
    }
    if (isApiInviteCode(raw)) {
      return { ok: true, viaInvite: false, viaApiInvite: true, viaWorkbuddy: false }
    }
    if (!isSpecialOfferInviteCode(raw)) return { ok: false, message: '注册链接无效' }
    return { ok: true, viaInvite: true, viaApiInvite: false, viaWorkbuddy: false }
  }
  if (!PUBLIC_REGISTRATION_ENABLED) {
    return { ok: false, message: '暂不开放注册，请联系管理员开通账号' }
  }
  return { ok: true, viaInvite: false, viaApiInvite: false, viaWorkbuddy: false }
}

function resolveSignupSource(access: {
  viaInvite: boolean
  viaApiInvite: boolean
  viaWorkbuddy: boolean
}): string | null {
  if (access.viaWorkbuddy) return WORKBUDDY_SIGNUP_SOURCE
  if (access.viaApiInvite) return API_INVITE_SIGNUP_SOURCE
  if (access.viaInvite) return SPECIAL_OFFER_SIGNUP_SOURCE
  return null
}

export function buildAuthUserPayload(row: typeof schema.users.$inferSelect) {
  ensureUserCredits(row.id)
  ensureUserPersonalTeam(row.id, row.displayName || row.username)
  const teams = getUserTeams(row.id)
  const accessTier = row.role === 'admin' ? 'full' : normalizeAccessTier(row.accessTier)
  const enabledChannels = row.role === 'admin' ? null : getUserEnabledVideoChannels(row.id)
  const studioOnlyCustom = isStudioOnlyEnabledChannels(enabledChannels)
  const studioOnly = studioOnlyCustom == null ? accessTier === 'public' : studioOnlyCustom
  const specialChannels = specialChannelsForSignup({
    role: row.role,
    signupSource: row.signupSource,
    enabledChannels,
  })
  const payload = {
    id: row.id,
    username: row.username,
    display_name: row.displayName || row.username,
    role: row.role as 'admin' | 'user',
    access_tier: accessTier,
    studio_only: studioOnly,
    enabled_video_channels: enabledChannels,
    credits_balance: getUserBalance(row.id),
    teams,
    active_team_id: teams[0]?.id ?? null,
    can_use_funshion: true,
    can_use_review: canEnterReview(row.id, row.role),
    can_use_special_offer: specialChannels.special,
    can_use_special_offer_2: specialChannels.special2,
    can_access_camp_course: row.role === 'admin' || teams.some((t) => isCampTeamName(t.name)),
    signup_source: row.signupSource || null,
    is_api_user: isApiInviteSignupSource(row.signupSource),
    created_at: row.createdAt,
  }
  return payload
}

function userPayload(row: typeof schema.users.$inferSelect) {
  return buildAuthUserPayload(row)
}

function normalizePhone(raw: unknown): string {
  return String(raw || '').trim().replace(/\s+/g, '')
}

const app = new Hono<{ Variables: AuthVariables }>()

/** GET /auth/invite/:code — 专用注册链接是否有效（不要求登录） */
app.get('/invite/:code', (c) => {
  const code = c.req.param('code')
  if (
    !isSpecialOfferInviteCode(code)
    && !isApiInviteCode(code)
    && !isWorkbuddyConnectorInvite(code)
  ) {
    return badRequest(c, '注册链接无效')
  }
  const kind = isApiInviteCode(code)
    ? 'api_invite'
    : (isWorkbuddyConnectorInvite(code) ? 'workbuddy' : 'special_invite')
  return success(c, { valid: true, kind })
})

/** POST /auth/sms/send — 发送注册验证码 */
app.post('/sms/send', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const access = registrationAccess(body)
  if (!access.ok) return badRequest(c, access.message)
  if (!isAliyunSmsConfigured()) {
    return serverError(c, '短信服务未配置，请联系管理员')
  }

  const phone = normalizePhone(body.phone)
  const purpose = String(body.purpose || 'register').trim() || 'register'
  if (!PHONE_RE.test(phone)) return badRequest(c, '请输入有效的手机号')
  if (purpose !== 'register') return badRequest(c, '不支持的验证码用途')

  const [existing] = db.select().from(schema.users).where(eq(schema.users.username, phone)).all()
  if (existing) return badRequest(c, '该手机号已注册，请直接登录')

  const clientIp = getClientIp(c)
  const ipDeny = checkSmsIpAllowed(clientIp)
  if (ipDeny) return badRequest(c, ipDeny)

  const [latest] = db
    .select()
    .from(schema.smsCodes)
    .where(and(eq(schema.smsCodes.phone, phone), eq(schema.smsCodes.purpose, purpose)))
    .orderBy(desc(schema.smsCodes.id))
    .limit(1)
    .all()

  if (latest) {
    const createdMs = Date.parse(latest.createdAt)
    if (Number.isFinite(createdMs) && Date.now() - createdMs < SEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((SEND_COOLDOWN_MS - (Date.now() - createdMs)) / 1000)
      return badRequest(c, `请 ${waitSec} 秒后再试`)
    }
  }

  const code = String(randomInt(100000, 1000000))
  const ts = now()
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString()

  try {
    await sendAliyunSmsCode(phone, code)
  } catch (e) {
    const msg = e instanceof Error ? e.message : '短信发送失败'
    console.error('[sms] send failed', phone, msg)
    return serverError(c, msg.includes('频率') || msg.includes('限流') ? msg : '短信发送失败，请稍后重试')
  }

  recordSmsIpHit(clientIp)
  db.insert(schema.smsCodes).values({
    phone,
    purpose,
    codeHash: hashPassword(code),
    expiresAt,
    consumedAt: null,
    attempts: 0,
    createdAt: ts,
  }).run()

  return success(c, { cooldown_seconds: Math.floor(SEND_COOLDOWN_MS / 1000) })
})

/** POST /auth/register — 手机号 + 验证码注册（用户名=手机号） */
app.post('/register', async (c) => {
  const body = await c.req.json().catch(() => ({}))
  const access = registrationAccess(body)
  if (!access.ok) return badRequest(c, access.message)
  const phone = normalizePhone(body.phone || body.username)
  const smsCode = String(body.sms_code || body.code || '').trim()
  const password = String(body.password || '')
  const displayName = String(body.display_name || body.displayName || '').trim()

  if (!PHONE_RE.test(phone)) return badRequest(c, '请输入有效的手机号')
  if (!displayName) return badRequest(c, '请填写昵称')
  if (displayName.length > 32) return badRequest(c, '昵称最多 32 个字')
  if (!/^\d{4,8}$/.test(smsCode)) return badRequest(c, '请输入验证码')
  if (password.length < 6) return badRequest(c, '密码至少 6 位')

  const [existing] = db.select().from(schema.users).where(eq(schema.users.username, phone)).all()
  if (existing) return badRequest(c, '该手机号已注册，请直接登录')

  const [row] = db
    .select()
    .from(schema.smsCodes)
    .where(and(
      eq(schema.smsCodes.phone, phone),
      eq(schema.smsCodes.purpose, 'register'),
      isNull(schema.smsCodes.consumedAt),
    ))
    .orderBy(desc(schema.smsCodes.id))
    .limit(1)
    .all()

  if (!row) return badRequest(c, '请先获取验证码')
  if (Date.parse(row.expiresAt) < Date.now()) return badRequest(c, '验证码已过期，请重新获取')
  if ((row.attempts || 0) >= MAX_VERIFY_ATTEMPTS) return badRequest(c, '验证码错误次数过多，请重新获取')

  if (!verifyPassword(smsCode, row.codeHash)) {
    db.update(schema.smsCodes)
      .set({ attempts: (row.attempts || 0) + 1 })
      .where(eq(schema.smsCodes.id, row.id))
      .run()
    return badRequest(c, '验证码错误')
  }

  const ts = now()
  const result = db.insert(schema.users).values({
    username: phone,
    passwordHash: hashPassword(password),
    displayName,
    role: 'user',
    isActive: true,
    creditsBalance: 0,
    accessTier: 'public',
    signupSource: resolveSignupSource(access),
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const userId = Number(result.lastInsertRowid)
  db.update(schema.smsCodes)
    .set({ consumedAt: ts })
    .where(eq(schema.smsCodes.id, row.id))
    .run()

  if (access.viaApiInvite) {
    try {
      provisionApiInviteUser(userId, userId)
    } catch (err) {
      console.error('[auth.register] api_invite provision failed', userId, err)
    }
  }

  const [created] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  if (!created) return serverError(c, '注册失败')

  const user = {
    id: created.id,
    username: created.username,
    displayName: created.displayName || created.username,
    role: created.role as 'admin' | 'user',
  }
  const clientIp = getClientIp(c)
  const session = createUserLoginSession({
    userId: created.id,
    ip: clientIp,
    userAgent: c.req.header('user-agent'),
  })
  const token = await signUserToken(user, {
    sessionId: session.id,
    authEpoch: getUserAuthEpoch(created.id),
  })
  const signupSource = resolveSignupSource(access)
  logActivity(user, {
    action: 'auth.register',
    summary: access.viaApiInvite ? 'API邀请注册' : '手机号注册',
    metadata: {
      phone,
      signup_source: signupSource,
      session_id: session.id,
    },
  })

  void import('../services/ops-notify.js').then(({ notifyUserRegistered }) => notifyUserRegistered({
    userId: created.id,
    username: created.username,
    displayName: created.displayName,
    signupSource,
  })).catch(() => {})

  return success(c, {
    token,
    user: userPayload(created),
    welcome_credits: access.viaApiInvite ? API_INVITE_WELCOME_CREDITS : 0,
  })
})

// POST /auth/login
app.post('/login', async (c) => {
  const body = await c.req.json()
  const username = String(body.username || '').trim()
  const password = String(body.password || '')
  if (!username || !password) return badRequest(c, '请输入用户名和密码')

  const [row] = db.select().from(schema.users).where(eq(schema.users.username, username)).all()
  if (!row || !verifyPassword(password, row.passwordHash)) {
    return unauthorized(c, '用户名或密码错误')
  }
  if (!row.isActive) {
    // 不暴露冻结状态，避免被探测账号是否存在/可用
    return unauthorized(c, '密码错误')
  }
  if (isMembershipExpired(row.membershipExpiresAt, row.role)) {
    return unauthorized(c, '已到有效期')
  }

  const clientIp = getClientIp(c)
  const ipDecision = evaluateLoginIpAccess({
    userId: row.id,
    role: row.role,
    userAllowedIpsRaw: row.allowedIps,
    clientIp,
  })
  if (!ipDecision.allowed) {
    logActivity(
      { id: row.id, username: row.username, displayName: row.displayName || row.username, role: row.role as 'admin' | 'user' },
      {
        action: 'auth.login_denied_ip',
        summary: `登录被拒：IP ${ipDecision.clientIp || '未知'}`,
        metadata: { client_ip: ipDecision.clientIp, reason: ipDecision.reason },
      },
    )
    return unauthorized(c, ipDecision.reason || '当前网络环境不允许登录')
  }

  const ts = now()
  db.update(schema.users).set({
    lastLoginAt: ts,
    lastLoginIp: clientIp || null,
    updatedAt: ts,
  }).where(eq(schema.users.id, row.id)).run()

  const user = {
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.username,
    role: row.role as 'admin' | 'user',
  }
  const session = createUserLoginSession({
    userId: row.id,
    ip: clientIp,
    userAgent: c.req.header('user-agent'),
  })
  const token = await signUserToken(user, {
    sessionId: session.id,
    authEpoch: getUserAuthEpoch(row.id),
  })
  logActivity(user, {
    action: 'auth.login',
    summary: clientIp ? `用户登录（${clientIp}）` : '用户登录',
    metadata: {
      ...(clientIp ? { client_ip: clientIp } : {}),
      session_id: session.id,
    },
  })

  return success(c, {
    token,
    user: userPayload(row),
  })
})

// GET /auth/me
app.get('/me', requireAuth, async (c) => {
  const authUser = c.get('user')
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, authUser.id)).all()
  if (!row) return unauthorized(c, '用户不存在')
  return success(c, userPayload(row))
})

// POST /auth/logout — 退出当前设备会话
app.post('/logout', requireAuth, async (c) => {
  const authUser = c.get('user')
  if (authUser.sessionId) {
    revokeUserLoginSession({
      sessionId: authUser.sessionId,
      userId: authUser.id,
      revokedBy: authUser.id,
      reason: 'self_logout',
    })
  }
  logActivity(authUser, {
    action: 'auth.logout',
    summary: '用户退出登录',
    metadata: authUser.sessionId ? { session_id: authUser.sessionId } : undefined,
  })
  return success(c, { ok: true })
})

export default app
