import { Hono } from 'hono'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { db, schema } from '../db/index.js'
import { getAuthUser, requireAdmin, type AuthVariables } from '../middleware/auth.js'
import { badRequest, forbidden, notFound, now, success } from '../utils/response.js'
import { saveUploadedFile } from '../utils/storage.js'
import { resolveDisplayMediaUrl } from '../utils/media-display-url.js'
import {
  ASPECT_RATIOS,
  CATEGORIES,
  IMAGE_MAX_BYTES,
  LEVELS,
  MAX_ATTACHMENTS,
  MAX_EPISODES,
  MAX_TRIAL_FILES,
  MODES,
  OPEN_APPLICATION_STATUSES,
  PRICE_UNITS,
  SHARE_BASES,
  SPECIALTIES,
  VIDEO_MAX_BYTES,
  levelRank,
  orderHallMeta,
} from '../data/order-hall-catalog.js'

const app = new Hono<{ Variables: AuthVariables }>()

// 测试期仅管理员可用；正式开放时设置 ORDER_HALL_OPEN=1
app.use('*', async (c, next) => {
  if (process.env.ORDER_HALL_OPEN !== '1' && getAuthUser(c).role !== 'admin') {
    return forbidden(c, '接单大厅暂未开放')
  }
  await next()
})

type ProjectRow = typeof schema.orderProjects.$inferSelect
type ApplicationRow = typeof schema.orderApplications.$inferSelect
type ProducerRow = typeof schema.orderProducers.$inferSelect
type DeliveryRow = typeof schema.orderDeliveries.$inferSelect
type SettlementRow = typeof schema.orderSettlements.$inferSelect
type FileItem = { path: string; name: string; kind: 'video' | 'image' | 'file' }

