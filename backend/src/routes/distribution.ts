import { Hono } from 'hono'
import { and, asc, desc, eq, like, sql } from 'drizzle-orm'
import sharp from 'sharp'
import { db, schema } from '../db/index.js'
import { getAuthUser, requireAdmin, type AuthVariables } from '../middleware/auth.js'
import { badRequest, forbidden, notFound, now, success } from '../utils/response.js'
import { isOssConfigured, signOssObjectKey } from '../utils/oss-upload.js'
import { saveUploadedFile } from '../utils/storage.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import { orderEarningsCents } from '../services/order-hall-ledger.js'
import {
  ASPECT_RATIOS,
  AUDIENCES,
  CATEGORIES,
  CHANNEL_SCOPES,
  COPYRIGHT_STATUSES,
  CREATION_TYPES,
  CREATOR_SHARE_BPS,
  DISTRIBUTION_TERMS,
  EDITABLE_TITLE_STATUSES,
  EPISODE_STATUSES,
  IMAGE_MAX_BYTES,
  MAX_EPISODES,
  MAX_PROOFS,
  MAX_TITLE_LEN,
  MIN_WITHDRAW_CENTS,
  PLATFORMS,
  PLATFORM_STATUSES,
  SAFETY_STATUSES,
  SERIAL_STATUSES,
  TITLE_STATUSES,
  VIDEO_MAX_BYTES,
  distributionMeta,
  platformById,
} from '../data/distribution-catalog.js'

const app = new Hono<{ Variables: AuthVariables }>()

app.use('*', async (c, next) => {
  if (getAuthUser(c).role !== 'admin') return forbidden(c, '暂无权限，请联系对接商务开通。')
  await next()
})

type CoverMap = { portrait_23?: string; portrait_710?: string; landscape_169?: string }
type ProofMap = { edit: string[]; ai: string[]; script: string[]; license: string[] }
type CharacterInput = { name: string; image_path: string }

const PROOF_KEYS = ['edit', 'ai', 'script', 'license'] as const
const COVER_KEYS = ['portrait_23', 'portrait_710', 'landscape_169'] as const
function idSet(list: readonly { id: string }[]) {
  return new Set<string>(list.map((item) => item.id))
}

const KNOWN = {
  audience: idSet(AUDIENCES),
  category: idSet(CATEGORIES),
  creation: idSet(CREATION_TYPES),
  serial: idSet(SERIAL_STATUSES),
  scope: idSet(CHANNEL_SCOPES),
  aspect: idSet(ASPECT_RATIOS),
  titleStatus: idSet(TITLE_STATUSES),
  platformStatus: idSet(PLATFORM_STATUSES),
  episodeStatus: idSet(EPISODE_STATUSES),
  safety: idSet(SAFETY_STATUSES),
  copyright: idSet(COPYRIGHT_STATUSES),
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function cleanPath(raw: unknown) {
  const value = String(raw || '').trim().replace(/^\/+/, '')
  if (!value) return ''
  if (!value.startsWith('static/distribution/') || value.includes('..')) {
    throw new Error('文件路径无效')
  }
  return value
}

function mediaUrl(path: string) {
  if (!path) return ''
  return resolveDisplayMediaUrl(path) || `/${path}`
}

function partnerCode(userId: number) {
  return `DR${String(userId).padStart(6, '0')}`
}

function titleCode(id: number) {
  return `MJ${String(id).padStart(6, '0')}`
}

function shanghaiWeekday(date = new Date()) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', weekday: 'short' }).format(date)
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  return map[name] ?? 0
}

function upcomingOpenDates(count = 6) {
  const dates: string[] = []
  const cursor = new Date()
  for (let i = 0; i < 21 && dates.length < count; i++) {
    const day = new Date(cursor.getTime() + i * 86400000)
    if (shanghaiWeekday(day) !== 0) {
      dates.push(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(day))
    }
  }
  return dates
}

function maskAccount(no: string) {
  const digits = no.replace(/\s/g, '')
  if (digits.length <= 4) return digits
  return `${digits.slice(0, 4)} **** ${digits.slice(-4)}`
}

function yuanToCents(input: unknown) {
  const value = typeof input === 'string' ? input.trim() : input
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return null
  const cents = Math.round(amount * 100)
  if (cents <= 0 || cents > 1_000_000_000_00) return null
  return cents
}

function knownIds(raw: unknown, set: Set<string>, label: string) {
  if (!Array.isArray(raw)) throw new Error(`${label}格式不正确`)
  const ids = [...new Set(raw.map((item) => String(item || '').trim()).filter(Boolean))]
  const unknown = ids.find((id) => !set.has(id))
  if (unknown) throw new Error(`${label}里有无法识别的选项`)
  return ids
}

function parseTitleInput(body: Record<string, unknown>) {
  const title = String(body.title ?? '').trim()
  if (!title) throw new Error('请填写剧名')
  if (title.length > MAX_TITLE_LEN) throw new Error(`剧名不超过 ${MAX_TITLE_LEN} 个字`)

  const sourceIp = String(body.source_ip ?? '').trim().slice(0, 40)
  const audience = String(body.audience ?? '').trim()
  if (audience && !KNOWN.audience.has(audience)) throw new Error('受众频道不正确')
  const creationType = String(body.creation_type ?? '').trim()
  if (creationType && !KNOWN.creation.has(creationType)) throw new Error('创作类型不正确')
  const serialStatus = String(body.serial_status ?? '').trim()
  if (serialStatus && !KNOWN.serial.has(serialStatus)) throw new Error('连载状态不正确')
  const channelScope = String(body.channel_scope ?? '').trim()
  if (channelScope && !KNOWN.scope.has(channelScope)) throw new Error('渠道分发范围不正确')
  const aspectRatio = String(body.aspect_ratio ?? '').trim()
  if (aspectRatio && !KNOWN.aspect.has(aspectRatio)) throw new Error('画面比例不正确')

  const total = Number(body.total_episodes)
  if (!Number.isInteger(total) || total < 1 || total > MAX_EPISODES) {
    throw new Error(`总集数需在 1 到 ${MAX_EPISODES} 之间`)
  }
  const paywall = Number(body.paywall_episode ?? 0)
  if (!Number.isInteger(paywall) || paywall < 0 || paywall > total) {
    throw new Error('付费卡点集数不能大于总集数')
  }

  const categories = knownIds(body.categories ?? [], KNOWN.category, '分类')
  const platforms = knownIds(body.platforms ?? [], idSet(PLATFORMS), '分发平台')
  const directors = (Array.isArray(body.directors) ? body.directors : [])
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, 8)
  if (directors.some((name) => name.length > 20)) throw new Error('导演名字过长')

  const characters: CharacterInput[] = []
  if (body.characters != null && !Array.isArray(body.characters)) throw new Error('主角信息格式不正确')
  for (const item of (body.characters as unknown[]) || []) {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {}
    const name = String(row.name || '').trim()
    if (!name) continue
    if (name.length > 20) throw new Error('角色名不超过 20 个字')
    characters.push({ name, image_path: row.image_path ? cleanPath(row.image_path) : '' })
    if (characters.length >= 12) break
  }

  const synopsis = String(body.synopsis ?? '').trim()
  if (synopsis.length > 2000) throw new Error('简介不超过 2000 字')
  const note = String(body.note ?? '').trim()
  if (note.length > 2000) throw new Error('备注不超过 2000 字')

  const covers: CoverMap = {}
  const coverBody = body.covers && typeof body.covers === 'object' ? body.covers as Record<string, unknown> : {}
  for (const key of COVER_KEYS) {
    if (coverBody[key]) covers[key] = cleanPath(coverBody[key])
  }

  const proofs: ProofMap = { edit: [], ai: [], script: [], license: [] }
  const proofBody = body.proofs && typeof body.proofs === 'object' ? body.proofs as Record<string, unknown> : {}
  for (const key of PROOF_KEYS) {
    const list = Array.isArray(proofBody[key]) ? proofBody[key] : []
    proofs[key] = list.map((item) => cleanPath(item)).filter(Boolean).slice(0, MAX_PROOFS)
  }

  return {
    title,
    sourceIp,
    audience,
    categories,
    creationType,
    directors,
    characters,
    total,
    paywall,
    serialStatus,
    channelScope,
    aspectRatio,
    synopsis,
    platforms,
    covers,
    proofs,
    note,
  }
}

