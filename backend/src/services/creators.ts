/**
 * 创作者入驻、案例库和选用分成。
 * 作品必须来自本站已完成的成片。进入案例库后，被其他用户选用才记收益。
 */
import { and, desc, eq } from 'drizzle-orm'
import { db, getAppMeta, schema, setAppMeta } from '../db/index.js'

export const CREATOR_AGREEMENT_VERSION = 'creator-auth-2026-12-08'
const SETTINGS_KEY = 'creator_program_settings_v1'

export const CREATOR_AGREEMENT = [
  '我确认提交的作品是使用本站生成的成片，我有权授权本站展示和使用。',
  '作品一经选用进入案例库，其他用户可以把它当作样片或参考来制作自己的片子。',
  '其他用户选用并完成付费后，我按平台当时公布的比例获得收益。体验券抵扣后的实付金额为 0 时，本次选用不产生收益。',
  '我提交的身份信息只用于入驻核验和收益打款，不公开展示完整证件号。',
  '如作品涉及他人肖像、商标或音乐，我已自行取得授权。因授权问题产生的责任由我承担。',
].join('\n')

export interface CreatorProgramSettings {
  share_percent: number
}

const DEFAULT_SETTINGS: CreatorProgramSettings = { share_percent: 30 }

function now() {
  return new Date().toISOString()
}