const VIDEO_EXT = ['.mp4', '.mov', '.webm', '.m4v']
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp']
const DOC_EXT = ['.pdf', '.doc', '.docx', '.txt', '.md', '.xlsx', '.zip']
const HALL_STATUSES = ['open', 'reviewing', 'in_production']
const ids = (list: readonly { id: string }[]) => new Set<string>(list.map((item) => item.id))
const KNOWN = {
  category: ids(CATEGORIES),
  mode: ids(MODES),
  unit: ids(PRICE_UNITS),
  basis: ids(SHARE_BASES),
  level: ids(LEVELS),
  aspect: ids(ASPECT_RATIOS),
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function mediaUrl(path: string) {
  if (!path) return ''
  return resolveDisplayMediaUrl(path) || `/${path}`
}

function cleanPath(raw: unknown) {
  const value = String(raw || '').trim().replace(/^\/+/, '')
  if (!value) return ''
  if (!value.startsWith('static/order-hall/') || value.includes('..')) throw new Error('文件路径无效')
  return value
}

function fileKind(name: string): FileItem['kind'] {
  const lower = name.toLowerCase()
  if (VIDEO_EXT.some((ext) => lower.endsWith(ext))) return 'video'
  if (IMAGE_EXT.some((ext) => lower.endsWith(ext))) return 'image'
  return 'file'
}

function parseFiles(raw: unknown, max: number, label: string): FileItem[] {
  if (raw == null) return []
  if (!Array.isArray(raw)) throw new Error(`${label}格式不正确`)
  const out: FileItem[] = []
  for (const item of raw) {
    const row: Record<string, unknown> = item && typeof item === 'object' ? item as Record<string, unknown> : { path: item }
    const path = cleanPath(row.path)
    if (!path) continue
    const name = String(row.name || path.split('/').pop() || '').slice(0, 120)
    out.push({ path, name, kind: fileKind(path) })
    if (out.length >= max) break
  }
  return out
}

function presentFiles(raw: string | null | undefined) {
  return parseJson<FileItem[]>(raw, []).map((item) => ({ ...item, url: mediaUrl(item.path) }))
}

function yuanToCents(input: unknown, { allowZero = false, allowNegative = false } = {}) {
  const value = typeof input === 'string' ? input.trim() : input
  if (value === '' || value == null) return null
  const amount = Number(value)
  if (!Number.isFinite(amount)) return null
  const cents = Math.round(amount * 100)
  if (!allowNegative && cents < 0) return null
  if (!allowZero && cents === 0) return null
  if (Math.abs(cents) > 1_000_000_000_00) return null
  return cents
}

function projectCode(id: number) {
  return `JD${String(id).padStart(6, '0')}`
}

function deadlinePassed(deadline: string | null) {
  if (!deadline) return false
  const end = /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? `${deadline}T23:59:59+08:00` : deadline
  const ts = Date.parse(end)
  return Number.isFinite(ts) && ts < Date.now()
}

function addDays(iso: string, days: number) {
  return new Date(Date.parse(iso) + days * 86400000).toISOString()
}

function totalMinutes(row: ProjectRow) {
  return (row.totalEpisodes * row.episodeSeconds) / 60
}

/** 保底与一次性在全部验收后结清；按集在每集验收时结算；分成不预估。 */
function estimateCents(row: ProjectRow) {
  if (row.mode === 'guarantee') {
    return row.priceUnit === 'minute'
      ? Math.round(row.unitPriceCents * totalMinutes(row))
      : row.unitPriceCents * row.totalEpisodes
  }
  if (row.mode === 'per_episode') return row.unitPriceCents * row.totalEpisodes
  if (row.mode === 'one_off') return row.totalPriceCents
  return 0
}

function loadProject(id: number) {
  const [row] = db.select().from(schema.orderProjects).where(eq(schema.orderProjects.id, id)).all()
  return row || null
}

function loadProducer(userId: number) {
  const [row] = db.select().from(schema.orderProducers).where(eq(schema.orderProducers.userId, userId)).all()
  return row || null
}

function loadApplication(projectId: number, userId: number) {
  const [row] = db.select().from(schema.orderApplications)
    .where(and(eq(schema.orderApplications.projectId, projectId), eq(schema.orderApplications.userId, userId)))
    .all()
  return row || null
}

function projectApplications(projectId: number) {
  return db.select().from(schema.orderApplications)
    .where(eq(schema.orderApplications.projectId, projectId))
    .orderBy(desc(schema.orderApplications.id))
    .all()
}

function projectDeliveries(projectId: number) {
  return db.select().from(schema.orderDeliveries)
    .where(eq(schema.orderDeliveries.projectId, projectId))
    .all()
    .sort((a, b) => a.episodeNumber - b.episodeNumber)
}

function projectSettlements(projectId: number) {
  return db.select().from(schema.orderSettlements)
    .where(eq(schema.orderSettlements.projectId, projectId))
    .orderBy(desc(schema.orderSettlements.id))
    .all()
}

function activeApplicantCount(projectId: number) {
  return projectApplications(projectId).filter((row) => row.status !== 'withdrawn').length
}

function canTakeOrders(producer: ProducerRow | null) {
  return Boolean(producer?.level) && producer?.status !== 'suspended'
}

function eligibility(project: ProjectRow, producer: ProducerRow | null) {
  if (!producer || !producer.level) return { ok: false, reason: '先完成承制方入驻和评级，才能报名项目' }
  if (producer.status === 'suspended') return { ok: false, reason: '账号已暂停接单，请联系运营' }
  if (levelRank(producer.level) < levelRank(project.minLevel)) {
    return { ok: false, reason: `这个项目需要 ${project.minLevel} 级及以上，你当前是 ${producer.level} 级` }
  }
  return { ok: true, reason: '' }
}

function presentProject(row: ProjectRow, opts: { detail?: boolean; showFiles?: boolean } = {}) {
  const base = {
    id: row.id,
    code: projectCode(row.id),
    title: row.title,
    subtitle: row.subtitle || '',
    category: row.category,
    tags: parseJson<string[]>(row.tagsJson, []),
    total_episodes: row.totalEpisodes,
    episode_seconds: row.episodeSeconds,
    total_minutes: Math.round(totalMinutes(row) * 10) / 10,
    aspect_ratio: row.aspectRatio,
    cycle_days: row.cycleDays,
    mode: row.mode,
    price_unit: row.priceUnit || '',
    unit_price_cents: row.unitPriceCents,
    total_price_cents: row.totalPriceCents,
    share_basis: row.shareBasis || '',
    share_bps: row.shareBps,
    estimate_cents: estimateCents(row),
    min_level: row.minLevel,
    max_applicants: row.maxApplicants,
    applicant_count: activeApplicantCount(row.id),
    apply_deadline: row.applyDeadline || '',
    deadline_passed: deadlinePassed(row.applyDeadline),
    urgent: row.urgent === 1,
    featured: row.featured === 1,
    status: row.status,
    awarded_user_id: row.awardedUserId,
    awarded_at: row.awardedAt,
    due_at: row.dueAt,
    completed_at: row.completedAt,
    published_at: row.publishedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  }
  if (!opts.detail) return base
  return {
    ...base,
    synopsis: row.synopsis || '',
    script_source: row.scriptSource || '',
    trial_requirements: row.trialRequirements || '',
    attachments: opts.showFiles ? presentFiles(row.attachmentsJson) : [],
    attachments_locked: !opts.showFiles && parseJson<FileItem[]>(row.attachmentsJson, []).length > 0,
  }
}

function presentApplication(row: ApplicationRow) {
  return {
    id: row.id,
    project_id: row.projectId,
    user_id: row.userId,
    status: row.status,
    pitch: row.pitch || '',
    trial_files: presentFiles(row.trialJson),
    trial_note: row.trialNote || '',
    score: row.score,
    review_note: row.reviewNote || '',
    submitted_at: row.submittedAt,
    reviewed_at: row.reviewedAt,
    created_at: row.createdAt,
  }
}

function presentProducer(row: ProducerRow | null, userId: number) {
  return {
    user_id: userId,
    team_name: row?.teamName || '',
    contact_name: row?.contactName || '',
    phone: row?.phone || '',
    wechat: row?.wechat || '',
    team_size: row?.teamSize || 1,
    intro: row?.intro || '',
    specialties: parseJson<string[]>(row?.specialtiesJson, []),
    portfolio: presentFiles(row?.portfolioJson),
    trial_files: presentFiles(row?.trialJson),
    status: row?.status || 'draft',
    level: row?.level || '',
    review_note: row?.reviewNote || '',
    applied_at: row?.appliedAt || null,
    rated_at: row?.ratedAt || null,
    can_take_orders: canTakeOrders(row),
  }
}

function presentDelivery(row: DeliveryRow) {
  return {
    id: row.id,
    project_id: row.projectId,
    episode_number: row.episodeNumber,
    video_path: row.videoPath,
    video_url: mediaUrl(row.videoPath),
    duration_sec: row.durationSec,
    note: row.note || '',
    status: row.status,
    reject_reason: row.rejectReason || '',
    revision: row.revision,
    submitted_at: row.submittedAt,
    reviewed_at: row.reviewedAt,
  }
}

function presentSettlement(row: SettlementRow) {
  return {
    id: row.id,
    project_id: row.projectId,
    user_id: row.userId,
    kind: row.kind,
    episode_number: row.episodeNumber,
    month: row.month || '',
    base_cents: row.baseCents,
    amount_cents: row.amountCents,
    status: row.status,
    note: row.note || '',
    created_at: row.createdAt,
  }
}

function deliveryProgress(project: ProjectRow, deliveries = projectDeliveries(project.id)) {
  return {
    total: project.totalEpisodes,
    submitted: deliveries.length,
    accepted: deliveries.filter((row) => row.status === 'accepted').length,
    pending: deliveries.filter((row) => row.status === 'submitted').length,
    rejected: deliveries.filter((row) => row.status === 'rejected').length,
  }
}

function userNames() {
  const users = db.select().from(schema.users).all()
  const producers = db.select().from(schema.orderProducers).all()
  const teamBy = new Map(producers.map((row) => [row.userId, row.teamName]))
  return (userId: number | null | undefined) => {
    if (!userId) return ''
    const user = users.find((item) => item.id === userId)
    return teamBy.get(userId) || user?.displayName || user?.username || `用户${userId}`
  }
}

function parseProjectInput(body: Record<string, unknown>) {
  const title = String(body.title ?? '').trim()
  if (!title) throw new Error('请填写项目名')
  if (title.length > 40) throw new Error('项目名不超过 40 个字')
  const subtitle = String(body.subtitle ?? '').trim().slice(0, 60)
  const category = String(body.category ?? '')
  if (!KNOWN.category.has(category)) throw new Error('请选择项目分类')
  const tags = (Array.isArray(body.tags) ? body.tags : [])
    .map((item) => String(item || '').trim()).filter(Boolean).slice(0, 6)
  if (tags.some((tag) => tag.length > 12)) throw new Error('标签不超过 12 个字')

  const synopsis = String(body.synopsis ?? '').trim()
  if (synopsis.length > 4000) throw new Error('项目说明不超过 4000 字')
  const scriptSource = String(body.script_source ?? '').trim().slice(0, 200)
  const trialRequirements = String(body.trial_requirements ?? '').trim()
  if (trialRequirements.length > 2000) throw new Error('试稿要求不超过 2000 字')

  const totalEpisodes = Number(body.total_episodes)
  if (!Number.isInteger(totalEpisodes) || totalEpisodes < 1 || totalEpisodes > MAX_EPISODES) {
    throw new Error(`交付集数需在 1 到 ${MAX_EPISODES} 之间`)
  }
  const episodeSeconds = Number(body.episode_seconds)
  if (!Number.isInteger(episodeSeconds) || episodeSeconds < 5 || episodeSeconds > 3600) {
    throw new Error('单集时长需在 5 秒到 60 分钟之间')
  }
  const aspectRatio = String(body.aspect_ratio ?? '9:16')
  if (!KNOWN.aspect.has(aspectRatio)) throw new Error('画面比例不正确')
  const cycleDays = Number(body.cycle_days)
  if (!Number.isInteger(cycleDays) || cycleDays < 1 || cycleDays > 365) throw new Error('项目周期需在 1 到 365 天之间')

  const mode = String(body.mode ?? '')
  if (!KNOWN.mode.has(mode)) throw new Error('请选择合作方式')
  let priceUnit: string | null = null
  let unitPriceCents = 0
  let totalPriceCents = 0
  let shareBasis: string | null = null
  let shareBps = 0
  if (mode === 'guarantee') {
    priceUnit = String(body.price_unit ?? '')
    if (!KNOWN.unit.has(priceUnit)) throw new Error('保底项目请选择按分钟或按集定价')
    const cents = yuanToCents(body.unit_price_yuan)
    if (cents == null) throw new Error('请填写保底单价')
    unitPriceCents = cents
  } else if (mode === 'per_episode') {
    priceUnit = 'episode'
    const cents = yuanToCents(body.unit_price_yuan)
    if (cents == null) throw new Error('请填写每集结算价')
    unitPriceCents = cents
  } else if (mode === 'one_off') {
    const cents = yuanToCents(body.total_price_yuan)
    if (cents == null) throw new Error('请填写一次性结算总价')
    totalPriceCents = cents
  } else {
    shareBasis = String(body.share_basis ?? '')
    if (!KNOWN.basis.has(shareBasis)) throw new Error('分成项目请选择利润分成或流水分成')
    const percent = Number(body.share_percent)
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) throw new Error('分成比例需在 0 到 100% 之间')
    shareBps = Math.round(percent * 100)
  }

  const minLevel = String(body.min_level ?? 'C')
  if (!KNOWN.level.has(minLevel)) throw new Error('评级门槛不正确')
  const maxApplicants = Number(body.max_applicants)
  if (!Number.isInteger(maxApplicants) || maxApplicants < 1 || maxApplicants > 500) throw new Error('报名名额需在 1 到 500 之间')
  const applyDeadline = String(body.apply_deadline ?? '').trim()
  if (applyDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(applyDeadline)) throw new Error('报名截止日期格式应为 YYYY-MM-DD')
  const attachments = parseFiles(body.attachments, MAX_ATTACHMENTS, '项目资料')

  return {
    title,
    subtitle,
    category,
    tagsJson: JSON.stringify(tags),
    synopsis,
    scriptSource,
    attachmentsJson: JSON.stringify(attachments),
    totalEpisodes,
    episodeSeconds,
    aspectRatio,
    cycleDays,
    mode,
    priceUnit,
    unitPriceCents,
    totalPriceCents,
    shareBasis,
    shareBps,
    minLevel,
    maxApplicants,
    trialRequirements,
    applyDeadline: applyDeadline || null,
    urgent: body.urgent ? 1 : 0,
    featured: body.featured ? 1 : 0,
  }
}

