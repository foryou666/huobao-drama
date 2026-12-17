import { Hono } from 'hono'
import { eq, desc, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { success, badRequest, created, now, notFound, forbidden } from '../utils/response.js'
import { hashPassword } from '../utils/password.js'
import { requireAuth, getAuthUser, signUserToken, type AuthVariables } from '../middleware/auth.js'
import { canViewUserTrails } from '../utils/user-trail-access.js'
import { listUserTrail, logActivity, type UserTrailKind } from '../services/activity.js'
import { getUserBalance } from '../services/credits.js'
import { getClientIp } from '../utils/client-ip.js'
import { isMembershipExpired } from '../utils/membership-expiry.js'
import { buildAuthUserPayload } from './auth.js'
import { addUserToTeam, ensureUserPersonalTeam, userHasTeamAccess } from '../services/teams.js'
import {
  deserializeAllowedIps,
  parseAllowedIpsInput,
  serializeAllowedIps,
  listTeamMemberUserIds,
} from '../utils/login-ip.js'
import {
  getUserChannelDiscounts,
  setUserChannelDiscounts,
  USER_DISCOUNT_CHANNEL_IDS,
  USER_DISCOUNT_CHANNEL_LABELS,
} from '../services/user-channel-discounts.js'
import {
  getUserEnabledVideoChannels,
  isStudioOnlyEnabledChannels,
  setUserEnabledVideoChannels,
  VIDEO_CHANNEL_ACCESS_OPTIONS,
} from '../services/user-enabled-video-channels.js'
import {
  adminGrantChannel10Membership,
  clearChannel10Membership,
  formatChannel10MembershipPublic,
} from '../services/channel10-membership.js'
import type { Channel10MemberTier } from '../constants/channel10-membership.js'
import {
  getUserCustomRechargeYuans,
  setUserCustomRechargeYuans,
} from '../services/user-custom-recharge.js'
import { saveUploadedFile } from '../utils/storage.js'
import {
  membershipExpiryPublic,
  parseMembershipExpiresAt,
} from '../utils/membership-expiry.js'
import {
  createUserLoginSession,
  getUserAuthEpoch,
  listUserLoginSessions,
  revokeAllUserLoginSessions,
  revokeUserLoginSession,
  toPublicLoginSession,
} from '../services/user-login-sessions.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAuth, async (c, next) => {
  const authUser = getAuthUser(c)
  if (authUser.role === 'admin') return next()
  if (canViewUserTrails(authUser) && c.req.method === 'GET') {
    const path = c.req.path || ''
    const listOk = /\/users\/?$/.test(path)
    const trailOk = /\/users\/\d+\/trail\/?$/.test(path)
    if (listOk || trailOk) return next()
  }
  return forbidden(c, '需要管理员权限')
})

/** 中国大陆身份证号：15 位或 18 位（末位可为 X） */
const ID_CARD_RE = /^(\d{15}|\d{17}[\dXx])$/

function normalizeIdCardNumber(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, '').toUpperCase()
}

function parseIdCardNumberInput(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = normalizeIdCardNumber(raw)
  if (!value) return { ok: true, value: null }
  if (!ID_CARD_RE.test(value)) return { ok: false, error: '身份证号格式不正确（须为 15 或 18 位）' }
  return { ok: true, value }
}

