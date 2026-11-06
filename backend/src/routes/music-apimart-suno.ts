import { Hono } from 'hono'
import { desc, eq } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { success, created, badRequest, notFound, forbidden, now } from '../utils/response.js'
import { getAuthUser, type AuthVariables } from '../middleware/auth.js'
import { resolveActiveTeamId } from '../services/team-access.js'
import { logActivity } from '../services/activity.js'
import { tryChargeUser, CREDIT_ACTIONS } from '../utils/credit-charge.js'
import {
  MUSIC_MEMBER_LEVEL_END,
  MUSIC_MEMBER_LEVEL_START,
  buildMusicOrderNo,
  musicMemberLevelPeriodLabel,
  resolveMusicMemberLevel,
} from '../constants/music-license.js'
import {
  APIMART_SUNO_DEFAULT_VERSION,
  APIMART_SUNO_PROVIDER,
  APIMART_SUNO_VERSION_LABELS,
  APIMART_SUNO_VERSIONS,
  normalizeApimartSunoVersion,
} from '../constants/apimart-suno.js'
import {
  isApimartSunoConfigured,
  processMusicGeneration,
} from '../services/apimart-suno.js'
import {
  canAccessMusicGeneration,
  findMusicUser,
  formatMusicGenerationRow,
  matchesMusicProvider,
  buildDramaTitleMap,
  withMusicProjectFields,
  MUSIC_DEFAULT_VISIBILITY,
  normalizeMusicVisibility,
  type MusicVisibility,
} from '../services/music-generation-shared.js'

const app = new Hono<{ Variables: AuthVariables }>()

const VERSION_LABELS: Record<string, string> = { ...APIMART_SUNO_VERSION_LABELS }

function filterProviderRows(rows: typeof schema.musicGenerations.$inferSelect[]) {
  return rows.filter(r => matchesMusicProvider(r, APIMART_SUNO_PROVIDER))
}

function formatApimartMusicRow(
  row: typeof schema.musicGenerations.$inferSelect,
  owner?: { username: string; displayName?: string | null; role?: string | null } | null,
  dramaTitle?: string | null,
) {
  const formatted = formatMusicGenerationRow(
    row,
    owner,
    VERSION_LABELS[normalizeApimartSunoVersion(row.version)] || row.version || undefined,
  ) as Record<string, unknown>
  return withMusicProjectFields(formatted, row, dramaTitle)
}

// GET /music/apimart-suno/meta
app.get('/meta', (c) => {
  const user = getAuthUser(c)
  return success(c, {
    provider: APIMART_SUNO_PROVIDER,
    versions: [...APIMART_SUNO_VERSIONS],
    version_labels: VERSION_LABELS,
    default_version: APIMART_SUNO_DEFAULT_VERSION,
    visibility_options: [
      { value: 'private', label: '本人可见' },
      { value: 'team', label: '团队可见' },
      { value: 'public', label: '全站可见' },
    ],
    default_visibility: MUSIC_DEFAULT_VISIBILITY,
    vocal_gender_options: [
      { value: '', label: '不指定' },
      { value: 'female', label: '女声' },
      { value: 'male', label: '男声' },
    ],
    license: {
      issuer: '影光工场',
      region: '中国大陆',
      channel: '短剧配乐',
      usage: '短剧背景音乐',
      member_level: resolveMusicMemberLevel(user.role),
      member_level_start: MUSIC_MEMBER_LEVEL_START,
      member_level_end: MUSIC_MEMBER_LEVEL_END,
      member_level_period: musicMemberLevelPeriodLabel(),
      auth_period_label: '自出具之日起永久',
      username: user.displayName || user.username,
    },
    agreements: [
      { id: 'user-agreement', title: '用户协议', path: '/music/user-agreement' },
      { id: 'ownership', title: '权属声明', path: '/music/ownership' },
      { id: 'recharge', title: '充值协议', path: '/recharge-agreement' },
    ],
    note: '对接 APIMart Suno。灵感模式写场景/情绪；自定义模式可填歌词、风格、曲名。建议 BGM 勾选「纯音乐」。',
  })
})

// GET /music/apimart-suno/status
app.get('/status', (c) => {
  if (isApimartSunoConfigured()) {
    return success(c, {
      state: 'ready',
      configured: true,
      ready: true,
      label: 'APIMart Suno 已就绪',
      detail: '使用 APIMart /v1/music/generations 接口',
    })
  }
  return success(c, {
    state: 'unconfigured',
    configured: false,
    ready: false,
    label: 'APIMart 未配置',
    detail: '请在「设置 → AI 服务」添加并启用 APIMart（图片或文本通道均可，Key 通用）',
  })
})