function loadTitle(id: number) {
  const [row] = db.select().from(schema.distributionTitles).where(eq(schema.distributionTitles.id, id)).all()
  return row || null
}

function loadEpisodes(titleId: number) {
  return db.select().from(schema.distributionEpisodes)
    .where(eq(schema.distributionEpisodes.titleId, titleId))
    .all()
    .sort((a, b) => a.episodeNumber - b.episodeNumber)
}

function owns(userId: number, role: string, ownerId: number) {
  return role === 'admin' || userId === ownerId
}

function presentEpisode(row: typeof schema.distributionEpisodes.$inferSelect) {
  return {
    id: row.id,
    episode_number: row.episodeNumber,
    name: row.name || `第${row.episodeNumber}集`,
    duration_sec: row.durationSec,
    video_path: row.videoPath || '',
    video_url: mediaUrl(row.videoPath || ''),
    status: row.status,
    safety_status: row.safetyStatus,
    copyright_status: row.copyrightStatus,
    reject_reason: row.rejectReason || '',
    highlight: row.highlight === 1,
  }
}

function presentTitle(
  row: typeof schema.distributionTitles.$inferSelect,
  episodes = loadEpisodes(row.id),
) {
  const covers = parseJson<CoverMap>(row.coversJson, {})
  const proofs = parseJson<ProofMap>(row.proofsJson, { edit: [], ai: [], script: [], license: [] })
  const characters = parseJson<CharacterInput[]>(row.charactersJson, [])
  const selected = parseJson<string[]>(row.platformsJson, [])
  const savedStatus = parseJson<Record<string, string>>(row.platformStatusJson, {})
  const platformStatus: Record<string, string> = {}
  for (const id of selected) platformStatus[id] = savedStatus[id] || 'queued'
  const withUrl = (path: string) => ({ path, url: mediaUrl(path) })
  return {
    id: row.id,
    code: titleCode(row.id),
    user_id: row.userId,
    source_ip: row.sourceIp || '',
    title: row.title,
    audience: row.audience || '',
    categories: parseJson<string[]>(row.categoriesJson, []),
    creation_type: row.creationType || '',
    directors: parseJson<string[]>(row.directorsJson, []),
    characters: characters.map((item) => ({
      name: item.name,
      image_path: item.image_path || '',
      image_url: mediaUrl(item.image_path || ''),
    })),
    total_episodes: row.totalEpisodes,
    paywall_episode: row.paywallEpisode,
    serial_status: row.serialStatus || '',
    channel_scope: row.channelScope || '',
    aspect_ratio: row.aspectRatio || '',
    synopsis: row.synopsis || '',
    platforms: selected,
    platform_status: platformStatus,
    covers: {
      portrait_23: withUrl(covers.portrait_23 || ''),
      portrait_710: withUrl(covers.portrait_710 || ''),
      landscape_169: withUrl(covers.landscape_169 || ''),
    },
    proofs: {
      edit: (proofs.edit || []).map(withUrl),
      ai: (proofs.ai || []).map(withUrl),
      script: (proofs.script || []).map(withUrl),
      license: (proofs.license || []).map(withUrl),
    },
    note: row.note || '',
    status: row.status,
    reject_reason: row.rejectReason || '',
    editable: EDITABLE_TITLE_STATUSES.has(row.status),
    terms_accepted_at: row.termsAcceptedAt,
    submitted_at: row.submittedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
    counts: {
      total: row.totalEpisodes,
      uploaded: episodes.filter((item) => item.videoPath).length,
      approved: episodes.filter((item) => item.status === 'approved').length,
    },
    episodes: episodes.map(presentEpisode),
  }
}

function submitErrors(row: ReturnType<typeof presentTitle>) {
  const errors: string[] = []
  if (!row.audience) errors.push('请选择受众频道')
  if (!row.categories.length) errors.push('请至少选一个分类')
  if (!row.creation_type) errors.push('请选择创作类型')
  if (!row.directors.length) errors.push('请填写导演')
  if (!row.characters.length) errors.push('请至少添加一个主角')
  if (row.characters.some((item) => !item.image_path)) errors.push('每个主角都需要一张定妆图')
  if (!row.serial_status) errors.push('请选择连载状态')
  if (!row.channel_scope) errors.push('请选择渠道分发范围')
  if (!row.aspect_ratio) errors.push('请选择画面比例')
  if (!row.platforms.length) errors.push('请至少选择一个分发平台')
  if (!row.covers.portrait_23.path || !row.covers.portrait_710.path || !row.covers.landscape_169.path) {
    errors.push('请上传竖版 2:3、竖版 7:10 和横版 16:9 三张海报')
  }
  if (row.proofs.edit.length < 4) errors.push('剪辑工程截图至少 4 张')
  if (row.proofs.ai.length < 4) errors.push('AI 创作过程截图至少 4 张')
  if (row.proofs.script.length < 1) errors.push('请上传剧本截图')
  if (row.proofs.license.length < 1) errors.push('请上传 AI 软件权属协议截图')
  if (row.counts.uploaded < row.total_episodes) {
    errors.push(`成片还缺 ${row.total_episodes - row.counts.uploaded} 集`)
  }
  return errors
}

function titlePatch(input: ReturnType<typeof parseTitleInput>, ts: string) {
  return {
    sourceIp: input.sourceIp,
    title: input.title,
    audience: input.audience,
    categoriesJson: JSON.stringify(input.categories),
    creationType: input.creationType,
    directorsJson: JSON.stringify(input.directors),
    charactersJson: JSON.stringify(input.characters),
    totalEpisodes: input.total,
    paywallEpisode: input.paywall,
    serialStatus: input.serialStatus,
    channelScope: input.channelScope,
    aspectRatio: input.aspectRatio,
    synopsis: input.synopsis,
    platformsJson: JSON.stringify(input.platforms),
    coversJson: JSON.stringify(input.covers),
    proofsJson: JSON.stringify(input.proofs),
    note: input.note,
    updatedAt: ts,
  }
}

function walletOf(userId: number) {
  const revenues = db.select().from(schema.distributionRevenues)
    .where(eq(schema.distributionRevenues.userId, userId)).all()
  const withdrawals = db.select().from(schema.distributionWithdrawals)
    .where(eq(schema.distributionWithdrawals.userId, userId)).all()
  const distributionCents = revenues.filter((row) => row.status === 'confirmed').reduce((sum, row) => sum + row.creatorCents, 0)
  const orderCents = orderEarningsCents(userId)
  const confirmed = distributionCents + orderCents
  const paid = withdrawals.filter((row) => row.status === 'paid').reduce((sum, row) => sum + row.amountCents, 0)
  const locked = withdrawals.filter((row) => row.status === 'pending').reduce((sum, row) => sum + row.amountCents, 0)
  return {
    confirmed_cents: confirmed,
    distribution_cents: distributionCents,
    order_cents: orderCents,
    paid_cents: paid,
    locked_cents: locked,
    available_cents: confirmed - paid - locked,
    open_today: shanghaiWeekday() !== 0,
    min_cents: MIN_WITHDRAW_CENTS,
    upcoming_dates: upcomingOpenDates(),
    share_label: DISTRIBUTION_TERMS.creator_share,
  }
}