function userItem(r: typeof schema.users.$inferSelect) {
  const accessTier = r.role === 'admin' ? 'full' : (String(r.accessTier || 'full') === 'public' ? 'public' : 'full')
  const enabledChannels = r.role === 'admin' ? null : getUserEnabledVideoChannels(r.id)
  const studioOnlyCustom = isStudioOnlyEnabledChannels(enabledChannels)
  return {
    id: r.id,
    username: r.username,
    display_name: r.displayName,
    id_card_number: r.idCardNumber || null,
    id_card_image_path: r.idCardImagePath || null,
    ...membershipExpiryPublic(r.membershipExpiresAt, r.role),
    role: r.role,
    access_tier: accessTier,
    studio_only: studioOnlyCustom == null ? accessTier === 'public' : studioOnlyCustom,
    enabled_video_channels: enabledChannels,
    is_active: Boolean(r.isActive),
    credits_balance: getUserBalance(r.id),
    allowed_ips: deserializeAllowedIps(r.allowedIps),
    channel_discounts: getUserChannelDiscounts(r.id),
    channel10_membership: formatChannel10MembershipPublic(r.id),
    custom_recharge_yuans: getUserCustomRechargeYuans(r.id),
    signup_source: r.signupSource || null,
    is_api_user: String(r.signupSource || '') === 'api_invite',
    last_login_at: r.lastLoginAt,
    last_login_ip: r.lastLoginIp || null,
    created_at: r.createdAt,
  }
}

function userTrailListItem(r: typeof schema.users.$inferSelect) {
  return {
    id: r.id,
    username: r.username,
    display_name: r.displayName,
    role: r.role,
    is_active: Boolean(r.isActive),
    last_login_at: r.lastLoginAt,
  }
}

// GET /users
app.get('/', async (c) => {
  const activeOnly = c.req.query('active_only') === '1' || c.req.query('active_only') === 'true'
  let rows = db.select().from(schema.users).orderBy(desc(schema.users.id)).all()
  if (activeOnly) rows = rows.filter(r => r.isActive)
  const authUser = getAuthUser(c)
  const items = authUser.role === 'admin' ? rows.map(userItem) : rows.map(userTrailListItem)
  return success(c, { items })
})