function insertSettlement(values: Omit<typeof schema.orderSettlements.$inferInsert, 'createdAt' | 'status'>) {
  db.insert(schema.orderSettlements).values({ ...values, status: 'confirmed', createdAt: now() }).run()
}

/** 全部分集验收通过后：项目完结，保底和一次性在这里一次结清。 */
function completeIfAllAccepted(project: ProjectRow, adminId: number) {
  const progress = deliveryProgress(project)
  if (progress.accepted < project.totalEpisodes || !project.awardedUserId) return
  const ts = now()
  const lumpKind = project.mode === 'guarantee' || project.mode === 'one_off' ? project.mode : null
  if (lumpKind) {
    const already = projectSettlements(project.id)
      .some((row) => row.kind === lumpKind && row.status === 'confirmed')
    if (!already) {
      insertSettlement({
        projectId: project.id,
        userId: project.awardedUserId,
        kind: lumpKind,
        baseCents: 0,
        amountCents: estimateCents(project),
        note: lumpKind === 'guarantee' ? '全部分集验收通过，保底收益结清' : '全部交付验收通过，一次性结清',
        createdBy: adminId,
      })
    }
  }
  db.update(schema.orderProjects).set({ status: 'completed', completedAt: ts, updatedAt: ts })
    .where(eq(schema.orderProjects.id, project.id)).run()
}