function presentAccount(row: typeof schema.distributionPayoutAccounts.$inferSelect, reveal: boolean) {
  return {
    id: row.id,
    bank_name: row.bankName,
    account_name: row.accountName,
    account_no: reveal ? row.accountNo : maskAccount(row.accountNo),
    created_at: row.createdAt,
  }
}

function presentWithdrawal(
  row: typeof schema.distributionWithdrawals.$inferSelect,
  account: typeof schema.distributionPayoutAccounts.$inferSelect | undefined,
  reveal: boolean,
) {
  return {
    id: row.id,
    amount_cents: row.amountCents,
    status: row.status,
    reject_reason: row.rejectReason || '',
    requested_at: row.requestedAt,
    processed_at: row.processedAt,
    account: account ? presentAccount(account, reveal) : null,
  }
}

app.get('/meta', (c) => success(c, distributionMeta()))

app.get('/profile', (c) => {
  const user = getAuthUser(c)
  const [row] = db.select().from(schema.distributionProfiles)
    .where(eq(schema.distributionProfiles.userId, user.id)).all()
  return success(c, {
    partner_code: partnerCode(user.id),
    display_name: user.displayName,
    cooperation_status: DISTRIBUTION_TERMS.cooperation_status,
    entity_type: row?.entityType || 'personal',
    contact_name: row?.contactName || '',
    phone: row?.phone || '',
    wechat: row?.wechat || '',
    email: row?.email || '',
    company_name: row?.companyName || '',
    terms: DISTRIBUTION_TERMS,
  })
})

app.put('/profile', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const entityType = String(body.entity_type || 'personal')
  if (entityType !== 'personal' && entityType !== 'company') return badRequest(c, '主体类型不正确')
  const contactName = String(body.contact_name || '').trim().slice(0, 40)
  const phone = String(body.phone || '').trim()
  const wechat = String(body.wechat || '').trim().slice(0, 40)
  const email = String(body.email || '').trim().slice(0, 80)
  const companyName = String(body.company_name || '').trim().slice(0, 80)
  if (phone && !/^[\d+\-\s]{6,20}$/.test(phone)) return badRequest(c, '手机号格式不正确')
  if (email && !email.includes('@')) return badRequest(c, '邮箱格式不正确')
  const ts = now()
  const values = {
    entityType,
    contactName,
    phone,
    wechat,
    email,
    companyName,
    updatedAt: ts,
  }
  const [existing] = db.select().from(schema.distributionProfiles)
    .where(eq(schema.distributionProfiles.userId, user.id)).all()
  if (existing) {
    db.update(schema.distributionProfiles).set(values).where(eq(schema.distributionProfiles.userId, user.id)).run()
  } else {
    db.insert(schema.distributionProfiles).values({ userId: user.id, ...values }).run()
  }
  return success(c, { saved: true })
})

app.get('/titles', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionTitles)
    .where(eq(schema.distributionTitles.userId, user.id))
    .orderBy(desc(schema.distributionTitles.id))
    .all()
  return success(c, {
    items: rows.map((row) => {
      const full = presentTitle(row)
      const episodes = full.episodes
      const copyrightStatus = episodes.some((item) => item.copyright_status === 'issue')
        ? 'issue'
        : episodes.length && episodes.every((item) => item.copyright_status === 'clear')
          ? 'clear'
          : 'pending'
      const filmStatus = !episodes.length
        ? 'empty'
        : episodes.some((item) => item.status === 'rejected')
          ? 'rejected'
          : episodes.every((item) => item.status === 'approved')
            ? 'approved'
            : 'uploaded'
      return {
        id: full.id,
        code: full.code,
        title: full.title,
        audience: full.audience,
        categories: full.categories,
        status: full.status,
        reject_reason: full.reject_reason,
        total_episodes: full.total_episodes,
        counts: full.counts,
        platforms: full.platforms,
        platform_status: full.platform_status,
        film_status: filmStatus,
        copyright_status: copyrightStatus,
        terms_accepted_at: full.terms_accepted_at,
        updated_at: full.updated_at,
        submitted_at: full.submitted_at,
        created_at: full.created_at,
        cover_url: full.covers.portrait_23.url || full.covers.landscape_169.url,
      }
    }),
  })
})

app.post('/titles', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let input: ReturnType<typeof parseTitleInput>
  try {
    input = parseTitleInput(body)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '内容不正确')
  }
  const ts = now()
  const inserted = db.insert(schema.distributionTitles).values({
    userId: user.id,
    status: 'draft',
    rejectReason: '',
    platformStatusJson: '{}',
    submittedAt: null,
    createdAt: ts,
    termsAcceptedAt: null,
    ...titlePatch(input, ts),
  }).run()
  const row = loadTitle(Number(inserted.lastInsertRowid))
  if (!row) return badRequest(c, '创建失败')
  return success(c, presentTitle(row, []))
})

app.get('/titles/:id', (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (!owns(user.id, user.role, row.userId)) return forbidden(c, '无权查看该剧目')
  return success(c, presentTitle(row))
})

app.put('/titles/:id', async (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (row.userId !== user.id) return forbidden(c, '无权修改该剧目')
  if (!EDITABLE_TITLE_STATUSES.has(row.status)) return badRequest(c, '当前状态不能修改，需等驳回后再改')
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let input: ReturnType<typeof parseTitleInput>
  try {
    input = parseTitleInput(body)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '内容不正确')
  }
  const existing = loadEpisodes(row.id)
  const maxWithVideo = existing.reduce((max, item) => item.videoPath ? Math.max(max, item.episodeNumber) : max, 0)
  if (input.total < maxWithVideo) return badRequest(c, `第 ${maxWithVideo} 集已有成片，总集数不能再减小`)
  const ts = now()
  db.update(schema.distributionTitles).set(titlePatch(input, ts)).where(eq(schema.distributionTitles.id, row.id)).run()
  const saved = loadTitle(row.id)
  return success(c, presentTitle(saved!))
})

app.patch('/titles/:id/note', async (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (row.userId !== user.id) return forbidden(c, '无权修改该剧目')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const note = String(body.note ?? '').trim()
  if (note.length > 2000) return badRequest(c, '备注不超过 2000 字')
  db.update(schema.distributionTitles).set({ note, updatedAt: now() }).where(eq(schema.distributionTitles.id, row.id)).run()
  return success(c, { note })
})

app.delete('/titles/:id', (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (row.userId !== user.id) return forbidden(c, '无权删除该剧目')
  if (row.status !== 'draft') return badRequest(c, '只有草稿可以删除')
  db.delete(schema.distributionEpisodes).where(eq(schema.distributionEpisodes.titleId, row.id)).run()
  db.delete(schema.distributionTitles).where(eq(schema.distributionTitles.id, row.id)).run()
  return success(c, { deleted: true })
})

app.post('/titles/:id/submit', async (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (row.userId !== user.id) return forbidden(c, '无权提交该剧目')
  if (!EDITABLE_TITLE_STATUSES.has(row.status)) return badRequest(c, '这部剧已经在审核或发行中')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  if (!body.accept_terms) return badRequest(c, '请先确认发行合作条款')
  const presented = presentTitle(row)
  const errors = submitErrors(presented)
  if (errors.length) return badRequest(c, errors[0]!)
  const ts = now()
  const platformStatus: Record<string, string> = {}
  for (const id of presented.platforms) platformStatus[id] = 'queued'
  db.update(schema.distributionTitles).set({
    status: 'submitted',
    rejectReason: '',
    platformStatusJson: JSON.stringify(platformStatus),
    termsAcceptedAt: ts,
    submittedAt: ts,
    updatedAt: ts,
  }).where(eq(schema.distributionTitles.id, row.id)).run()
  return success(c, presentTitle(loadTitle(row.id)!))
})