// POST /users
app.post('/', async (c) => {
  const body = await c.req.json()
  const username = String(body.username || '').trim()
  const password = String(body.password || '')
  const displayName = String(body.display_name || body.displayName || body.real_name || body.realName || '').trim()
  const role = body.role === 'admin' ? 'admin' : 'user'
  if (!username || username.length < 2) return badRequest(c, '用户名至少 2 个字符')
  if (!displayName) return badRequest(c, '请填写姓名')
  if (displayName.length > 32) return badRequest(c, '姓名最多 32 个字')
  if (!password || password.length < 6) return badRequest(c, '密码至少 6 位')
  const idCardParsed = parseIdCardNumberInput(body.id_card_number ?? body.idCardNumber)
  if (!idCardParsed.ok) return badRequest(c, idCardParsed.error)
  const expiryParsed = parseMembershipExpiresAt(
    body.membership_expires_at === undefined && body.limit_expiry === false
      ? null
      : (body.membership_expires_at ?? body.membershipExpiresAt),
  )
  if (!expiryParsed.ok) return badRequest(c, expiryParsed.error)

  const existing = db.select().from(schema.users).where(eq(schema.users.username, username)).all()
  if (existing.length) return badRequest(c, '用户名已存在')

  const allowedIps = body.allowed_ips !== undefined
    ? serializeAllowedIps(parseAllowedIpsInput(body.allowed_ips))
    : null

  const ts = now()
  const res = db.insert(schema.users).values({
    username,
    passwordHash: hashPassword(password),
    displayName,
    idCardNumber: idCardParsed.value,
    membershipExpiresAt: expiryParsed.value,
    role,
    isActive: true,
    // 与短信注册一致：默认公开通道，仅「生成视频(新)」；需要完整通道时在设置里升权
    // 管理员账号始终完整通道
    accessTier: role === 'admin' || body.access_tier === 'full' ? 'full' : 'public',
    allowedIps,
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const [row] = db.select().from(schema.users).where(eq(schema.users.id, Number(res.lastInsertRowid))).all()
  const admin = getAuthUser(c)
  // 每人仅创建个人空间。加入共享团队必须显式传 team_id，或走「团队管理 → 添加成员」；
  // 禁止因管理员当前选中团队而自动塞人（否则普通用户会出现可切换到 lingjing 等团队）。
  ensureUserPersonalTeam(row.id, displayName)
  const requestedTeamId = body.team_id != null ? Number(body.team_id) : NaN
  const joinTeamId = Number.isFinite(requestedTeamId) && requestedTeamId > 0 ? requestedTeamId : null
  if (joinTeamId && (admin.role === 'admin' || userHasTeamAccess(admin.id, joinTeamId))) {
    addUserToTeam(joinTeamId, row.id, 'member')
  }
  logActivity(admin, {
    action: 'user.create',
    summary: `创建用户 ${username}`,
    resourceType: 'user',
    resourceId: row.id,
    metadata: { role, team_id: joinTeamId || null },
  })

  return created(c, userItem(row))
})

// POST /users/bulk-login-ips — 按团队批量写入成员个人 IP 白名单
app.post('/bulk-login-ips', async (c) => {
  const body = await c.req.json()
  const teamId = Number(body.team_id)
  if (!Number.isFinite(teamId) || teamId <= 0) return badRequest(c, '请选择团队')

  const [team] = db.select().from(schema.teams).where(eq(schema.teams.id, teamId)).all()
  if (!team) return notFound(c, '团队不存在')

  const allowedIps = serializeAllowedIps(parseAllowedIpsInput(body.allowed_ips))
  const mode = body.mode === 'merge' ? 'merge' : 'set'
  const alsoSetTeam = body.also_set_team !== false

  const memberIds = listTeamMemberUserIds(teamId)
  const ts = now()
  let updated = 0

  if (alsoSetTeam) {
    db.update(schema.teams).set({ allowedIps, updatedAt: ts }).where(eq(schema.teams.id, teamId)).run()
  }

  if (memberIds.length) {
    if (mode === 'set') {
      db.update(schema.users)
        .set({ allowedIps, updatedAt: ts })
        .where(inArray(schema.users.id, memberIds))
        .run()
      updated = memberIds.length
    } else {
      const rows = db.select().from(schema.users).where(inArray(schema.users.id, memberIds)).all()
      const incoming = deserializeAllowedIps(allowedIps)
      for (const row of rows) {
        const merged = serializeAllowedIps([
          ...deserializeAllowedIps(row.allowedIps),
          ...incoming,
        ])
        db.update(schema.users)
          .set({ allowedIps: merged, updatedAt: ts })
          .where(eq(schema.users.id, row.id))
          .run()
        updated += 1
      }
    }
  }

  const admin = getAuthUser(c)
  logActivity(admin, {
    action: 'user.bulk_login_ips',
    summary: `按团队「${team.name}」批量设置登录 IP（${updated} 人）`,
    resourceType: 'team',
    resourceId: teamId,
    metadata: {
      mode,
      also_set_team: alsoSetTeam,
      allowed_ips: deserializeAllowedIps(allowedIps),
      updated,
    },
  })

  return success(c, {
    team_id: teamId,
    team_name: team.name,
    updated,
    team_allowed_ips: alsoSetTeam ? deserializeAllowedIps(allowedIps) : deserializeAllowedIps(team.allowedIps),
    allowed_ips: deserializeAllowedIps(allowedIps),
  })
})

// GET /users/channel-discount-meta — 可设置折扣的通道列表（须在 /:id 之前）
app.get('/channel-discount-meta', (c) => {
  return success(c, {
    supported_channels: [...USER_DISCOUNT_CHANNEL_IDS],
    channel_labels: USER_DISCOUNT_CHANNEL_LABELS,
  })
})

// GET /users/video-channel-access-meta — 可勾选的视频通道
app.get('/video-channel-access-meta', (c) => {
  return success(c, {
    options: VIDEO_CHANNEL_ACCESS_OPTIONS.map((o) => ({
      id: o.id,
      path: o.path,
      label: o.label,
    })),
  })
})

// PUT /users/:id
app.put('/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const body = await c.req.json()
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')

  const admin = getAuthUser(c)
  const updates: Record<string, unknown> = { updatedAt: now() }
  let freezeAction: 'user.freeze' | 'user.unfreeze' | null = null

  if (body.display_name !== undefined || body.displayName !== undefined || body.real_name !== undefined || body.realName !== undefined) {
    const nextName = String(
      body.display_name ?? body.displayName ?? body.real_name ?? body.realName ?? '',
    ).trim()
    if (!nextName) return badRequest(c, '姓名不能为空')
    if (nextName.length > 32) return badRequest(c, '姓名最多 32 个字')
    updates.displayName = nextName
  }
  if (body.id_card_number !== undefined || body.idCardNumber !== undefined) {
    const idCardParsed = parseIdCardNumberInput(body.id_card_number ?? body.idCardNumber)
    if (!idCardParsed.ok) return badRequest(c, idCardParsed.error)
    updates.idCardNumber = idCardParsed.value
  }
  if (body.membership_expires_at !== undefined || body.membershipExpiresAt !== undefined || body.limit_expiry === false) {
    const expiryParsed = parseMembershipExpiresAt(
      body.limit_expiry === false ? null : (body.membership_expires_at ?? body.membershipExpiresAt),
    )
    if (!expiryParsed.ok) return badRequest(c, expiryParsed.error)
    updates.membershipExpiresAt = expiryParsed.value
  }
  if (body.role === 'admin' || body.role === 'user') updates.role = body.role
  if (body.is_active !== undefined) {
    const nextActive = Boolean(body.is_active)
    if (!nextActive && id === admin.id) return badRequest(c, '不能冻结当前登录账号')
    if (Boolean(row.isActive) !== nextActive) {
      freezeAction = nextActive ? 'user.unfreeze' : 'user.freeze'
    }
    updates.isActive = nextActive ? 1 : 0
  }
  let passwordChanged = false
  if (body.password) {
    const pwd = String(body.password)
    if (pwd.length < 6) return badRequest(c, '密码至少 6 位')
    updates.passwordHash = hashPassword(pwd)
    passwordChanged = true
  }
  if (body.allowed_ips !== undefined) {
    updates.allowedIps = serializeAllowedIps(parseAllowedIpsInput(body.allowed_ips))
  }
  if (body.access_tier === 'public' || body.access_tier === 'full') {
    updates.accessTier = body.access_tier
    // 切回档位时若未显式传 enabled_video_channels，清除自定义勾选，避免与档位打架
    if (body.enabled_video_channels === undefined) {
      setUserEnabledVideoChannels(id, null)
    }
  }

  let channelDiscounts: ReturnType<typeof getUserChannelDiscounts> | undefined
  if (body.channel_discounts !== undefined) {
    try {
      channelDiscounts = setUserChannelDiscounts(id, body.channel_discounts || {})
    } catch (err: any) {
      return badRequest(c, err?.message || '折扣设置无效')
    }
  }

  let enabledChannels: ReturnType<typeof getUserEnabledVideoChannels> | undefined
  if (body.enabled_video_channels !== undefined) {
    try {
      if (row.role === 'admin' || body.role === 'admin') {
        enabledChannels = setUserEnabledVideoChannels(id, null)
      } else if (body.enabled_video_channels === null) {
        enabledChannels = setUserEnabledVideoChannels(id, null)
      } else {
        const next = setUserEnabledVideoChannels(id, body.enabled_video_channels)
        enabledChannels = next
        if (Array.isArray(next)) {
          if (next.length === 0) return badRequest(c, '请至少勾选一个通道')
          // 自定义勾选时同步档位，便于旧逻辑兜底
          updates.accessTier = next.length === 1 && next[0] === 'studio' ? 'public' : 'full'
        }
      }
    } catch (err: any) {
      return badRequest(c, err?.message || '通道权限无效')
    }
  }

  const hasUserRowUpdates = Object.keys(updates).some(k => k !== 'updatedAt')
  if (hasUserRowUpdates) {
    db.update(schema.users).set(updates).where(eq(schema.users.id, id)).run()
  }
  // 改密或冻结：踢掉该用户全部登录设备
  if (passwordChanged || freezeAction === 'user.freeze') {
    revokeAllUserLoginSessions({
      userId: id,
      revokedBy: admin.id,
      reason: passwordChanged ? 'password_changed' : 'user_frozen',
    })
  }
  if (freezeAction) {
    logActivity(admin, {
      action: freezeAction,
      summary: `${freezeAction === 'user.freeze' ? '冻结' : '解冻'}用户 ${row.username}`,
      resourceType: 'user',
      resourceId: id,
    })
  } else if (hasUserRowUpdates || channelDiscounts !== undefined || enabledChannels !== undefined) {
    logActivity(admin, {
      action: 'user.update',
      summary: enabledChannels !== undefined && !hasUserRowUpdates && channelDiscounts === undefined
        ? `更新用户 ${row.username} 通道权限`
        : channelDiscounts !== undefined && !hasUserRowUpdates
          ? `更新用户 ${row.username} 通道折扣`
          : `更新用户 ${row.username}`,
      resourceType: 'user',
      resourceId: id,
      metadata: {
        ...(body.allowed_ips !== undefined
          ? { allowed_ips: deserializeAllowedIps(updates.allowedIps as string | null) }
          : {}),
        ...(channelDiscounts !== undefined ? { channel_discounts: channelDiscounts } : {}),
        ...(enabledChannels !== undefined ? { enabled_video_channels: enabledChannels } : {}),
      },
    })
  }
  const [fresh] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  return success(c, userItem(fresh || row))
})

// POST /users/:id/id-card-image — 上传身份证照片
app.post('/:id/id-card-image', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')

  const body = await c.req.parseBody()
  const file = body.file ?? body.image
  if (!file || typeof file === 'string' || typeof (file as File).arrayBuffer !== 'function') {
    return badRequest(c, '请上传身份证照片')
  }
  const upload = file as File
  const mime = String(upload.type || '').toLowerCase()
  const name = String(upload.name || '').toLowerCase()
  const isImage = mime.startsWith('image/')
    || /\.(jpe?g|png|webp|gif|bmp)$/.test(name)
  if (!isImage) return badRequest(c, '身份证照片须为图片文件')
  if (upload.size > 8 * 1024 * 1024) return badRequest(c, '身份证照片不能超过 8MB')

  const buffer = await upload.arrayBuffer()
  const saved = await saveUploadedFile(buffer, `id-cards/${id}`, upload.name || 'id-card.jpg', { syncOss: false })
  db.update(schema.users).set({
    idCardImagePath: saved,
    updatedAt: now(),
  }).where(eq(schema.users.id, id)).run()

  const admin = getAuthUser(c)
  logActivity(admin, {
    action: 'user.update',
    summary: `上传用户 ${row.username} 身份证照片`,
    resourceType: 'user',
    resourceId: id,
  })
  const [fresh] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  return success(c, userItem(fresh || row))
})