// ---------- 承制方 ----------

app.get('/meta', (c) => success(c, orderHallMeta()))

app.get('/projects', (c) => {
  const user = getAuthUser(c)
  const category = String(c.req.query('category') || '')
  const mode = String(c.req.query('mode') || '')
  const keyword = String(c.req.query('q') || '').trim()
  const sort = String(c.req.query('sort') || 'recommended')
  const onlyEligible = c.req.query('eligible') === '1'
  const producer = loadProducer(user.id)
  let rows = db.select().from(schema.orderProjects)
    .where(inArray(schema.orderProjects.status, HALL_STATUSES))
    .all()
  if (category) rows = rows.filter((row) => row.category === category)
  if (mode) rows = rows.filter((row) => row.mode === mode)
  if (keyword) {
    rows = rows.filter((row) => [row.title, row.subtitle || '', row.tagsJson, row.synopsis || ''].some((text) => text.includes(keyword)))
  }
  if (onlyEligible) rows = rows.filter((row) => eligibility(row, producer).ok)
  const mine = db.select().from(schema.orderApplications).where(eq(schema.orderApplications.userId, user.id)).all()
  const mineBy = new Map(mine.map((row) => [row.projectId, row]))
  const items = rows.map((row) => {
    const check = eligibility(row, producer)
    return {
      ...presentProject(row),
      my_status: mineBy.get(row.id)?.status || '',
      eligible: check.ok,
      ineligible_reason: check.reason,
    }
  })
  const statusRank: Record<string, number> = { open: 0, reviewing: 1, in_production: 2 }
  items.sort((a, b) => {
    const byStatus = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9)
    if (byStatus) return byStatus
    if (sort === 'price') return b.estimate_cents - a.estimate_cents
    if (sort === 'deadline') return (a.apply_deadline || '9999').localeCompare(b.apply_deadline || '9999')
    if (sort === 'latest') return (b.published_at || '').localeCompare(a.published_at || '')
    const weight = (item: typeof a) => (item.featured ? 2 : 0) + (item.urgent ? 1 : 0)
    return weight(b) - weight(a) || (b.published_at || '').localeCompare(a.published_at || '')
  })
  return success(c, {
    items,
    producer: { status: producer?.status || 'draft', level: producer?.level || '', can_take_orders: canTakeOrders(producer) },
  })
})

app.get('/projects/:id', (c) => {
  const user = getAuthUser(c)
  const row = loadProject(Number(c.req.param('id')))
  if (!row || (row.status === 'draft' && user.role !== 'admin')) return notFound(c, '项目不存在或已下架')
  const producer = loadProducer(user.id)
  const application = loadApplication(row.id, user.id)
  const joined = Boolean(application && application.status !== 'withdrawn')
  const awardedToMe = row.awardedUserId === user.id
  const check = eligibility(row, producer)
  const deliveries = awardedToMe ? projectDeliveries(row.id) : []
  return success(c, {
    project: presentProject(row, { detail: true, showFiles: joined || user.role === 'admin' }),
    eligible: check.ok,
    ineligible_reason: check.reason,
    producer: { status: producer?.status || 'draft', level: producer?.level || '' },
    application: application ? presentApplication(application) : null,
    awarded_to_me: awardedToMe,
    deliveries: deliveries.map(presentDelivery),
    progress: awardedToMe ? deliveryProgress(row, deliveries) : null,
    settlements: awardedToMe ? projectSettlements(row.id).filter((item) => item.userId === user.id).map(presentSettlement) : [],
  })
})

app.post('/projects/:id/apply', async (c) => {
  const user = getAuthUser(c)
  const row = loadProject(Number(c.req.param('id')))
  if (!row || row.status === 'draft') return notFound(c, '项目不存在或已下架')
  if (row.status !== 'open') return badRequest(c, '项目已停止报名')
  if (deadlinePassed(row.applyDeadline)) return badRequest(c, '报名已截止')
  const check = eligibility(row, loadProducer(user.id))
  if (!check.ok) return forbidden(c, check.reason)
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const pitch = String(body.pitch ?? '').trim()
  if (pitch.length > 1000) return badRequest(c, '报名说明不超过 1000 字')
  const existing = loadApplication(row.id, user.id)
  if (existing && existing.status !== 'withdrawn') return badRequest(c, '你已经报过名了')
  if (activeApplicantCount(row.id) >= row.maxApplicants) return badRequest(c, '报名名额已满')
  const ts = now()
  if (existing) {
    db.update(schema.orderApplications).set({
      status: 'applied', pitch, trialJson: '[]', trialNote: '', score: null, reviewNote: '',
      submittedAt: null, reviewedAt: null, updatedAt: ts,
    }).where(eq(schema.orderApplications.id, existing.id)).run()
  } else {
    db.insert(schema.orderApplications).values({
      projectId: row.id, userId: user.id, status: 'applied', pitch, trialJson: '[]', createdAt: ts, updatedAt: ts,
    }).run()
  }
  return success(c, presentApplication(loadApplication(row.id, user.id)!))
})

app.put('/projects/:id/trial', async (c) => {
  const user = getAuthUser(c)
  const row = loadProject(Number(c.req.param('id')))
  if (!row) return notFound(c, '项目不存在')
  const application = loadApplication(row.id, user.id)
  if (!application || !OPEN_APPLICATION_STATUSES.has(application.status)) return badRequest(c, '请先报名这个项目')
  if (row.status !== 'open') return badRequest(c, '项目已进入评审，试稿不能再改')
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let files: FileItem[]
  try {
    files = parseFiles(body.files, MAX_TRIAL_FILES, '试稿文件')
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '试稿文件不正确')
  }
  if (!files.some((item) => item.kind === 'video')) return badRequest(c, '试稿至少要有一条成片视频')
  const note = String(body.note ?? '').trim()
  if (note.length > 1000) return badRequest(c, '试稿说明不超过 1000 字')
  const ts = now()
  db.update(schema.orderApplications).set({
    status: 'submitted', trialJson: JSON.stringify(files), trialNote: note, submittedAt: ts, updatedAt: ts,
  }).where(eq(schema.orderApplications.id, application.id)).run()
  return success(c, presentApplication(loadApplication(row.id, user.id)!))
})