app.put('/titles/:id/episodes/:number', async (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (row.userId !== user.id) return forbidden(c, '无权修改该剧目')
  const number = Number(c.req.param('number'))
  if (!Number.isInteger(number) || number < 1 || number > row.totalEpisodes) return badRequest(c, '集数超出总集数')
  const existing = loadEpisodes(row.id).find((item) => item.episodeNumber === number)
  const editable = EDITABLE_TITLE_STATUSES.has(row.status) || existing?.status === 'rejected'
  if (!editable) return badRequest(c, '当前状态不能替换成片')
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let videoPath = ''
  try {
    videoPath = cleanPath(body.video_path)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '成片路径无效')
  }
  if (!videoPath) return badRequest(c, '请先上传成片')
  const name = String(body.name || `第${number}集`).trim().slice(0, 40) || `第${number}集`
  const duration = Number(body.duration_sec || 0)
  const durationSec = Number.isFinite(duration) && duration > 0 && duration < 60 * 60 ? Math.round(duration) : 0
  const highlight = body.highlight ? 1 : 0
  const ts = now()
  if (existing) {
    db.update(schema.distributionEpisodes).set({
      name,
      durationSec,
      videoPath,
      status: 'uploaded',
      safetyStatus: 'pending',
      copyrightStatus: 'pending',
      rejectReason: '',
      highlight,
      updatedAt: ts,
    }).where(eq(schema.distributionEpisodes.id, existing.id)).run()
  } else {
    db.insert(schema.distributionEpisodes).values({
      titleId: row.id,
      episodeNumber: number,
      name,
      durationSec,
      videoPath,
      status: 'uploaded',
      safetyStatus: 'pending',
      copyrightStatus: 'pending',
      rejectReason: '',
      highlight,
      createdAt: ts,
      updatedAt: ts,
    }).run()
  }
  db.update(schema.distributionTitles).set({ updatedAt: ts }).where(eq(schema.distributionTitles.id, row.id)).run()
  const saved = loadEpisodes(row.id).find((item) => item.episodeNumber === number)
  return success(c, presentEpisode(saved!))
})

app.delete('/titles/:id/episodes/:number', (c) => {
  const user = getAuthUser(c)
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  if (row.userId !== user.id) return forbidden(c, '无权修改该剧目')
  if (!EDITABLE_TITLE_STATUSES.has(row.status)) return badRequest(c, '当前状态不能删除成片')
  const number = Number(c.req.param('number'))
  const existing = loadEpisodes(row.id).find((item) => item.episodeNumber === number)
  if (!existing) return success(c, { deleted: true })
  db.delete(schema.distributionEpisodes).where(eq(schema.distributionEpisodes.id, existing.id)).run()
  return success(c, { deleted: true })
})

app.post('/media', async (c) => {
  const body = await c.req.parseBody()
  const file = body.file
  const kind = String(body.kind || '')
  if (!(file instanceof File)) return badRequest(c, '请选择文件')
  const isEpisode = kind === 'episode'
  const isCover = COVER_KEYS.includes(kind as typeof COVER_KEYS[number])
  const isImage = isCover || kind === 'character' || PROOF_KEYS.includes(kind as typeof PROOF_KEYS[number])
  if (!isEpisode && !isImage) return badRequest(c, '上传类型不正确')
  if (isEpisode && file.size > VIDEO_MAX_BYTES) return badRequest(c, '单集成片不超过 500MB')
  if (isImage && file.size > IMAGE_MAX_BYTES) return badRequest(c, '单张图片不超过 5MB')
  const lower = file.name.toLowerCase()
  if (isEpisode) {
    const ok = file.type.startsWith('video/') || ['.mp4', '.mov', '.webm', '.m4v'].some((ext) => lower.endsWith(ext))
    if (!ok) return badRequest(c, '成片仅支持 MP4 / MOV / WebM / M4V')
  } else {
    const ok = ['.jpg', '.jpeg', '.png'].some((ext) => lower.endsWith(ext))
    if (!ok) return badRequest(c, '图片仅支持 JPG / JPEG / PNG')
  }
  const arrayBuffer = await file.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)
  if (isCover) {
    const meta = await sharp(buffer, { failOn: 'none' }).metadata()
    const width = meta.width || 0
    const height = meta.height || 0
    const ratio = height ? width / height : 0
    const close = (expected: number) => Math.abs(ratio - expected) / expected <= 0.03
    if (kind === 'portrait_23' && !(width >= 480 && width <= 1080 && height >= 720 && height <= 1920 && close(2 / 3))) {
      return badRequest(c, '竖版 2:3 海报尺寸不符：宽 480–1080，高 720–1920，比例约 2:3')
    }
    if (kind === 'portrait_710' && !(width >= 350 && width <= 1400 && height >= 500 && height <= 2000 && close(7 / 10))) {
      return badRequest(c, '竖版 7:10 海报尺寸不符：宽 350–1400，高 500–2000，比例约 7:10')
    }
    if (kind === 'landscape_169' && !(width >= 1000 && height >= 600 && width <= 3840 && height <= 2160 && close(16 / 9))) {
      return badRequest(c, '横版 16:9 海报尺寸不符：宽不低于 1000，高不低于 600，比例约 16:9')
    }
  }
  const path = await saveUploadedFile(arrayBuffer, 'distribution', file.name)
  return success(c, { path, url: mediaUrl(path), name: file.name })
})

app.get('/revenues', (c) => {
  const user = getAuthUser(c)
  const month = String(c.req.query('month') || '')
  const platformId = String(c.req.query('platform_id') || '')
  const keyword = String(c.req.query('q') || '').trim()
  let rows = db.select().from(schema.distributionRevenues)
    .where(eq(schema.distributionRevenues.userId, user.id))
    .orderBy(desc(schema.distributionRevenues.id))
    .all()
  if (month) rows = rows.filter((row) => row.month === month)
  if (platformId) rows = rows.filter((row) => row.platformId === platformId)
  if (keyword) rows = rows.filter((row) => row.titleName.includes(keyword))
  const confirmed = rows.filter((row) => row.status === 'confirmed').reduce((sum, row) => sum + row.creatorCents, 0)
  return success(c, {
    total_creator_cents: confirmed,
    items: rows.map((row) => ({
      id: row.id,
      month: row.month,
      title_id: row.titleId,
      title_name: row.titleName,
      platform_id: row.platformId,
      platform_name: row.platformName,
      gross_cents: row.grossCents,
      creator_cents: row.creatorCents,
      status: row.status,
      note: row.note || '',
      created_at: row.createdAt,
    })),
  })
})

app.get('/wallet', (c) => success(c, walletOf(getAuthUser(c).id)))

app.get('/accounts', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionPayoutAccounts)
    .where(eq(schema.distributionPayoutAccounts.userId, user.id))
    .orderBy(desc(schema.distributionPayoutAccounts.id))
    .all()
  return success(c, { items: rows.map((row) => presentAccount(row, false)) })
})

app.post('/accounts', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const bankName = String(body.bank_name || '').trim()
  const accountName = String(body.account_name || '').trim()
  const accountNo = String(body.account_no || '').replace(/\s/g, '')
  if (bankName.length < 2 || bankName.length > 40) return badRequest(c, '请填写开户银行')
  if (accountName.length < 2 || accountName.length > 40) return badRequest(c, '请填写开户名')
  if (!/^\d{8,30}$/.test(accountNo)) return badRequest(c, '银行卡号需为 8–30 位数字')
  const existing = db.select().from(schema.distributionPayoutAccounts)
    .where(eq(schema.distributionPayoutAccounts.userId, user.id)).all()
  if (existing.length >= 5) return badRequest(c, '最多保存 5 张银行卡')
  const ts = now()
  const inserted = db.insert(schema.distributionPayoutAccounts).values({
    userId: user.id,
    bankName,
    accountName,
    accountNo,
    createdAt: ts,
  }).run()
  const [saved] = db.select().from(schema.distributionPayoutAccounts)
    .where(eq(schema.distributionPayoutAccounts.id, Number(inserted.lastInsertRowid))).all()
  return success(c, presentAccount(saved!, false))
})