// PUT /users/:id/channel-discounts — 设置指定用户通道折扣（如 {"4":0.8,"10":0.8}）
app.put('/:id/channel-discounts', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')

  let body: any = {}
  try {
    body = await c.req.json()
  } catch {
    body = {}
  }
  const channels = body.channels || body.channel_discounts || body
  const replace = body.replace === true || body.replace === 1 || body.replace === '1'
  try {
    const next = setUserChannelDiscounts(id, channels || {}, { replace })
    const admin = getAuthUser(c)
    logActivity(admin, {
      action: 'user.channel_discounts',
      summary: `设置用户 ${row.username} 通道折扣`,
      resourceType: 'user',
      resourceId: id,
      metadata: { channel_discounts: next },
    })
    return success(c, {
      user_id: id,
      channel_discounts: next,
      supported_channels: [...USER_DISCOUNT_CHANNEL_IDS],
      channel_labels: USER_DISCOUNT_CHANNEL_LABELS,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '折扣设置无效')
  }
})

// PUT /users/:id/channel10-membership — 管理员开通/顺延通道10会员
app.put('/:id/channel10-membership', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')

  const body = await c.req.json().catch(() => ({}))
  if (body.clear === true || body.clear === 1 || body.clear === '1') {
    clearChannel10Membership(id)
    const admin = getAuthUser(c)
    logActivity(admin, {
      action: 'user.channel10_membership_clear',
      summary: `清除用户 ${row.username} 通道10会员`,
      resourceType: 'user',
      resourceId: id,
    })
    return success(c, {
      user_id: id,
      membership: formatChannel10MembershipPublic(id),
    })
  }

  try {
    const tierRaw = String(body.tier || '').trim().toLowerCase()
    const tier = (['basic', 'standard', 'advanced', 'super'].includes(tierRaw)
      ? tierRaw
      : null) as Channel10MemberTier | null
    const grantCredits = body.grant_credits === true
      || body.grantCredits === true
      || body.grant_credits === 1
      || body.grant_credits === '1'
    const record = adminGrantChannel10Membership({
      userId: id,
      packageId: body.package_id ? String(body.package_id) : null,
      tier,
      days: body.days != null ? Number(body.days) : null,
      grantedBy: getAuthUser(c).id,
      grantCredits,
    })
    const admin = getAuthUser(c)
    logActivity(admin, {
      action: 'user.channel10_membership_grant',
      summary: grantCredits
        ? `开通用户 ${row.username} 通道10会员（${record.tier}，含积分）`
        : `赠送用户 ${row.username} 通道10会员（${record.tier}，不送积分）`,
      resourceType: 'user',
      resourceId: id,
      metadata: { membership: record, grant_credits: grantCredits },
    })
    return success(c, {
      user_id: id,
      membership: formatChannel10MembershipPublic(id),
      record,
      grant_credits: grantCredits,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '开通失败')
  }
})