// GET /music/apimart-suno
app.get('/', (c) => {
  const user = getAuthUser(c)
  const teamId = resolveActiveTeamId(c, user)
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 40)))
  const rows = filterProviderRows(
    db.select().from(schema.musicGenerations)
      .orderBy(desc(schema.musicGenerations.id))
      .limit(Math.min(500, limit * 5))
      .all(),
  )
    .filter(row => canAccessMusicGeneration(row, user, teamId))
    .slice(0, limit)

  const userIds = [...new Set(rows.map(r => r.userId))]
  const owners = new Map<number, { username: string; displayName?: string | null; role?: string | null }>()
  for (const id of userIds) {
    const u = findMusicUser(id)
    if (u) owners.set(id, u)
  }

  const dramaIds = [...new Set(
    rows.map(r => r.dramaId).filter((id): id is number => Number.isFinite(id as number) && (id as number) > 0),
  )]
  const dramaTitles = buildDramaTitleMap(dramaIds)

  return success(c, {
    items: rows.map(row => formatApimartMusicRow(
      row,
      owners.get(row.userId) || null,
      row.dramaId ? dramaTitles.get(row.dramaId) || null : null,
    )),
    license_profile: {
      username: user.displayName || user.username,
      member_level: resolveMusicMemberLevel(user.role),
      member_level_start: MUSIC_MEMBER_LEVEL_START,
      member_level_end: MUSIC_MEMBER_LEVEL_END,
      member_level_period: musicMemberLevelPeriodLabel(),
      auth_period_label: '自出具之日起永久',
    },
  })
})

// GET /music/apimart-suno/:id/certificate
app.get('/:id/certificate', (c) => {
  const user = getAuthUser(c)
  const teamId = resolveActiveTeamId(c, user)
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, '无效 ID')
  const [row] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  if (!row || !matchesMusicProvider(row, APIMART_SUNO_PROVIDER)) return notFound(c, '记录不存在')
  if (!canAccessMusicGeneration(row, user, teamId)) return notFound(c, '记录不存在')
  if (row.status !== 'completed') return badRequest(c, '仅已完成的配乐可出具授权证书')
  const owner = findMusicUser(row.userId)
  return success(c, {
    ...buildMusicCertificateFromRow(row, owner),
    music: formatApimartMusicRow(
      row,
      owner,
      row.dramaId ? buildDramaTitleMap([row.dramaId]).get(row.dramaId) || null : null,
    ),
  })
})

function buildMusicCertificateFromRow(
  row: typeof schema.musicGenerations.$inferSelect,
  owner: ReturnType<typeof findMusicUser>,
) {
  const formatted = formatMusicGenerationRow(
    row,
    owner,
    VERSION_LABELS[normalizeApimartSunoVersion(row.version)] || row.version || undefined,
  ) as { certificate?: Record<string, unknown> }
  return formatted.certificate || {}
}

// GET /music/apimart-suno/:id
app.get('/:id', (c) => {
  const user = getAuthUser(c)
  const teamId = resolveActiveTeamId(c, user)
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, '无效 ID')
  const [row] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  if (!row || !matchesMusicProvider(row, APIMART_SUNO_PROVIDER)) return notFound(c, '记录不存在')
  if (!canAccessMusicGeneration(row, user, teamId)) return notFound(c, '记录不存在')
  return success(c, formatApimartMusicRow(
    row,
    undefined,
    row.dramaId ? buildDramaTitleMap([row.dramaId]).get(row.dramaId) || null : null,
  ))
})

// PATCH /music/apimart-suno/:id/visibility
app.patch('/:id/visibility', async (c) => {
  const user = getAuthUser(c)
  if (user.role !== 'admin') return forbidden(c, '仅管理员可设置可见范围')
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, '无效 ID')
  const body = await c.req.json().catch(() => ({}))
  const visibility = normalizeMusicVisibility(body.visibility)
  if (!visibility) return badRequest(c, '可见范围无效，可选：private / team / public')

  const [row] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  if (!row || !matchesMusicProvider(row, APIMART_SUNO_PROVIDER)) return notFound(c, '记录不存在')

  const ts = now()
  db.update(schema.musicGenerations)
    .set({ visibility, updatedAt: ts })
    .where(eq(schema.musicGenerations.id, id))
    .run()

  logActivity(user, {
    action: 'music.apimart_suno.visibility',
    resourceType: 'music_generation',
    resourceId: id,
    summary: `Suno 配乐 #${id} 可见范围 → ${visibility}`,
    metadata: { visibility, provider: APIMART_SUNO_PROVIDER },
  })

  const [next] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  return success(c, formatApimartMusicRow(
    next!,
    undefined,
    next!.dramaId ? buildDramaTitleMap([next!.dramaId]).get(next!.dramaId) || null : null,
  ))
})