app.delete('/accounts/:id', (c) => {
  const user = getAuthUser(c)
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.distributionPayoutAccounts)
    .where(and(eq(schema.distributionPayoutAccounts.id, id), eq(schema.distributionPayoutAccounts.userId, user.id))).all()
  if (!row) return notFound(c, '银行卡不存在')
  const pending = db.select().from(schema.distributionWithdrawals)
    .where(and(
      eq(schema.distributionWithdrawals.accountId, id),
      eq(schema.distributionWithdrawals.status, 'pending'),
    )).all()
  if (pending.length) return badRequest(c, '这张卡还有处理中的提现，暂不能删除')
  db.delete(schema.distributionPayoutAccounts).where(eq(schema.distributionPayoutAccounts.id, id)).run()
  return success(c, { deleted: true })
})

app.get('/withdrawals', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionWithdrawals)
    .where(eq(schema.distributionWithdrawals.userId, user.id))
    .orderBy(desc(schema.distributionWithdrawals.id))
    .all()
  const accounts = db.select().from(schema.distributionPayoutAccounts)
    .where(eq(schema.distributionPayoutAccounts.userId, user.id)).all()
  const byId = new Map(accounts.map((item) => [item.id, item]))
  return success(c, { items: rows.map((row) => presentWithdrawal(row, byId.get(row.accountId), false)) })
})

app.post('/withdrawals', async (c) => {
  const user = getAuthUser(c)
  if (shanghaiWeekday() === 0) return badRequest(c, '周日不开放提现，请工作日再申请')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const accountId = Number(body.account_id)
  const [account] = db.select().from(schema.distributionPayoutAccounts)
    .where(and(
      eq(schema.distributionPayoutAccounts.id, accountId),
      eq(schema.distributionPayoutAccounts.userId, user.id),
    )).all()
  if (!account) return badRequest(c, '请先添加收款银行卡')
  const cents = yuanToCents(body.amount_yuan)
  if (cents == null) return badRequest(c, '请填写提现金额')
  if (cents < MIN_WITHDRAW_CENTS) return badRequest(c, '满 100 元才能提现')
  const wallet = walletOf(user.id)
  if (cents > wallet.available_cents) return badRequest(c, '可提现余额不足')
  const ts = now()
  const inserted = db.insert(schema.distributionWithdrawals).values({
    userId: user.id,
    accountId: account.id,
    amountCents: cents,
    status: 'pending',
    rejectReason: '',
    requestedAt: ts,
    processedAt: null,
  }).run()
  const [saved] = db.select().from(schema.distributionWithdrawals)
    .where(eq(schema.distributionWithdrawals.id, Number(inserted.lastInsertRowid))).all()
  return success(c, presentWithdrawal(saved!, account, false))
})

app.get('/admin/titles', requireAdmin, (c) => {
  const rows = db.select().from(schema.distributionTitles).orderBy(desc(schema.distributionTitles.id)).all()
  const users = db.select().from(schema.users).all()
  const byId = new Map(users.map((item) => [item.id, item]))
  return success(c, {
    items: rows.map((row) => {
      const owner = byId.get(row.userId)
      const full = presentTitle(row)
      return {
        ...full,
        owner_name: owner?.displayName || owner?.username || `用户${row.userId}`,
        owner_username: owner?.username || '',
      }
    }),
  })
})

app.patch('/admin/titles/:id', requireAdmin, async (c) => {
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || row.status)
  if (!KNOWN.titleStatus.has(status) || status === 'draft') return badRequest(c, '状态不正确')
  const rejectReason = String(body.reject_reason ?? row.rejectReason ?? '').trim()
  if (status === 'rejected' && !rejectReason) return badRequest(c, '驳回时请写明原因，用户会按这个修改')
  const current = parseJson<Record<string, string>>(row.platformStatusJson, {})
  const incoming = body.platform_status && typeof body.platform_status === 'object'
    ? body.platform_status as Record<string, unknown>
    : null
  if (incoming) {
    for (const [id, value] of Object.entries(incoming)) {
      if (!platformById(id)) return badRequest(c, '平台不正确')
      const next = String(value || '')
      if (!KNOWN.platformStatus.has(next)) return badRequest(c, '平台状态不正确')
      current[id] = next
    }
  }
  const ts = now()
  db.update(schema.distributionTitles).set({
    status,
    rejectReason: status === 'rejected' ? rejectReason : '',
    platformStatusJson: JSON.stringify(current),
    updatedAt: ts,
  }).where(eq(schema.distributionTitles.id, row.id)).run()
  return success(c, presentTitle(loadTitle(row.id)!))
})

app.patch('/admin/titles/:id/episodes/:number', requireAdmin, async (c) => {
  const row = loadTitle(Number(c.req.param('id')))
  if (!row) return notFound(c, '剧目不存在')
  const number = Number(c.req.param('number'))
  const existing = loadEpisodes(row.id).find((item) => item.episodeNumber === number)
  if (!existing) return notFound(c, '这一集还没有成片')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || existing.status)
  const safety = String(body.safety_status || existing.safetyStatus)
  const copyright = String(body.copyright_status || existing.copyrightStatus)
  if (!KNOWN.episodeStatus.has(status)) return badRequest(c, '分集状态不正确')
  if (!KNOWN.safety.has(safety)) return badRequest(c, '内容安全状态不正确')
  if (!KNOWN.copyright.has(copyright)) return badRequest(c, '版权状态不正确')
  const rejectReason = String(body.reject_reason ?? '').trim()
  if (status === 'rejected' && !rejectReason) return badRequest(c, '驳回分集时请写明原因')
  db.update(schema.distributionEpisodes).set({
    status,
    safetyStatus: safety,
    copyrightStatus: copyright,
    rejectReason: status === 'rejected' ? rejectReason : '',
    updatedAt: now(),
  }).where(eq(schema.distributionEpisodes.id, existing.id)).run()
  const saved = loadEpisodes(row.id).find((item) => item.episodeNumber === number)
  return success(c, presentEpisode(saved!))
})

app.post('/admin/revenues', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const title = loadTitle(Number(body.title_id))
  if (!title) return badRequest(c, '请选择剧目')
  const platform = platformById(String(body.platform_id || ''))
  if (!platform) return badRequest(c, '请选择平台')
  const month = String(body.month || '')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return badRequest(c, '月份格式应为 YYYY-MM')
  const gross = yuanToCents(body.gross_yuan)
  if (gross == null) return badRequest(c, '请填写平台结算金额')
  const creator = Math.round(gross * CREATOR_SHARE_BPS / 10000)
  const ts = now()
  const inserted = db.insert(schema.distributionRevenues).values({
    userId: title.userId,
    titleId: title.id,
    titleName: title.title,
    platformId: platform.id,
    platformName: platform.name,
    month,
    grossCents: gross,
    creatorCents: creator,
    status: 'confirmed',
    note: String(body.note || '').trim().slice(0, 200),
    createdAt: ts,
  }).run()
  return success(c, {
    id: Number(inserted.lastInsertRowid),
    gross_cents: gross,
    creator_cents: creator,
  })
})

app.delete('/admin/revenues/:id', requireAdmin, (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.distributionRevenues).where(eq(schema.distributionRevenues.id, id)).all()
  if (!row) return notFound(c, '账单不存在')
  db.delete(schema.distributionRevenues).where(eq(schema.distributionRevenues.id, id)).run()
  return success(c, { deleted: true })
})