// PUT /users/:id/custom-recharge-amounts — 管理员设置用户可见充值金额（元）
app.put('/:id/custom-recharge-amounts', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')

  const body = await c.req.json().catch(() => ({}))
  if (body.clear === true || body.clear === 1 || body.clear === '1') {
    setUserCustomRechargeYuans(id, [])
    const admin = getAuthUser(c)
    logActivity(admin, {
      action: 'user.custom_recharge_clear',
      summary: `清除用户 ${row.username} 自定义充值金额`,
      resourceType: 'user',
      resourceId: id,
    })
    return success(c, {
      user_id: id,
      custom_recharge_yuans: [],
    })
  }

  try {
    const yuans = setUserCustomRechargeYuans(
      id,
      body.yuans ?? body.amounts ?? body.yuan_list ?? body.yuanList,
    )
    if (!yuans.length) {
      return badRequest(c, '请至少填写一个有效金额（正整数元），或传 clear 恢复默认档')
    }
    const admin = getAuthUser(c)
    logActivity(admin, {
      action: 'user.custom_recharge_set',
      summary: `设置用户 ${row.username} 充值金额：${yuans.join('/')} 元`,
      resourceType: 'user',
      resourceId: id,
      metadata: { yuans },
    })
    return success(c, {
      user_id: id,
      custom_recharge_yuans: yuans,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '设置失败')
  }
})

