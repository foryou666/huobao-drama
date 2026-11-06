import { Hono } from 'hono'
import { eq, desc, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { success, badRequest, created, now, notFound } from '../utils/response.js'
import { hashPassword } from '../utils/password.js'
import { requireAuth, requireAdmin, getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { logActivity } from '../services/activity.js'
import { getUserBalance } from '../services/credits.js'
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
import { saveUploadedFile } from '../utils/storage.js'
import {
  membershipExpiryPublic,
  parseMembershipExpiresAt,
} from '../utils/membership-expiry.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', requireAuth, requireAdmin)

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
    last_login_at: r.lastLoginAt,
    last_login_ip: r.lastLoginIp || null,
    created_at: r.createdAt,
  }
}

// GET /users
app.get('/', async (c) => {
  const activeOnly = c.req.query('active_only') === '1' || c.req.query('active_only') === 'true'
  let rows = db.select().from(schema.users).orderBy(desc(schema.users.id)).all()
  if (activeOnly) rows = rows.filter(r => r.isActive)
  return success(c, { items: rows.map(userItem) })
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
  if (body.password) {
    const pwd = String(body.password)
    if (pwd.length < 6) return badRequest(c, '密码至少 6 位')
    updates.passwordHash = hashPassword(pwd)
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
    const record = adminGrantChannel10Membership({
      userId: id,
      packageId: body.package_id ? String(body.package_id) : null,
      tier,
      days: body.days != null ? Number(body.days) : null,
      grantedBy: getAuthUser(c).id,
    })
    const admin = getAuthUser(c)
    logActivity(admin, {
      action: 'user.channel10_membership_grant',
      summary: `开通用户 ${row.username} 通道10会员（${record.tier}）`,
      resourceType: 'user',
      resourceId: id,
      metadata: { membership: record },
    })
    return success(c, {
      user_id: id,
      membership: formatChannel10MembershipPublic(id),
      record,
    })
  } catch (err: any) {
    return badRequest(c, err?.message || '开通失败')
  }
})

export default app