app.get('/admin/withdrawals', requireAdmin, (c) => {
  const rows = db.select().from(schema.distributionWithdrawals)
    .orderBy(desc(schema.distributionWithdrawals.id)).all()
  const accounts = db.select().from(schema.distributionPayoutAccounts).all()
  const users = db.select().from(schema.users).all()
  const accountById = new Map(accounts.map((item) => [item.id, item]))
  const userById = new Map(users.map((item) => [item.id, item]))
  return success(c, {
    items: rows.map((row) => {
      const owner = userById.get(row.userId)
      return {
        ...presentWithdrawal(row, accountById.get(row.accountId), true),
        user_id: row.userId,
        owner_name: owner?.displayName || owner?.username || `用户${row.userId}`,
      }
    }),
  })
})

app.patch('/admin/withdrawals/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.distributionWithdrawals).where(eq(schema.distributionWithdrawals.id, id)).all()
  if (!row) return notFound(c, '提现申请不存在')
  if (row.status !== 'pending') return badRequest(c, '这张申请已经处理过')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || '')
  if (status !== 'paid' && status !== 'rejected') return badRequest(c, '请标记为已打款或驳回')
  const rejectReason = String(body.reject_reason || '').trim()
  if (status === 'rejected' && !rejectReason) return badRequest(c, '驳回提现时请写明原因')
  const ts = now()
  db.update(schema.distributionWithdrawals).set({
    status,
    rejectReason: status === 'rejected' ? rejectReason : '',
    processedAt: ts,
  }).where(eq(schema.distributionWithdrawals.id, id)).run()
  return success(c, { id, status })
})

const REVIEW_STATUSES = new Set(['submitted', 'reviewing', 'approved', 'rejected'])
const IP_SOURCES = new Set(['番茄', '七猫', '知乎', '黑岩', '阅文', '其他'])
const CHANNEL_ACCOUNT_PLATFORMS = new Set(['douyin', 'hongguo', 'channels', 'tiktok'])

function clipText(raw: unknown, max: number) {
  return String(raw || '').trim().slice(0, max)
}

function userBrief(userId: number) {
  const [row] = db.select().from(schema.users).where(eq(schema.users.id, userId)).all()
  if (!row) return { id: userId, display_name: `用户${userId}` }
  return { id: row.id, display_name: row.displayName || row.username }
}

function parseOwnerCode(raw: unknown) {
  const matched = /^DR(\d+)$/i.exec(String(raw || '').trim())
  if (!matched) return 0
  return Number(matched[1])
}

app.get('/team', (c) => {
  const user = getAuthUser(c)
  const members = db.select().from(schema.distributionTeamMembers)
    .where(eq(schema.distributionTeamMembers.ownerUserId, user.id))
    .orderBy(desc(schema.distributionTeamMembers.id))
    .all()
  const joined = db.select().from(schema.distributionTeamMembers)
    .where(eq(schema.distributionTeamMembers.memberUserId, user.id))
    .orderBy(desc(schema.distributionTeamMembers.id))
    .all()
  return success(c, {
    code: partnerCode(user.id),
    members: members.map((row) => ({ ...userBrief(row.memberUserId), joined_at: row.createdAt })),
    joined: joined.map((row) => ({ ...userBrief(row.ownerUserId), joined_at: row.createdAt })),
  })
})

app.post('/team/join', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const ownerId = parseOwnerCode(body.code)
  if (!ownerId) return badRequest(c, '团长编号不正确，格式是 DR 加数字')
  if (ownerId === user.id) return badRequest(c, '不能加入自己的团')
  const [owner] = db.select().from(schema.users).where(eq(schema.users.id, ownerId)).all()
  if (!owner) return badRequest(c, '这个团长编号不存在')
  const [existing] = db.select().from(schema.distributionTeamMembers).where(and(
    eq(schema.distributionTeamMembers.ownerUserId, ownerId),
    eq(schema.distributionTeamMembers.memberUserId, user.id),
  )).all()
  if (existing) return success(c, { joined: true })
  db.insert(schema.distributionTeamMembers).values({
    ownerUserId: ownerId,
    memberUserId: user.id,
    createdAt: now(),
  }).run()
  return success(c, { joined: true })
})

app.get('/channel-accounts', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionChannelAccounts)
    .where(eq(schema.distributionChannelAccounts.userId, user.id))
    .orderBy(desc(schema.distributionChannelAccounts.id))
    .all()
  return success(c, {
    items: rows.map((row) => ({
      id: row.id,
      platform: row.platform,
      account_name: row.accountName,
      account_uid: row.accountUid,
      created_at: row.createdAt,
    })),
  })
})

app.post('/channel-accounts', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const platform = String(body.platform || '')
  if (!CHANNEL_ACCOUNT_PLATFORMS.has(platform)) return badRequest(c, '请选择抖音、红果、视频号或 TikTok')
  const accountName = clipText(body.account_name, 40)
  if (!accountName) return badRequest(c, '请填写账号名称')
  const count = db.select().from(schema.distributionChannelAccounts)
    .where(eq(schema.distributionChannelAccounts.userId, user.id)).all().length
  if (count >= 20) return badRequest(c, '最多保存 20 个发布账号')
  const inserted = db.insert(schema.distributionChannelAccounts).values({
    userId: user.id,
    platform,
    accountName,
    accountUid: clipText(body.account_uid, 64),
    createdAt: now(),
  }).run()
  return success(c, { id: Number(inserted.lastInsertRowid) })
})

app.delete('/channel-accounts/:id', (c) => {
  const user = getAuthUser(c)
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.distributionChannelAccounts)
    .where(eq(schema.distributionChannelAccounts.id, id)).all()
  if (!row || row.userId !== user.id) return notFound(c, '账号不存在')
  db.delete(schema.distributionChannelAccounts).where(eq(schema.distributionChannelAccounts.id, id)).run()
  return success(c, { deleted: true })
})

app.get('/activities', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionActivities)
    .orderBy(desc(schema.distributionActivities.id)).all()
  const mine = db.select().from(schema.distributionActivitySignups)
    .where(eq(schema.distributionActivitySignups.userId, user.id)).all()
  const signed = new Set(mine.map((row) => row.activityId))
  const visible = user.role === 'admin' ? rows : rows.filter((row) => row.status === 'open' || signed.has(row.id))
  return success(c, {
    items: visible.map((row) => ({
      id: row.id,
      title: row.title,
      summary: row.summary,
      starts_on: row.startsOn || '',
      ends_on: row.endsOn || '',
      status: row.status,
      signed: signed.has(row.id),
    })),
  })
})

app.post('/admin/activities', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const title = clipText(body.title, 40)
  if (!title) return badRequest(c, '请填写活动名称')
  const inserted = db.insert(schema.distributionActivities).values({
    title,
    summary: clipText(body.summary, 300),
    startsOn: clipText(body.starts_on, 10),
    endsOn: clipText(body.ends_on, 10),
    status: body.status === 'closed' ? 'closed' : 'open',
    createdAt: now(),
  }).run()
  return success(c, { id: Number(inserted.lastInsertRowid) })
})

app.post('/activities/:id/signup', async (c) => {
  const user = getAuthUser(c)
  const activityId = Number(c.req.param('id'))
  const [activity] = db.select().from(schema.distributionActivities)
    .where(eq(schema.distributionActivities.id, activityId)).all()
  if (!activity || activity.status !== 'open') return badRequest(c, '这个活动现在不开放报名')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const titleId = Number(body.title_id || 0)
  if (titleId) {
    const title = loadTitle(titleId)
    if (!title || title.userId !== user.id) return badRequest(c, '请选择自己的剧目')
  }
  const [existing] = db.select().from(schema.distributionActivitySignups).where(and(
    eq(schema.distributionActivitySignups.activityId, activityId),
    eq(schema.distributionActivitySignups.userId, user.id),
  )).all()
  if (existing) return success(c, { signed: true })
  db.insert(schema.distributionActivitySignups).values({
    activityId,
    userId: user.id,
    titleId: titleId || null,
    note: clipText(body.note, 200),
    status: 'submitted',
    createdAt: now(),
  }).run()
  return success(c, { signed: true })
})