/** GET /users/:id/trail — 操作、扣费、充值轨迹 */
app.get('/:id/trail', (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, '用户无效')
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')
  const kindRaw = String(c.req.query('kind') || 'all')
  const kind: UserTrailKind = kindRaw === 'ops' || kindRaw === 'spend' || kindRaw === 'recharge' ? kindRaw : 'all'
  const limit = Number(c.req.query('limit') || 80)
  const trail = listUserTrail(id, { limit, kind })
  return success(c, {
    user: {
      id: row.id,
      username: row.username,
      display_name: row.displayName || row.username,
      credits_balance: row.creditsBalance ?? 0,
      last_login_at: row.lastLoginAt,
      last_login_ip: row.lastLoginIp || null,
    },
    ...trail,
  })
})

/** GET /users/:id/login-sessions — 查看登录设备 */
app.get('/:id/login-sessions', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')
  const includeRevoked = ['1', 'true', 'yes'].includes(String(c.req.query('include_revoked') || '').toLowerCase())
  const sessions = listUserLoginSessions(id, { includeRevoked })
  const admin = getAuthUser(c)
  return success(c, {
    user_id: id,
    username: row.username,
    display_name: row.displayName || row.username,
    items: sessions.map(item => toPublicLoginSession(item, {
      currentSessionId: admin.id === id ? admin.sessionId : null,
    })),
  })
})