app.post('/projects/:id/withdraw', (c) => {
  const user = getAuthUser(c)
  const row = loadProject(Number(c.req.param('id')))
  if (!row) return notFound(c, '项目不存在')
  const application = loadApplication(row.id, user.id)
  if (!application || !OPEN_APPLICATION_STATUSES.has(application.status)) return badRequest(c, '当前状态不能撤回')
  db.update(schema.orderApplications).set({ status: 'withdrawn', updatedAt: now() })
    .where(eq(schema.orderApplications.id, application.id)).run()
  return success(c, { withdrawn: true })
})

app.put('/projects/:id/deliveries/:number', async (c) => {
  const user = getAuthUser(c)
  const row = loadProject(Number(c.req.param('id')))
  if (!row) return notFound(c, '项目不存在')
  if (row.awardedUserId !== user.id) return forbidden(c, '只有中标团队可以交付')
  if (row.status !== 'in_production') return badRequest(c, '项目不在制作期，不能交付')
  const number = Number(c.req.param('number'))
  if (!Number.isInteger(number) || number < 1 || number > row.totalEpisodes) return badRequest(c, '集数超出交付范围')
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let videoPath = ''
  try {
    videoPath = cleanPath(body.video_path)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '成片路径无效')
  }
  if (!videoPath || fileKind(videoPath) !== 'video') return badRequest(c, '请上传这一集的成片视频')
  const duration = Number(body.duration_sec || 0)
  const durationSec = Number.isFinite(duration) && duration > 0 && duration < 3600 ? Math.round(duration) : 0
  const note = String(body.note ?? '').trim().slice(0, 500)
  const [existing] = db.select().from(schema.orderDeliveries)
    .where(and(eq(schema.orderDeliveries.projectId, row.id), eq(schema.orderDeliveries.episodeNumber, number))).all()
  if (existing?.status === 'accepted') return badRequest(c, '这一集已验收通过，不能再替换')
  const ts = now()
  if (existing) {
    db.update(schema.orderDeliveries).set({
      videoPath, durationSec, note, status: 'submitted', rejectReason: '',
      revision: existing.revision + 1, submittedAt: ts, reviewedAt: null,
    }).where(eq(schema.orderDeliveries.id, existing.id)).run()
  } else {
    db.insert(schema.orderDeliveries).values({
      projectId: row.id, userId: user.id, episodeNumber: number, videoPath, durationSec, note,
      status: 'submitted', revision: 1, submittedAt: ts,
    }).run()
  }
  const [saved] = db.select().from(schema.orderDeliveries)
    .where(and(eq(schema.orderDeliveries.projectId, row.id), eq(schema.orderDeliveries.episodeNumber, number))).all()
  return success(c, presentDelivery(saved!))
})

app.get('/producer', (c) => {
  const user = getAuthUser(c)
  return success(c, presentProducer(loadProducer(user.id), user.id))
})

app.put('/producer', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  const existing = loadProducer(user.id)
  const teamName = String(body.team_name ?? '').trim()
  if (teamName.length > 40) return badRequest(c, '团队名不超过 40 个字')
  const contactName = String(body.contact_name ?? '').trim().slice(0, 40)
  const phone = String(body.phone ?? '').trim()
  if (phone && !/^[\d+\-\s]{6,20}$/.test(phone)) return badRequest(c, '手机号格式不正确')
  const wechat = String(body.wechat ?? '').trim().slice(0, 40)
  const teamSize = Number(body.team_size || 1)
  if (!Number.isInteger(teamSize) || teamSize < 1 || teamSize > 500) return badRequest(c, '团队人数需在 1 到 500 之间')
  const intro = String(body.intro ?? '').trim()
  if (intro.length > 2000) return badRequest(c, '团队介绍不超过 2000 字')
  const known = new Set<string>(SPECIALTIES)
  const specialties = (Array.isArray(body.specialties) ? body.specialties : [])
    .map((item) => String(item)).filter((item) => known.has(item))
  let portfolio: FileItem[]
  let trial: FileItem[]
  try {
    portfolio = parseFiles(body.portfolio, MAX_TRIAL_FILES, '作品集')
    trial = parseFiles(body.trial_files, MAX_TRIAL_FILES, '入驻试稿')
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '文件不正确')
  }
  const trialLocked = existing?.status === 'pending'
  const ts = now()
  const values = {
    teamName,
    contactName,
    phone,
    wechat,
    teamSize,
    intro,
    specialtiesJson: JSON.stringify(specialties),
    portfolioJson: JSON.stringify(portfolio),
    ...(trialLocked ? {} : { trialJson: JSON.stringify(trial) }),
    updatedAt: ts,
  }
  if (existing) {
    db.update(schema.orderProducers).set(values).where(eq(schema.orderProducers.userId, user.id)).run()
  } else {
    db.insert(schema.orderProducers).values({ userId: user.id, status: 'draft', createdAt: ts, trialJson: '[]', ...values }).run()
  }
  return success(c, presentProducer(loadProducer(user.id), user.id))
})