function monthStamp(monthsAgo: number) {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() - monthsAgo)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function boundPair(raw: string) {
  const [left = '', right = ''] = String(raw || '').split('_')
  const lo = left ? Number(left) : undefined
  const hi = right ? Number(right) : undefined
  return {
    lo: lo != null && Number.isFinite(lo) ? lo : undefined,
    hi: hi != null && Number.isFinite(hi) ? hi : undefined,
  }
}

function coverUrl(objectKey: string) {
  const key = String(objectKey || '').trim()
  if (!key || !isOssConfigured()) return ''
  try { return signOssObjectKey(key) } catch { return '' }
}

function safeChapterHtml(raw: string) {
  return String(raw || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
}

function presentCatalogItem(row: typeof schema.distributionIpCatalog.$inferSelect) {
  return {
    ip_id: row.ipId,
    ip_book_id: row.ipBookId,
    ip_name: row.ipName,
    author_name: row.authorName,
    book_desc: row.bookDesc,
    book_score: row.bookScore,
    category_list: row.categoryList,
    categories: row.categoryList.split(',').map((item) => item.trim()).filter(Boolean),
    creation_status: row.creationStatus,
    gender: row.gender,
    ip_source: row.ipSource,
    ip_tier_level: row.ipTierLevel,
    word_num: row.wordNum,
    read_count: row.readCount,
    selected_count: row.selectedCount,
    shelved_count: row.shelvedCount,
    young_rate: row.youngRate,
    middle_rate: row.middleRate,
    old_rate: row.oldRate,
    novel_source: row.novelSource,
    thumb_url: coverUrl(row.coverOssKey),
    first_online_month: row.firstOnlineMonth,
    has_chapters: row.chaptersJson && row.chaptersJson !== '[]',
  }
}

app.get('/admin/ip-catalog', requireAdmin, (c) => {
  const q = c.req.query()
  const page = Math.max(1, Math.floor(Number(q.page || 1)) || 1)
  const pageSize = Math.min(50, Math.max(1, Math.floor(Number(q.page_size || 12)) || 12))
  const filters = []
  const keyword = String(q.q || '').trim().slice(0, 80).replace(/[%_]/g, '')
  const field = String(q.field || 'book_name')
  if (keyword && field === 'author_name') filters.push(like(schema.distributionIpCatalog.authorName, `%${keyword}%`))
  else if (keyword && field === 'book_id') filters.push(eq(schema.distributionIpCatalog.ipBookId, keyword))
  else if (keyword) filters.push(like(schema.distributionIpCatalog.ipName, `%${keyword}%`))

  const ipSource = String(q.ip_source || '')
  if (/^[1-9]$/.test(ipSource)) filters.push(eq(schema.distributionIpCatalog.ipSource, Number(ipSource)))
  const gender = String(q.gender || '')
  if (/^[012]$/.test(gender)) filters.push(eq(schema.distributionIpCatalog.gender, Number(gender)))
  const creation = String(q.creation_status || '')
  if (creation === '0' || creation === '1') filters.push(eq(schema.distributionIpCatalog.creationStatus, Number(creation)))
  const category = String(q.category || '').trim().slice(0, 40).replace(/[%_,]/g, '')
  if (category) {
    filters.push(sql`(',' || ${schema.distributionIpCatalog.categoryList} || ',') LIKE ${`%,${category},%`}`)
  }

  const shelf = String(q.shelf || '')
  if (shelf === '1m') filters.push(sql`${schema.distributionIpCatalog.firstOnlineMonth} > ${monthStamp(1)}`)
  else if (shelf === '1-3m') {
    filters.push(sql`${schema.distributionIpCatalog.firstOnlineMonth} > ${monthStamp(3)}`)
    filters.push(sql`${schema.distributionIpCatalog.firstOnlineMonth} < ${monthStamp(1)}`)
  } else if (shelf === '3-6m') {
    filters.push(sql`${schema.distributionIpCatalog.firstOnlineMonth} > ${monthStamp(6)}`)
    filters.push(sql`${schema.distributionIpCatalog.firstOnlineMonth} < ${monthStamp(3)}`)
  } else if (shelf === '6m+') filters.push(sql`${schema.distributionIpCatalog.firstOnlineMonth} < ${monthStamp(6)}`)

  const shelved = String(q.shelved || '')
  if (shelved === '0') filters.push(sql`${schema.distributionIpCatalog.shelvedCount} < 1`)
  else if (shelved === '1-2') {
    filters.push(sql`${schema.distributionIpCatalog.shelvedCount} > 0`)
    filters.push(sql`${schema.distributionIpCatalog.shelvedCount} < 3`)
  } else if (shelved === '3-5') {
    filters.push(sql`${schema.distributionIpCatalog.shelvedCount} > 2`)
    filters.push(sql`${schema.distributionIpCatalog.shelvedCount} < 6`)
  } else if (shelved === '5+') filters.push(sql`${schema.distributionIpCatalog.shelvedCount} > 5`)

  const words = boundPair(String(q.words || ''))
  if (words.lo != null) filters.push(sql`${schema.distributionIpCatalog.wordNum} > ${words.lo - 1}`)
  if (words.hi != null) filters.push(sql`${schema.distributionIpCatalog.wordNum} < ${words.hi}`)
  const score = boundPair(String(q.score || ''))
  if (score.lo != null) filters.push(sql`CAST(${schema.distributionIpCatalog.bookScore} AS REAL) > ${score.lo - 0.0001}`)
  if (score.hi != null) filters.push(sql`CAST(${schema.distributionIpCatalog.bookScore} AS REAL) < ${score.hi}`)
  const readers = boundPair(String(q.readers || ''))
  if (readers.lo != null) filters.push(sql`${schema.distributionIpCatalog.readCount} > ${readers.lo - 1}`)
  if (readers.hi != null) filters.push(sql`${schema.distributionIpCatalog.readCount} < ${readers.hi}`)

  const where = filters.length ? and(...filters) : undefined
  const [countRow] = db.select({ n: sql<number>`count(*)` }).from(schema.distributionIpCatalog).where(where).all()
  const [coverReady] = db.select({ n: sql<number>`count(*)` }).from(schema.distributionIpCatalog)
    .where(sql`${schema.distributionIpCatalog.coverOssKey} != ''`).all()
  const [chapterReady] = db.select({ n: sql<number>`count(distinct ip_id)` }).from(schema.distributionIpChapters).all()
  const rows = db.select().from(schema.distributionIpCatalog)
    .where(where)
    .orderBy(asc(schema.distributionIpCatalog.sortIndex))
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all()
  const metaRows = db.select().from(schema.distributionIpCatalogMeta).all()
  const meta = Object.fromEntries(metaRows.map((row) => [row.key, row.value]))
  let categories: Array<{ category_id: number; name: string }> = []
  try { categories = JSON.parse(meta.categories || '[]') } catch { categories = [] }
  const hiddenCategories = new Set(['双男主', '动漫衍生', '双女主', '女频衍生', '男频衍生'])
  categories = categories.filter((item) => item?.name && !hiddenCategories.has(String(item.name).trim()))
  return success(c, {
    items: rows.map(presentCatalogItem),
    total: Number(countRow?.n || 0),
    page,
    page_size: pageSize,
    synced_at: meta.synced_at || '',
    categories,
    cover_ready: Number(coverReady?.n || 0),
    chapter_ready: Number(chapterReady?.n || 0),
  })
})

app.get('/admin/ip-catalog/:ipId', requireAdmin, (c) => {
  const ipId = String(c.req.param('ipId') || '').trim()
  const [row] = db.select().from(schema.distributionIpCatalog)
    .where(eq(schema.distributionIpCatalog.ipId, ipId)).all()
  if (!row) return notFound(c, '这本书不在本地库里')
  const chapters = db.select().from(schema.distributionIpChapters)
    .where(eq(schema.distributionIpChapters.ipId, ipId)).all()
  return success(c, {
    ...presentCatalogItem(row),
    chapters: chapters.map((chapter) => ({
      id: chapter.chapterId,
      title: chapter.title,
      content: safeChapterHtml(chapter.content),
    })),
  })
})

app.get('/ip-applies', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionIpApplies)
    .where(eq(schema.distributionIpApplies.userId, user.id))
    .orderBy(desc(schema.distributionIpApplies.id)).all()
  return success(c, { items: rows.map(presentIpApply) })
})