export function getCreatorProgramSettings(): CreatorProgramSettings {
  const raw = getAppMeta(SETTINGS_KEY)
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const parsed = JSON.parse(raw) as { share_percent?: number }
    const share = Math.min(80, Math.max(0, Math.round(Number(parsed.share_percent) || DEFAULT_SETTINGS.share_percent)))
    return { share_percent: share }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveCreatorProgramSettings(raw: unknown): CreatorProgramSettings {
  const row = raw && typeof raw === 'object' ? raw as { share_percent?: number } : {}
  const next = {
    share_percent: Math.min(80, Math.max(0, Math.round(Number(row.share_percent) || DEFAULT_SETTINGS.share_percent))),
  }
  setAppMeta(SETTINGS_KEY, JSON.stringify(next))
  return next
}

function maskId(value: string) {
  const text = String(value || '')
  if (text.length < 8) return '已填写'
  return `${text.slice(0, 3)}***********${text.slice(-2)}`
}

function publicMediaUrl(raw: string) {
  const value = String(raw || '').trim().replace(/\\/g, '/')
  if (!value) return ''
  if (/^https?:/i.test(value)) return value
  if (value.startsWith('/')) return value
  const idx = value.indexOf('static/')
  if (idx >= 0) return `/${value.slice(idx)}`
  return value
}

function assertIdentity(input: {
  realName?: unknown
  idNumber?: unknown
  phone?: unknown
  payoutAccount?: unknown
  payoutName?: unknown
  agreed?: unknown
}) {
  const realName = String(input.realName || '').trim()
  const idNumber = String(input.idNumber || '').trim().toUpperCase()
  const phone = String(input.phone || '').trim()
  const payoutAccount = String(input.payoutAccount || '').trim()
  const payoutName = String(input.payoutName || '').trim()
  if (realName.length < 2 || realName.length > 32) throw new Error('请填写真实姓名')
  if (!/^\d{17}[\dX]$/.test(idNumber) && !/^\d{15}$/.test(idNumber)) throw new Error('请填写有效的身份证号')
  if (!/^1[3-9]\d{9}$/.test(phone)) throw new Error('请填写有效的手机号')
  if (payoutName.length < 2) throw new Error('请填写收款人姓名')
  if (payoutAccount.length < 4 || payoutAccount.length > 64) throw new Error('请填写收款账号')
  if (input.agreed !== true && input.agreed !== 'true' && input.agreed !== 1) throw new Error('请先阅读并同意创作者授权协议')
  return { realName, idNumber, phone, payoutAccount, payoutName }
}

export function creatorProgramMeta() {
  return {
    agreement_version: CREATOR_AGREEMENT_VERSION,
    agreement: CREATOR_AGREEMENT,
    share_percent: getCreatorProgramSettings().share_percent,
  }
}

export function getCreatorProfile(userId: number, opts?: { mask?: boolean }) {
  const [row] = db.select().from(schema.creatorProfiles).where(eq(schema.creatorProfiles.userId, userId)).all()
  if (!row) return null
  const mask = opts?.mask !== false
  return {
    user_id: row.userId,
    status: row.status,
    real_name: row.realName,
    id_number: mask ? maskId(row.idNumber) : row.idNumber,
    phone: row.phone,
    wechat: row.wechat || '',
    payout_account: row.payoutAccount,
    payout_name: row.payoutName,
    bio: row.bio || '',
    agreement_version: row.agreementVersion,
    agreement_accepted_at: row.agreementAcceptedAt,
    share_percent: getCreatorProgramSettings().share_percent,
    created_at: row.createdAt,
  }
}

export function joinCreator(userId: number, input: {
  realName?: unknown
  idNumber?: unknown
  phone?: unknown
  wechat?: unknown
  payoutAccount?: unknown
  payoutName?: unknown
  bio?: unknown
  agreed?: unknown
}) {
  const identity = assertIdentity(input)
  const existing = getCreatorProfile(userId, { mask: false })
  if (existing && existing.status === 'suspended') throw new Error('这个创作者账号已暂停，请联系管理员')
  const ts = now()
  const values = {
    status: 'active',
    realName: identity.realName,
    idNumber: identity.idNumber,
    phone: identity.phone,
    wechat: String(input.wechat || '').trim().slice(0, 40) || null,
    payoutAccount: identity.payoutAccount,
    payoutName: identity.payoutName,
    bio: String(input.bio || '').trim().slice(0, 200) || null,
    agreementVersion: CREATOR_AGREEMENT_VERSION,
    agreementAcceptedAt: ts,
    updatedAt: ts,
  }
  if (existing) {
    db.update(schema.creatorProfiles).set(values).where(eq(schema.creatorProfiles.userId, userId)).run()
  } else {
    db.insert(schema.creatorProfiles).values({ userId, ...values, createdAt: ts }).run()
  }
  return getCreatorProfile(userId)
}

function requireActiveCreator(userId: number) {
  const [row] = db.select().from(schema.creatorProfiles).where(eq(schema.creatorProfiles.userId, userId)).all()
  if (!row || row.status !== 'active') throw new Error('请先完成创作者入驻')
  return row
}

export function listCreatorSourceVideos(userId: number) {
  const videos = db.select().from(schema.videoGenerations)
    .where(and(eq(schema.videoGenerations.userId, userId), eq(schema.videoGenerations.status, 'completed')))
    .orderBy(desc(schema.videoGenerations.id))
    .limit(40)
    .all()
    .filter((row) => !row.deletedAt && (row.localPath || row.videoUrl))
    .map((row) => ({
      source_kind: 'generation',
      source_id: row.id,
      title: String(row.prompt || '本站成片').replace(/\s+/g, ' ').trim().slice(0, 28) || '本站成片',
      duration_sec: Math.max(1, Math.round(Number(row.duration) || 30)),
      public_url: publicMediaUrl(row.localPath || row.videoUrl || ''),
    }))
  const films = db.select().from(schema.weddingFilmOrders)
    .where(and(eq(schema.weddingFilmOrders.userId, userId), eq(schema.weddingFilmOrders.status, 'completed')))
    .orderBy(desc(schema.weddingFilmOrders.id))
    .limit(20)
    .all()
    .filter((row) => row.outputPath)
    .map((row) => ({
      source_kind: 'wedding',
      source_id: row.id,
      title: `${row.groomName}和${row.brideName}的婚礼片`,
      duration_sec: 30,
      public_url: publicMediaUrl(row.outputPath || ''),
    }))
  return [...videos, ...films]
}

function sourceMedia(userId: number, kind: string, sourceId: number) {
  if (kind === 'generation') {
    const [row] = db.select().from(schema.videoGenerations)
      .where(and(eq(schema.videoGenerations.id, sourceId), eq(schema.videoGenerations.userId, userId)))
      .all()
    if (!row || row.status !== 'completed' || row.deletedAt) throw new Error('只能提交本站已经完成的成片')
    const path = row.localPath || row.videoUrl
    if (!path) throw new Error('这条成片还没有可播放的文件')
    return {
      videoPath: path,
      publicUrl: publicMediaUrl(path),
      durationSec: Math.max(1, Math.round(Number(row.duration) || 30)),
    }
  }
  if (kind === 'wedding') {
    const [row] = db.select().from(schema.weddingFilmOrders)
      .where(and(eq(schema.weddingFilmOrders.id, sourceId), eq(schema.weddingFilmOrders.userId, userId)))
      .all()
    if (!row || row.status !== 'completed' || !row.outputPath) throw new Error('只能提交本站已经完成的成片')
    return {
      videoPath: row.outputPath,
      publicUrl: publicMediaUrl(row.outputPath),
      durationSec: 30,
    }
  }
  throw new Error('请选择一条本站成片')
}

function workPayload(row: typeof schema.creatorWorks.$inferSelect, name?: string) {
  return {
    id: row.id,
    user_id: row.userId,
    creator_name: name || '',
    title: row.title,
    public_url: row.publicUrl || publicMediaUrl(row.videoPath),
    duration_sec: row.durationSec,
    source_kind: row.sourceKind,
    source_id: row.sourceId,
    status: row.status,
    reject_reason: row.rejectReason,
    listed_at: row.listedAt,
    created_at: row.createdAt,
  }
}

export function listMyCreatorWorks(userId: number) {
  requireActiveCreator(userId)
  return db.select().from(schema.creatorWorks)
    .where(eq(schema.creatorWorks.userId, userId))
    .orderBy(desc(schema.creatorWorks.id))
    .all()
    .map((row) => workPayload(row))
}

export function submitCreatorWork(userId: number, input: { sourceKind?: unknown; sourceId?: unknown; title?: unknown }) {
  const profile = requireActiveCreator(userId)
  const kind = String(input.sourceKind || '')
  const sourceId = Number(input.sourceId)
  if (!Number.isFinite(sourceId) || sourceId <= 0) throw new Error('请选择一条本站成片')
  const media = sourceMedia(userId, kind, sourceId)
  const dup = db.select().from(schema.creatorWorks).where(and(
    eq(schema.creatorWorks.userId, userId),
    eq(schema.creatorWorks.sourceKind, kind),
    eq(schema.creatorWorks.sourceId, sourceId),
  )).all().find((row) => row.status !== 'rejected')
  if (dup) throw new Error('这条成片已经提交过了')
  const title = String(input.title || '').trim().slice(0, 40) || '未命名作品'
  const ts = now()
  const inserted = db.insert(schema.creatorWorks).values({
    userId,
    title,
    videoPath: media.videoPath,
    publicUrl: media.publicUrl,
    durationSec: media.durationSec,
    sourceKind: kind,
    sourceId,
    status: 'pending',
    rejectReason: null,
    listedAt: null,
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return { id: Number(inserted.lastInsertRowid), creator_name: profile.realName }
}

export function listCreatorWorksForAdmin(status?: string) {
  const rows = db.select().from(schema.creatorWorks).orderBy(desc(schema.creatorWorks.id)).limit(200).all()
  return rows.filter((row) => !status || row.status === status).map((row) => {
    const profile = getCreatorProfile(row.userId)
    return workPayload(row, profile?.real_name || '')
  })
}

export function reviewCreatorWork(id: number, action: 'list' | 'reject', reason?: string) {
  const [row] = db.select().from(schema.creatorWorks).where(eq(schema.creatorWorks.id, id)).all()
  if (!row) throw new Error('作品不存在')
  const ts = now()
  if (action === 'list') {
    db.update(schema.creatorWorks).set({
      status: 'listed',
      listedAt: ts,
      rejectReason: null,
      updatedAt: ts,
    }).where(eq(schema.creatorWorks.id, id)).run()
  } else {
    db.update(schema.creatorWorks).set({
      status: 'rejected',
      rejectReason: String(reason || '未选用').trim().slice(0, 80),
      updatedAt: ts,
    }).where(eq(schema.creatorWorks.id, id)).run()
  }
  const [next] = db.select().from(schema.creatorWorks).where(eq(schema.creatorWorks.id, id)).all()
  return next ? workPayload(next) : null
}

export function listListedCreatorWorks() {
  return db.select().from(schema.creatorWorks)
    .where(eq(schema.creatorWorks.status, 'listed'))
    .orderBy(desc(schema.creatorWorks.id))
    .limit(60)
    .all()
    .map((row) => {
      const profile = getCreatorProfile(row.userId)
      return {
        ...workPayload(row, profile?.real_name || '创作者'),
        video_path: row.videoPath,
      }
    })
}

export function getListedCreatorWork(id: number) {
  const [row] = db.select().from(schema.creatorWorks).where(eq(schema.creatorWorks.id, id)).all()
  if (!row || row.status !== 'listed') return null
  const profile = getCreatorProfile(row.userId)
  return { ...workPayload(row, profile?.real_name || '创作者'), video_path: row.videoPath, creator_user_id: row.userId }
}

export function recordCreatorUse(input: {
  workId: number
  buyerUserId: number
  orderKind: 'wedding' | 'enterprise'
  orderId: string
  paidYuan: number
}) {
  const work = getListedCreatorWork(input.workId)
  if (!work) return null
  if (work.creator_user_id === input.buyerUserId) return null
  const existing = db.select().from(schema.creatorRevenues).where(and(
    eq(schema.creatorRevenues.orderKind, input.orderKind),
    eq(schema.creatorRevenues.orderId, input.orderId),
  )).all()
  if (existing.length) return existing[0]
  const share = Math.floor(Math.max(0, input.paidYuan) * getCreatorProgramSettings().share_percent / 100)
  const ts = now()
  db.insert(schema.creatorRevenues).values({
    creatorUserId: work.creator_user_id,
    workId: input.workId,
    buyerUserId: input.buyerUserId,
    orderKind: input.orderKind,
    orderId: input.orderId,
    orderYuan: Math.max(0, Math.round(input.paidYuan)),
    shareYuan: share,
    status: 'accrued',
    createdAt: ts,
    updatedAt: ts,
  }).run()
  return { share_yuan: share }
}

export function voidCreatorRevenue(orderKind: string, orderId: string) {
  db.update(schema.creatorRevenues).set({ status: 'void', updatedAt: now() }).where(and(
    eq(schema.creatorRevenues.orderKind, orderKind),
    eq(schema.creatorRevenues.orderId, orderId),
    eq(schema.creatorRevenues.status, 'accrued'),
  )).run()
}

export function listCreatorRevenue(userId: number) {
  requireActiveCreator(userId)
  const rows = db.select().from(schema.creatorRevenues)
    .where(eq(schema.creatorRevenues.creatorUserId, userId))
    .orderBy(desc(schema.creatorRevenues.id))
    .limit(200)
    .all()
  const accrued = rows.filter((row) => row.status === 'accrued').reduce((sum, row) => sum + (row.shareYuan || 0), 0)
  const paid = rows.filter((row) => row.status === 'paid').reduce((sum, row) => sum + (row.shareYuan || 0), 0)
  return {
    accrued_yuan: accrued,
    paid_yuan: paid,
    share_percent: getCreatorProgramSettings().share_percent,
    items: rows.map((row) => ({
      id: row.id,
      work_id: row.workId,
      order_kind: row.orderKind === 'wedding' ? '婚礼微电影' : '企业微短剧',
      order_yuan: row.orderYuan,
      share_yuan: row.shareYuan,
      status: row.status,
      created_at: row.createdAt,
    })),
  }
}

export function listAllCreatorRevenues() {
  return db.select().from(schema.creatorRevenues).orderBy(desc(schema.creatorRevenues.id)).limit(100).all().map((row) => ({
    id: row.id,
    creator_user_id: row.creatorUserId,
    work_id: row.workId,
    order_kind: row.orderKind,
    order_yuan: row.orderYuan,
    share_yuan: row.shareYuan,
    status: row.status,
    created_at: row.createdAt,
  }))
}

export function markCreatorRevenuePaid(id: number) {
  db.update(schema.creatorRevenues).set({ status: 'paid', updatedAt: now() })
    .where(and(eq(schema.creatorRevenues.id, id), eq(schema.creatorRevenues.status, 'accrued')))
    .run()
}