app.post('/producer/apply', (c) => {
  const user = getAuthUser(c)
  const row = loadProducer(user.id)
  if (!row) return badRequest(c, '请先填写并保存团队资料')
  if (row.status === 'pending') return badRequest(c, '评级申请已在处理中')
  if (row.status === 'suspended') return badRequest(c, '账号已暂停接单，请联系运营')
  if (!row.teamName) return badRequest(c, '请填写团队名')
  if (!row.contactName || (!row.phone && !row.wechat)) return badRequest(c, '请填写联系人和手机或微信')
  const trial = parseJson<FileItem[]>(row.trialJson, [])
  if (!trial.some((item) => item.kind === 'video')) return badRequest(c, '入驻试稿至少要有一条成片视频')
  const ts = now()
  db.update(schema.orderProducers).set({ status: 'pending', appliedAt: ts, updatedAt: ts })
    .where(eq(schema.orderProducers.userId, user.id)).run()
  return success(c, presentProducer(loadProducer(user.id), user.id))
})

app.get('/mine', (c) => {
  const user = getAuthUser(c)
  const applications = db.select().from(schema.orderApplications)
    .where(eq(schema.orderApplications.userId, user.id))
    .orderBy(desc(schema.orderApplications.id))
    .all()
  const projectIds = [...new Set(applications.map((row) => row.projectId))]
  const projects = projectIds.length
    ? db.select().from(schema.orderProjects).where(inArray(schema.orderProjects.id, projectIds)).all()
    : []
  const projectBy = new Map(projects.map((row) => [row.id, row]))
  const settlements = db.select().from(schema.orderSettlements)
    .where(eq(schema.orderSettlements.userId, user.id))
    .orderBy(desc(schema.orderSettlements.id))
    .all()
  const titleBy = new Map(projects.map((row) => [row.id, row.title]))
  return success(c, {
    producer: presentProducer(loadProducer(user.id), user.id),
    items: applications.map((row) => {
      const project = projectBy.get(row.projectId)
      const awarded = project?.awardedUserId === user.id
      return {
        application: presentApplication(row),
        project: project ? presentProject(project) : null,
        progress: project && awarded ? deliveryProgress(project) : null,
      }
    }).filter((item) => item.project),
    settlements: settlements.map((row) => ({ ...presentSettlement(row), project_title: titleBy.get(row.projectId) || '' })),
    earned_cents: settlements.filter((row) => row.status === 'confirmed').reduce((sum, row) => sum + row.amountCents, 0),
  })
})

app.post('/media', async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.parseBody()
  const file = body.file
  const kind = String(body.kind || '')
  if (!(file instanceof File)) return badRequest(c, '请选择文件')
  if (!['trial', 'portfolio', 'delivery', 'attachment'].includes(kind)) return badRequest(c, '上传类型不正确')
  if (kind === 'attachment' && user.role !== 'admin') return forbidden(c, '只有运营可以上传项目资料')
  const type = fileKind(file.name)
  if (kind === 'delivery' && type !== 'video') return badRequest(c, '交付成片仅支持 MP4 / MOV / WebM / M4V')
  if ((kind === 'trial' || kind === 'portfolio') && type === 'file') return badRequest(c, '试稿和作品集仅支持视频或图片')
  if (kind === 'attachment' && type === 'file' && !DOC_EXT.some((ext) => file.name.toLowerCase().endsWith(ext))) {
    return badRequest(c, '项目资料支持 PDF、Word、TXT、Markdown、Excel、ZIP、图片和视频')
  }
  if (type === 'video' && file.size > VIDEO_MAX_BYTES) return badRequest(c, '视频不超过 500MB')
  if (type !== 'video' && file.size > IMAGE_MAX_BYTES * 5) return badRequest(c, '文件不超过 50MB')
  if (type === 'image' && file.size > IMAGE_MAX_BYTES) return badRequest(c, '图片不超过 10MB')
  const path = await saveUploadedFile(await file.arrayBuffer(), 'order-hall', file.name)
  return success(c, { path, url: mediaUrl(path), name: file.name, kind: type })
})

// ---------- 运营后台 ----------

app.get('/admin/overview', requireAdmin, (c) => {
  const producers = db.select().from(schema.orderProducers).all()
  const applications = db.select().from(schema.orderApplications).all()
  const deliveries = db.select().from(schema.orderDeliveries).all()
  const projects = db.select().from(schema.orderProjects).all()
  return success(c, {
    pending_producers: producers.filter((row) => row.status === 'pending').length,
    rated_producers: producers.filter((row) => row.level).length,
    submitted_trials: applications.filter((row) => row.status === 'submitted').length,
    pending_deliveries: deliveries.filter((row) => row.status === 'submitted').length,
    open_projects: projects.filter((row) => row.status === 'open').length,
    in_production: projects.filter((row) => row.status === 'in_production').length,
  })
})

app.get('/admin/projects', requireAdmin, (c) => {
  const rows = db.select().from(schema.orderProjects).orderBy(desc(schema.orderProjects.id)).all()
  const nameOf = userNames()
  const applications = db.select().from(schema.orderApplications).all()
  const deliveries = db.select().from(schema.orderDeliveries).all()
  return success(c, {
    items: rows.map((row) => {
      const apps = applications.filter((item) => item.projectId === row.id)
      const dels = deliveries.filter((item) => item.projectId === row.id)
      return {
        ...presentProject(row),
        awarded_name: nameOf(row.awardedUserId),
        submitted_trials: apps.filter((item) => item.status === 'submitted').length,
        pending_deliveries: dels.filter((item) => item.status === 'submitted').length,
        accepted_deliveries: dels.filter((item) => item.status === 'accepted').length,
      }
    }),
  })
})

app.get('/admin/projects/:id', requireAdmin, (c) => {
  const row = loadProject(Number(c.req.param('id')))
  if (!row) return notFound(c, '项目不存在')
  const nameOf = userNames()
  const producers = db.select().from(schema.orderProducers).all()
  const producerBy = new Map(producers.map((item) => [item.userId, item]))
  const deliveries = projectDeliveries(row.id)
  return success(c, {
    project: {
      ...presentProject(row, { detail: true, showFiles: true }),
      attachments_raw: parseJson<FileItem[]>(row.attachmentsJson, []),
    },
    applications: projectApplications(row.id).map((item) => ({
      ...presentApplication(item),
      producer_name: nameOf(item.userId),
      producer_level: producerBy.get(item.userId)?.level || '',
    })),
    awarded_name: nameOf(row.awardedUserId),
    deliveries: deliveries.map(presentDelivery),
    progress: deliveryProgress(row, deliveries),
    settlements: projectSettlements(row.id).map(presentSettlement),
  })
})