// DELETE /music/apimart-suno/:id
app.delete('/:id', (c) => {
  const user = getAuthUser(c)
  if (user.role !== 'admin') return forbidden(c, '仅管理员可删除')
  const id = Number(c.req.param('id'))
  if (!Number.isFinite(id)) return badRequest(c, '无效 ID')
  const [row] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  if (!row || !matchesMusicProvider(row, APIMART_SUNO_PROVIDER)) return notFound(c, '记录不存在')
  if (row.status !== 'failed') return badRequest(c, '仅可删除失败记录')

  db.delete(schema.musicGenerations).where(eq(schema.musicGenerations.id, id)).run()
  logActivity(user, {
    action: 'music.apimart_suno.delete',
    resourceType: 'music_generation',
    resourceId: id,
    summary: `删除失败 Suno 配乐 #${id}`,
  })
  return success(c, { id })
})

// POST /music/apimart-suno
app.post('/', async (c) => {
  const user = getAuthUser(c)
  const teamId = resolveActiveTeamId(c, user)
  const body = await c.req.json().catch(() => ({}))

  if (!isApimartSunoConfigured()) {
    return badRequest(c, 'APIMart 未配置，无法生成配乐')
  }

  const prompt = String(body.prompt || '').trim()
  if (!prompt) return badRequest(c, '请输入配乐提示词或歌词')

  const custom = body.custom === true || body.custom_mode === true || body.customMode === true
  const instrumental = body.instrumental === true || body.instrumental === 1 || body.instrumental === '1'
  const version = normalizeApimartSunoVersion(body.version || body.model)
  const title = body.title != null ? String(body.title).trim() || null : null
  const style = body.style != null ? String(body.style).trim() || null : null
  const negativeTags = body.negative_tags != null
    ? String(body.negative_tags).trim() || null
    : (body.negativeTags != null ? String(body.negativeTags).trim() || null : null)
  const vocalGender = body.vocal_gender != null
    ? String(body.vocal_gender).trim() || null
    : (body.vocalGender != null ? String(body.vocalGender).trim() || null : null)
  const dramaId = body.drama_id != null ? Number(body.drama_id) : null
  const sceneNote = body.scene_note != null
    ? String(body.scene_note).trim() || null
    : (body.sceneNote != null ? String(body.sceneNote).trim() || null : null)

  if (custom && !instrumental && !prompt) {
    return badRequest(c, '自定义模式请填写歌词，或勾选纯音乐')
  }
  if (prompt.length > 3000) {
    return badRequest(c, '提示词/歌词最多 3000 字')
  }

  const agreed = body.agree_terms === true || body.agreeTerms === true
  if (!agreed) {
    return badRequest(c, '请先阅读并同意《用户协议》与《权属声明》')
  }

  let visibility: MusicVisibility = MUSIC_DEFAULT_VISIBILITY
  if (user.role === 'admin') {
    visibility = normalizeMusicVisibility(body.visibility) || MUSIC_DEFAULT_VISIBILITY
  }

  const billed = tryChargeUser(c, CREDIT_ACTIONS.MUSIC_GENERATE_SUNO, {
    summary: 'Suno 配乐生成',
    resourceType: 'music_generation',
    metadata: {
      version,
      instrumental,
      custom,
      visibility,
      provider: APIMART_SUNO_PROVIDER,
    },
  })
  if (billed.error) return billed.error

  const ts = now()
  const insert = db.insert(schema.musicGenerations).values({
    userId: user.id,
    teamId: teamId ?? null,
    dramaId: Number.isFinite(dramaId as number) ? dramaId : null,
    sceneNote,
    prompt,
    title,
    style,
    negativeTags,
    vocalGender,
    instrumental,
    customMode: custom,
    version,
    status: 'pending',
    provider: APIMART_SUNO_PROVIDER,
    creditTxId: billed.charge?.transactionId ?? null,
    visibility,
    createdAt: ts,
    updatedAt: ts,
  }).run()

  const id = Number(insert.lastInsertRowid)
  const orderNo = buildMusicOrderNo(id, ts)
  db.update(schema.musicGenerations)
    .set({ orderNo, updatedAt: ts })
    .where(eq(schema.musicGenerations.id, id))
    .run()

  logActivity(user, {
    action: 'music.apimart_suno.generate',
    resourceType: 'music_generation',
    resourceId: id,
    summary: `Suno 配乐 #${id}（${orderNo}）`,
    metadata: { version, instrumental, custom, visibility, order_no: orderNo, provider: APIMART_SUNO_PROVIDER, scene_note: sceneNote },
  })

  void processMusicGeneration(id)

  const [row] = db.select().from(schema.musicGenerations)
    .where(eq(schema.musicGenerations.id, id))
    .all()
  return created(c, formatApimartMusicRow(row!, {
    username: user.username,
    displayName: user.displayName,
    role: user.role,
  }, Number.isFinite(dramaId as number) ? buildDramaTitleMap([dramaId as number]).get(dramaId as number) || null : null))
})

export default app