app.post('/ip-applies', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const bookName = clipText(body.book_name, 40)
  const source = clipText(body.source, 10)
  if (!bookName) return badRequest(c, '请填写书名')
  if (!IP_SOURCES.has(source)) return badRequest(c, '请选择版权来源')
  const ts = now()
  const inserted = db.insert(schema.distributionIpApplies).values({
    userId: user.id,
    bookName,
    source,
    note: clipText(body.note, 300),
    status: 'submitted',
    reviewNote: '',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return success(c, { id: Number(inserted.lastInsertRowid) })
})

app.get('/admin/ip-applies', requireAdmin, (c) => {
  const rows = db.select().from(schema.distributionIpApplies)
    .orderBy(desc(schema.distributionIpApplies.id)).all()
  return success(c, {
    items: rows.map((row) => ({ ...presentIpApply(row), user: userBrief(row.userId) })),
  })
})

app.patch('/admin/ip-applies/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.distributionIpApplies).where(eq(schema.distributionIpApplies.id, id)).all()
  if (!row) return notFound(c, '申请不存在')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || '')
  if (!REVIEW_STATUSES.has(status)) return badRequest(c, '状态不正确')
  db.update(schema.distributionIpApplies).set({
    status,
    reviewNote: clipText(body.review_note, 200),
    updatedAt: now(),
  }).where(eq(schema.distributionIpApplies.id, id)).run()
  return success(c, { id, status })
})

app.get('/collects', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionCollects)
    .where(eq(schema.distributionCollects.userId, user.id))
    .orderBy(desc(schema.distributionCollects.id)).all()
  return success(c, { items: rows.map(presentCollect) })
})

app.post('/collects', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const title = clipText(body.title, 40)
  if (!title) return badRequest(c, '请填写剧名')
  const episodes = Math.floor(Number(body.episodes || 1))
  if (!Number.isFinite(episodes) || episodes < 1 || episodes > 200) return badRequest(c, '集数要在 1 到 200 之间')
  const ts = now()
  const inserted = db.insert(schema.distributionCollects).values({
    userId: user.id,
    title,
    language: clipText(body.language, 20),
    episodes,
    link: clipText(body.link, 300),
    note: clipText(body.note, 300),
    status: 'submitted',
    reviewNote: '',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return success(c, { id: Number(inserted.lastInsertRowid) })
})

app.get('/admin/collects', requireAdmin, (c) => {
  const rows = db.select().from(schema.distributionCollects)
    .orderBy(desc(schema.distributionCollects.id)).all()
  return success(c, {
    items: rows.map((row) => ({ ...presentCollect(row), user: userBrief(row.userId) })),
  })
})

app.patch('/admin/collects/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.distributionCollects).where(eq(schema.distributionCollects.id, id)).all()
  if (!row) return notFound(c, '收集记录不存在')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || '')
  if (!REVIEW_STATUSES.has(status)) return badRequest(c, '状态不正确')
  db.update(schema.distributionCollects).set({
    status,
    reviewNote: clipText(body.review_note, 200),
    updatedAt: now(),
  }).where(eq(schema.distributionCollects.id, id)).run()
  return success(c, { id, status })
})

app.get('/stats', (c) => {
  const user = getAuthUser(c)
  const platformId = String(c.req.query('platform_id') || '')
  const rows = db.select().from(schema.distributionPlayStats)
    .where(eq(schema.distributionPlayStats.userId, user.id))
    .orderBy(desc(schema.distributionPlayStats.statDate), desc(schema.distributionPlayStats.id))
    .all()
    .filter((row) => !platformId || row.platformId === platformId)
  return success(c, { items: rows.map(presentStat) })
})

app.get('/admin/stats', requireAdmin, (c) => {
  const platformId = String(c.req.query('platform_id') || '')
  const rows = db.select().from(schema.distributionPlayStats)
    .orderBy(desc(schema.distributionPlayStats.statDate), desc(schema.distributionPlayStats.id))
    .all()
    .filter((row) => !platformId || row.platformId === platformId)
  return success(c, {
    items: rows.map((row) => ({ ...presentStat(row), user: userBrief(row.userId) })),
  })
})

app.post('/admin/stats', requireAdmin, async (c) => {
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const title = loadTitle(Number(body.title_id))
  if (!title) return badRequest(c, '剧目不存在')
  const platformId = String(body.platform_id || '')
  if (!platformById(platformId)) return badRequest(c, '平台不正确')
  const statDate = clipText(body.stat_date, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(statDate)) return badRequest(c, '日期格式用 YYYY-MM-DD')
  const playCount = Math.max(0, Math.floor(Number(body.play_count || 0)))
  const revenueCents = Math.max(0, Math.round(Number(body.revenue_yuan || 0) * 100))
  const inserted = db.insert(schema.distributionPlayStats).values({
    userId: title.userId,
    titleId: title.id,
    platformId,
    statDate,
    playCount,
    revenueCents,
    note: clipText(body.note, 200),
    createdAt: now(),
  }).run()
  return success(c, { id: Number(inserted.lastInsertRowid) })
})

app.get('/notices', (c) => {
  const user = getAuthUser(c)
  const rows = db.select().from(schema.distributionRevenues)
    .where(eq(schema.distributionRevenues.userId, user.id))
    .orderBy(desc(schema.distributionRevenues.month)).all()
  const months = new Map<string, { month: string; gross_cents: number; creator_cents: number; count: number }>()
  for (const row of rows) {
    const current = months.get(row.month) || { month: row.month, gross_cents: 0, creator_cents: 0, count: 0 }
    current.gross_cents += row.grossCents
    current.creator_cents += row.creatorCents
    current.count += 1
    months.set(row.month, current)
  }
  return success(c, { items: [...months.values()] })
})

function presentIpApply(row: typeof schema.distributionIpApplies.$inferSelect) {
  return {
    id: row.id,
    book_name: row.bookName,
    source: row.source,
    note: row.note || '',
    status: row.status,
    review_note: row.reviewNote || '',
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}

function presentCollect(row: typeof schema.distributionCollects.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    language: row.language,
    episodes: row.episodes,
    link: row.link || '',
    note: row.note || '',
    status: row.status,
    review_note: row.reviewNote || '',
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
}

function presentStat(row: typeof schema.distributionPlayStats.$inferSelect) {
  const title = loadTitle(row.titleId)
  const platform = platformById(row.platformId)
  return {
    id: row.id,
    title_id: row.titleId,
    title_name: title?.title || `剧目${row.titleId}`,
    platform_id: row.platformId,
    platform_name: platform?.name || row.platformId,
    stat_date: row.statDate,
    play_count: row.playCount,
    revenue_cents: row.revenueCents,
    note: row.note || '',
  }
}

export default app