app.post('/admin/projects', requireAdmin, async (c) => {
  const user = getAuthUser(c)
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let input: ReturnType<typeof parseProjectInput>
  try {
    input = parseProjectInput(body)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '内容不正确')
  }
  const ts = now()
  const publish = Boolean(body.publish)
  const inserted = db.insert(schema.orderProjects).values({
    ...input,
    status: publish ? 'open' : 'draft',
    publishedAt: publish ? ts : null,
    createdBy: user.id,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return success(c, presentProject(loadProject(Number(inserted.lastInsertRowid))!, { detail: true, showFiles: true }))
})

app.put('/admin/projects/:id', requireAdmin, async (c) => {
  const row = loadProject(Number(c.req.param('id')))
  if (!row) return notFound(c, '项目不存在')
  if (!['draft', 'open', 'reviewing'].includes(row.status)) return badRequest(c, '项目已开始制作，基本信息和价格不能再改')
  const body = await c.req.json().catch(() => null) as Record<string, unknown> | null
  if (!body) return badRequest(c, '请求无效')
  let input: ReturnType<typeof parseProjectInput>
  try {
    input = parseProjectInput(body)
  } catch (err) {
    return badRequest(c, err instanceof Error ? err.message : '内容不正确')
  }
  if (row.status !== 'draft' && input.maxApplicants < activeApplicantCount(row.id)) {
    return badRequest(c, '报名名额不能少于已报名人数')
  }
  db.update(schema.orderProjects).set({ ...input, updatedAt: now() }).where(eq(schema.orderProjects.id, row.id)).run()
  return success(c, presentProject(loadProject(row.id)!, { detail: true, showFiles: true }))
})

app.patch('/admin/projects/:id/status', requireAdmin, async (c) => {
  const row = loadProject(Number(c.req.param('id')))
  if (!row) return notFound(c, '项目不存在')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || '')
  const allowed: Record<string, string[]> = {
    open: ['draft', 'reviewing'],
    reviewing: ['open'],
    closed: ['draft', 'open', 'reviewing', 'in_production', 'completed'],
  }
  if (!allowed[status]) return badRequest(c, '状态不正确')
  if (!allowed[status]!.includes(row.status)) return badRequest(c, '当前状态不能这样切换')
  const ts = now()
  db.update(schema.orderProjects).set({
    status,
    publishedAt: status === 'open' && !row.publishedAt ? ts : row.publishedAt,
    updatedAt: ts,
  }).where(eq(schema.orderProjects.id, row.id)).run()
  if (status === 'closed') {
    for (const item of projectApplications(row.id)) {
      if (OPEN_APPLICATION_STATUSES.has(item.status)) {
        db.update(schema.orderApplications).set({ status: 'not_selected', reviewNote: item.reviewNote || '项目已关闭', updatedAt: ts })
          .where(eq(schema.orderApplications.id, item.id)).run()
      }
    }
  }
  return success(c, presentProject(loadProject(row.id)!))
})

app.patch('/admin/applications/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.orderApplications).where(eq(schema.orderApplications.id, id)).all()
  if (!row) return notFound(c, '报名不存在')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const rawScore = body.score
  let score: number | null = row.score
  if (rawScore !== undefined) {
    if (rawScore === null || rawScore === '') score = null
    else {
      const value = Number(rawScore)
      if (!Number.isInteger(value) || value < 0 || value > 100) return badRequest(c, '试稿评分需为 0–100 的整数')
      score = value
    }
  }
  const reviewNote = String(body.review_note ?? row.reviewNote ?? '').trim().slice(0, 1000)
  const reject = body.action === 'reject'
  if (reject && !OPEN_APPLICATION_STATUSES.has(row.status)) return badRequest(c, '当前状态不能淘汰')
  if (reject && !reviewNote) return badRequest(c, '淘汰时请写明原因，团队会看到')
  const ts = now()
  db.update(schema.orderApplications).set({
    score,
    reviewNote,
    reviewedAt: ts,
    updatedAt: ts,
    ...(reject ? { status: 'not_selected' } : {}),
  }).where(eq(schema.orderApplications.id, id)).run()
  const [saved] = db.select().from(schema.orderApplications).where(eq(schema.orderApplications.id, id)).all()
  return success(c, presentApplication(saved!))
})

app.post('/admin/applications/:id/award', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.orderApplications).where(eq(schema.orderApplications.id, id)).all()
  if (!row) return notFound(c, '报名不存在')
  const project = loadProject(row.projectId)
  if (!project) return notFound(c, '项目不存在')
  if (!['open', 'reviewing'].includes(project.status)) return badRequest(c, '项目已定标或已关闭')
  if (row.status !== 'submitted') return badRequest(c, '只有已交试稿的团队可以中标')
  const producer = loadProducer(row.userId)
  if (!canTakeOrders(producer)) return badRequest(c, '该团队当前不能接单（评级失效或已暂停）')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const note = String(body.review_note ?? row.reviewNote ?? '').trim().slice(0, 1000)
  const ts = now()
  db.update(schema.orderApplications).set({ status: 'awarded', reviewNote: note, reviewedAt: ts, updatedAt: ts })
    .where(eq(schema.orderApplications.id, row.id)).run()
  for (const other of projectApplications(project.id)) {
    if (other.id !== row.id && OPEN_APPLICATION_STATUSES.has(other.status)) {
      db.update(schema.orderApplications).set({
        status: 'not_selected', reviewNote: other.reviewNote || '本项目已选定其他团队，感谢试稿', updatedAt: ts,
      }).where(eq(schema.orderApplications.id, other.id)).run()
    }
  }
  db.update(schema.orderProjects).set({
    status: 'in_production',
    awardedUserId: row.userId,
    awardedAt: ts,
    dueAt: addDays(ts, project.cycleDays),
    updatedAt: ts,
  }).where(eq(schema.orderProjects.id, project.id)).run()
  return success(c, presentProject(loadProject(project.id)!))
})