/** DELETE /users/:id/login-sessions/:sessionId — 强制退出某一设备 */
app.delete('/:id/login-sessions/:sessionId', async (c) => {
  const id = Number(c.req.param('id'))
  const sessionId = String(c.req.param('sessionId') || '').trim()
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')
  if (!sessionId) return badRequest(c, '缺少会话 id')

  const admin = getAuthUser(c)
  const revoked = revokeUserLoginSession({
    sessionId,
    userId: id,
    revokedBy: admin.id,
    reason: 'admin_force_logout',
  })
  if (!revoked) return notFound(c, '登录设备不存在')

  logActivity(admin, {
    action: 'user.force_logout_device',
    summary: `强制退出用户 ${row.username} 的一台登录设备`,
    resourceType: 'user',
    resourceId: id,
    metadata: { session_id: sessionId },
  })
  return success(c, {
    user_id: id,
    session: toPublicLoginSession(revoked),
  })
})

/** POST /users/:id/impersonate — 管理员以该用户身份登录（便于排查功能） */
app.post('/:id/impersonate', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id) || id <= 0) return badRequest(c, '无效用户')
  const admin = getAuthUser(c)
  if (admin.id === id) return badRequest(c, '已是当前登录账号')

  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')
  if (!row.isActive) return badRequest(c, '该账号已冻结，无法登录')
  if (isMembershipExpired(row.membershipExpiresAt, row.role)) {
    return badRequest(c, '该账号已到有效期，无法登录')
  }

  const clientIp = getClientIp(c)
  const uaRaw = String(c.req.header('user-agent') || '').trim()
  const ua = `admin-impersonate:${admin.username}${uaRaw ? ` | ${uaRaw}` : ''}`.slice(0, 512)
  const session = createUserLoginSession({
    userId: row.id,
    ip: clientIp,
    userAgent: ua,
  })
  const target = {
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.username,
    role: (row.role === 'admin' ? 'admin' : row.role === 'partner' ? 'partner' : 'user') as 'admin' | 'user' | 'partner',
  }
  const token = await signUserToken(target, {
    sessionId: session.id,
    authEpoch: getUserAuthEpoch(row.id),
  })

  logActivity(admin, {
    action: 'user.impersonate',
    summary: `以用户 ${row.username} 身份登录`,
    resourceType: 'user',
    resourceId: id,
    metadata: {
      target_user_id: id,
      target_username: row.username,
      session_id: session.id,
      ...(clientIp ? { client_ip: clientIp } : {}),
    },
  })

  return success(c, {
    token,
    user: buildAuthUserPayload(row),
    impersonated_by: {
      id: admin.id,
      username: admin.username,
      display_name: admin.displayName,
    },
  })
})

/** POST /users/:id/login-sessions/revoke-all — 一键退出全部设备 */
app.post('/:id/login-sessions/revoke-all', async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, id)).all()
  if (!row) return notFound(c, '用户不存在')

  const admin = getAuthUser(c)
  const result = revokeAllUserLoginSessions({
    userId: id,
    revokedBy: admin.id,
    reason: 'admin_force_logout_all',
  })
  logActivity(admin, {
    action: 'user.force_logout_all',
    summary: `强制退出用户 ${row.username} 的全部登录设备（${result.revoked} 台）`,
    resourceType: 'user',
    resourceId: id,
    metadata: { revoked: result.revoked, auth_epoch: result.authEpoch },
  })
  return success(c, {
    user_id: id,
    revoked: result.revoked,
    auth_epoch: result.authEpoch,
  })
})

export default app