app.patch('/admin/deliveries/:id', requireAdmin, async (c) => {
  const user = getAuthUser(c)
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.orderDeliveries).where(eq(schema.orderDeliveries.id, id)).all()
  if (!row) return notFound(c, '交付不存在')
  if (row.status !== 'submitted') return badRequest(c, '这一集已经验收过了')
  const project = loadProject(row.projectId)
  if (!project || project.status !== 'in_production') return badRequest(c, '项目不在制作期')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || '')
  if (status !== 'accepted' && status !== 'rejected') return badRequest(c, '请选择通过或返修')
  const rejectReason = String(body.reject_reason ?? '').trim().slice(0, 500)
  if (status === 'rejected' && !rejectReason) return badRequest(c, '返修时请写明要改什么')
  const ts = now()
  db.update(schema.orderDeliveries).set({
    status, rejectReason: status === 'rejected' ? rejectReason : '', reviewedAt: ts,
  }).where(eq(schema.orderDeliveries.id, row.id)).run()
  if (status === 'accepted') {
    if (project.mode === 'per_episode') {
      insertSettlement({
        projectId: project.id,
        userId: row.userId,
        kind: 'per_episode',
        episodeNumber: row.episodeNumber,
        baseCents: 0,
        amountCents: project.unitPriceCents,
        note: `第${row.episodeNumber}集验收通过`,
        createdBy: user.id,
      })
    }
    completeIfAllAccepted(project, user.id)
  }
  const [saved] = db.select().from(schema.orderDeliveries).where(eq(schema.orderDeliveries.id, row.id)).all()
  return success(c, presentDelivery(saved!))
})

app.post('/admin/projects/:id/settlements', requireAdmin, async (c) => {
  const user = getAuthUser(c)
  const project = loadProject(Number(c.req.param('id')))
  if (!project) return notFound(c, '项目不存在')
  if (!project.awardedUserId) return badRequest(c, '项目还没有中标团队')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const kind = String(body.kind || '')
  const note = String(body.note ?? '').trim().slice(0, 200)
  if (kind === 'share') {
    if (project.mode !== 'share') return badRequest(c, '只有分成项目可以录入分成')
    const month = String(body.month || '')
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return badRequest(c, '月份格式应为 YYYY-MM')
    const base = yuanToCents(body.base_yuan)
    if (base == null) return badRequest(c, project.shareBasis === 'profit' ? '请填写当月项目利润' : '请填写当月项目流水')
    const amount = Math.round(base * project.shareBps / 10000)
    insertSettlement({
      projectId: project.id, userId: project.awardedUserId, kind, month, baseCents: base, amountCents: amount,
      note, createdBy: user.id,
    })
    return success(c, { amount_cents: amount, base_cents: base })
  }
  if (kind === 'bonus' || kind === 'deduction') {
    const cents = yuanToCents(body.amount_yuan)
    if (cents == null) return badRequest(c, '请填写金额')
    if (!note) return badRequest(c, kind === 'bonus' ? '请写明奖励原因' : '请写明扣款原因')
    const amount = kind === 'bonus' ? cents : -cents
    insertSettlement({
      projectId: project.id, userId: project.awardedUserId, kind, baseCents: 0, amountCents: amount,
      note, createdBy: user.id,
    })
    return success(c, { amount_cents: amount })
  }
  return badRequest(c, '结算类型不正确')
})

app.delete('/admin/settlements/:id', requireAdmin, (c) => {
  const id = Number(c.req.param('id'))
  const [row] = db.select().from(schema.orderSettlements).where(eq(schema.orderSettlements.id, id)).all()
  if (!row) return notFound(c, '结算记录不存在')
  db.update(schema.orderSettlements).set({ status: 'void' }).where(eq(schema.orderSettlements.id, id)).run()
  return success(c, { voided: true })
})

app.get('/admin/producers', requireAdmin, (c) => {
  const status = String(c.req.query('status') || '')
  let rows = db.select().from(schema.orderProducers).orderBy(desc(schema.orderProducers.updatedAt)).all()
  if (status) rows = rows.filter((row) => row.status === status)
  const users = db.select().from(schema.users).all()
  const userBy = new Map(users.map((item) => [item.id, item]))
  const projects = db.select().from(schema.orderProjects).all()
  return success(c, {
    items: rows.map((row) => {
      const owner = userBy.get(row.userId)
      const won = projects.filter((item) => item.awardedUserId === row.userId)
      return {
        ...presentProducer(row, row.userId),
        username: owner?.username || '',
        display_name: owner?.displayName || '',
        awarded_count: won.length,
        completed_count: won.filter((item) => item.status === 'completed').length,
      }
    }),
  })
})

app.patch('/admin/producers/:userId', requireAdmin, async (c) => {
  const userId = Number(c.req.param('userId'))
  const row = loadProducer(userId)
  if (!row) return notFound(c, '承制方不存在')
  const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
  const status = String(body.status || '')
  if (!['rated', 'rejected', 'suspended'].includes(status)) return badRequest(c, '请选择评级通过、不通过或暂停接单')
  const level = String(body.level ?? row.level ?? '')
  if (status === 'rated' && !KNOWN.level.has(level)) return badRequest(c, '评级通过时请选择等级')
  const reviewNote = String(body.review_note ?? '').trim().slice(0, 1000)
  if (status !== 'rated' && !reviewNote) return badRequest(c, '请写明原因，团队会看到')
  const ts = now()
  db.update(schema.orderProducers).set({
    status,
    level: status === 'rated' ? level : row.level,
    reviewNote,
    ratedAt: status === 'rated' ? ts : row.ratedAt,
    updatedAt: ts,
  }).where(eq(schema.orderProducers.userId, userId)).run()
  return success(c, presentProducer(loadProducer(userId), userId))
})

export default app
