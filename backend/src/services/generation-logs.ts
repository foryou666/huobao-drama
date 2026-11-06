/**
 * 统一生成日志：生图 / 生视频状态、失败原因、积分扣除与退款
 * 复用 image_generations / video_generations / credit_transactions，不新建表
 *
 * 性能：禁止全表扫 credit_transactions / activity_logs；仅按本页候选 id 定点查询。
 */
import { db, schema } from '../db/index.js'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { toSnakeCase } from '../utils/transform.js'
import { sanitizeUserFacingProviderError } from '../utils/provider-error-sanitize.js'
import type { AuditScope } from './team-audit.js'

export type GenerationLogKind = 'image' | 'video'

export interface GenerationLogsQuery {
  scope: AuditScope
  kind?: GenerationLogKind | 'all'
  status?: string
  keyword?: string
  limit?: number
  offset?: number
}

interface CreditInfo {
  chargeId: number | null
  chargeAmount: number
  chargeAction: string | null
  refunded: boolean
  refundAmount: number
  refundReason: string | null
}

const IMAGE_GENERATE_ACTIONS = ['image.generate', 'image.generate.canvas'] as const
const VIDEO_GENERATE_ACTIONS = ['video.generate', 'video.generate.canvas'] as const

function uniqueIds(ids: Array<number | null | undefined>) {
  return [...new Set(ids.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0))]
}

/** 仅加载本页涉及的扣费流水，以及对应的退款行（扫最近退款窗口，避免全表） */
function buildCreditMapsForChargeIds(chargeIds: Array<number | null | undefined>) {
  const byId = new Map<number, typeof schema.creditTransactions.$inferSelect>()
  const refundByChargeId = new Map<number, typeof schema.creditTransactions.$inferSelect>()
  const uniq = uniqueIds(chargeIds)
  if (!uniq.length) return { byId, refundByChargeId }

  for (const tx of db.select().from(schema.creditTransactions)
    .where(inArray(schema.creditTransactions.id, uniq))
    .all()) {
    byId.set(tx.id, tx)
  }

  // 退款量通常远小于全量流水；只扫最近一批 refund，再按 charge_tx_id 命中
  const recentRefunds = db.select().from(schema.creditTransactions)
    .where(eq(schema.creditTransactions.type, 'refund'))
    .orderBy(desc(schema.creditTransactions.createdAt))
    .limit(3000)
    .all()
  const wanted = new Set(uniq)
  for (const tx of recentRefunds) {
    if (!tx.metadata) continue
    try {
      const meta = JSON.parse(tx.metadata)
      const chargeId = Number(meta.charge_tx_id)
      if (!wanted.has(chargeId) || refundByChargeId.has(chargeId)) continue
      refundByChargeId.set(chargeId, tx)
    } catch { /* ignore */ }
  }
  return { byId, refundByChargeId }
}

function resolveCreditInfo(
  chargeTxId: number | null | undefined,
  maps: ReturnType<typeof buildCreditMapsForChargeIds>,
): CreditInfo {
  if (!chargeTxId) {
    return {
      chargeId: null,
      chargeAmount: 0,
      chargeAction: null,
      refunded: false,
      refundAmount: 0,
      refundReason: null,
    }
  }
  const charge = maps.byId.get(chargeTxId)
  const refund = maps.refundByChargeId.get(chargeTxId)
  let refundReason: string | null = null
  if (refund?.metadata) {
    try {
      refundReason = String(JSON.parse(refund.metadata).reason || '') || null
    } catch { /* ignore */ }
  }
  return {
    chargeId: chargeTxId,
    chargeAmount: charge ? Math.abs(Number(charge.amount) || 0) : 0,
    chargeAction: charge?.action || null,
    refunded: !!refund,
    refundAmount: refund ? Math.abs(Number(refund.amount) || 0) : 0,
    refundReason,
  }
}

/** 仅从最近活动日志里解析指定 generation id 的归属 / client_source */
function buildActivityMetaForIds(opts: {
  imageIds: number[]
  videoIds: number[]
}) {
  const imageOwner = new Map<number, number>()
  const imageSource = new Map<number, string>()
  const videoSource = new Map<number, string>()
  const wantImage = new Set(opts.imageIds)
  const wantVideo = new Set(opts.videoIds)
  if (!wantImage.size && !wantVideo.size) {
    return { imageOwner, imageSource, videoSource }
  }

  const actions = [
    ...(wantImage.size ? IMAGE_GENERATE_ACTIONS : []),
    ...(wantVideo.size ? VIDEO_GENERATE_ACTIONS : []),
  ]
  if (!actions.length) return { imageOwner, imageSource, videoSource }

  // 活动日志按时间倒序取窗口，足够覆盖本页候选生成任务
  const logs = db.select().from(schema.activityLogs)
    .where(inArray(schema.activityLogs.action, [...actions]))
    .orderBy(desc(schema.activityLogs.createdAt))
    .limit(4000)
    .all()

  for (const log of logs) {
    if (!log.metadata) continue
    const isVideo = String(log.action || '').startsWith('video.')
    try {
      const meta = JSON.parse(log.metadata)
      const source = String(meta.client_source || '').trim()
        || (String(log.action || '').endsWith('.canvas') ? 'infinite_canvas' : '')
      const ids = Array.isArray(meta.generation_ids) ? meta.generation_ids : [meta.generation_id]
      for (const raw of ids) {
        const genId = Number(raw)
        if (!Number.isFinite(genId) || genId <= 0) continue
        if (isVideo) {
          if (!wantVideo.has(genId)) continue
          if (source && !videoSource.has(genId)) videoSource.set(genId, source)
        } else {
          if (!wantImage.has(genId)) continue
          if (!imageOwner.has(genId)) imageOwner.set(genId, log.userId)
          if (source && !imageSource.has(genId)) imageSource.set(genId, source)
        }
      }
    } catch { /* ignore */ }
  }
  return { imageOwner, imageSource, videoSource }
}

function buildUserMap(ids: number[]) {
  const uniq = uniqueIds(ids)
  if (!uniq.length) return new Map<number, typeof schema.users.$inferSelect>()
  return new Map(
    db.select().from(schema.users).where(inArray(schema.users.id, uniq)).all()
      .map((u) => [u.id, u]),
  )
}

function buildDramaMap(ids: number[]) {
  const uniq = uniqueIds(ids)
  if (!uniq.length) return new Map<number, string>()
  return new Map(
    db.select().from(schema.dramas).where(inArray(schema.dramas.id, uniq)).all()
      .filter((d) => !d.deletedAt)
      .map((d) => [d.id, d.title || `项目#${d.id}`]),
  )
}

function truncatePrompt(prompt?: string | null, max = 120) {
  const text = String(prompt || '').replace(/\s+/g, ' ').trim()
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function matchStatus(status: string | null | undefined, filter?: string) {
  if (!filter || filter === 'all') return true
  const s = String(status || '')
  if (filter === 'processing') return s === 'processing' || s === 'pending'
  return s === filter
}

function matchKeyword(row: {
  prompt?: string | null
  errorMsg?: string | null
  model?: string | null
  provider?: string | null
}, keyword?: string) {
  const kw = String(keyword || '').trim().toLowerCase()
  if (!kw) return true
  const hay = [row.prompt, row.errorMsg, row.model, row.provider]
    .map((v) => String(v || '').toLowerCase())
    .join('\n')
  return hay.includes(kw)
}

export function listGenerationLogs(query: GenerationLogsQuery) {
  const limit = Math.min(Math.max(Number(query.limit || 50), 1), 100)
  const offset = Math.max(Number(query.offset || 0), 0)
  const kind = (query.kind || 'all') as GenerationLogKind | 'all'
  const scopeUserIds = query.scope.userIds

  // 团队/指定用户筛选时放大窗口，避免「全站最新 N 条」里筛不到成员
  const scoped = Array.isArray(scopeUserIds)
  const fetchWindow = scoped
    ? Math.min(2500, Math.max(400, (offset + limit) * 8))
    : Math.min(600, Math.max(150, (offset + limit) * 3))

  type RawItem = {
    kind: GenerationLogKind
    id: number
    status: string | null
    provider: string | null
    model: string | null
    prompt: string | null
    errorMsg: string | null
    dramaId: number | null
    creditTransactionId: number | null
    ownerUserId: number | null
    createdAt: string
    completedAt: string | null
    clientSource: string | null
    imageType: string | null
  }

  const candidates: Array<Omit<RawItem, 'ownerUserId' | 'clientSource'> & {
    ownerUserId: number | null
    clientSourceHint: string | null
  }> = []

  if (kind === 'all' || kind === 'image') {
    const images = db.select().from(schema.imageGenerations)
      .orderBy(desc(schema.imageGenerations.createdAt))
      .limit(fetchWindow)
      .all()
    for (const row of images) {
      if (!matchStatus(row.status, query.status)) continue
      if (!matchKeyword(row, query.keyword)) continue
      candidates.push({
        kind: 'image',
        id: row.id,
        status: row.status,
        provider: row.provider,
        model: row.model,
        prompt: row.prompt,
        errorMsg: row.errorMsg,
        dramaId: row.dramaId,
        creditTransactionId: row.creditTransactionId,
        ownerUserId: null,
        createdAt: row.createdAt,
        completedAt: row.completedAt,
        clientSourceHint: row.imageType === 'infinite_canvas' ? 'infinite_canvas' : null,
        imageType: row.imageType || null,
      })
    }
  }

  if (kind === 'all' || kind === 'video') {
    // 视频表有 user_id：团队/用户范围可先在 SQL 收窄
    const videos = (scoped && scopeUserIds!.length
      ? db.select().from(schema.videoGenerations)
        .where(and(
          inArray(schema.videoGenerations.userId, scopeUserIds!),
          isNull(schema.videoGenerations.deletedAt),
        ))
        .orderBy(desc(schema.videoGenerations.createdAt))
        .limit(fetchWindow)
        .all()
      : db.select().from(schema.videoGenerations)
        .orderBy(desc(schema.videoGenerations.createdAt))
        .limit(fetchWindow)
        .all()
        .filter((row) => !row.deletedAt)
    )
    for (const row of videos) {
      if (!matchStatus(row.status, query.status)) continue
      if (!matchKeyword(row, query.keyword)) continue
      candidates.push({
        kind: 'video',
        id: row.id,
        status: row.status,
        provider: row.provider,
        model: row.model,
        prompt: row.prompt,
        errorMsg: row.errorMsg,
        dramaId: row.dramaId,
        creditTransactionId: row.creditTransactionId,
        ownerUserId: row.userId ?? null,
        createdAt: row.createdAt,
        completedAt: row.completedAt,
        clientSourceHint: null,
        imageType: null,
      })
    }
  }

  // 先按扣费流水解析归属（仅查候选涉及的 tx）
  const creditMaps = buildCreditMapsForChargeIds(candidates.map((r) => r.creditTransactionId))
  for (const row of candidates) {
    if (!row.ownerUserId && row.creditTransactionId) {
      row.ownerUserId = creditMaps.byId.get(row.creditTransactionId)?.userId ?? null
    }
  }

  const needImageOwner = candidates
    .filter((r) => r.kind === 'image' && !r.ownerUserId)
    .map((r) => r.id)
  const needImageSource = candidates
    .filter((r) => r.kind === 'image' && !r.clientSourceHint)
    .map((r) => r.id)
  const needVideoSource = candidates
    .filter((r) => r.kind === 'video')
    .map((r) => r.id)

  const activityMeta = buildActivityMetaForIds({
    imageIds: uniqueIds([...needImageOwner, ...needImageSource]),
    videoIds: uniqueIds(needVideoSource),
  })

  const raw: RawItem[] = []
  for (const row of candidates) {
    let ownerUserId = row.ownerUserId
    if (!ownerUserId && row.kind === 'image') {
      ownerUserId = activityMeta.imageOwner.get(row.id) ?? null
    }
    if (scoped) {
      if (!scopeUserIds!.length) continue
      if (!ownerUserId || !scopeUserIds!.includes(ownerUserId)) continue
    }
    const clientSource = row.clientSourceHint
      || (row.kind === 'image'
        ? (activityMeta.imageSource.get(row.id) || null)
        : (activityMeta.videoSource.get(row.id) || null))
    raw.push({
      kind: row.kind,
      id: row.id,
      status: row.status,
      provider: row.provider,
      model: row.model,
      prompt: row.prompt,
      errorMsg: row.errorMsg,
      dramaId: row.dramaId,
      creditTransactionId: row.creditTransactionId,
      ownerUserId,
      createdAt: row.createdAt,
      completedAt: row.completedAt,
      clientSource,
      imageType: row.imageType,
    })
  }

  raw.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))

  const stats = {
    total: raw.length,
    completed: raw.filter((r) => r.status === 'completed').length,
    processing: raw.filter((r) => r.status === 'processing' || r.status === 'pending').length,
    failed: raw.filter((r) => r.status === 'failed').length,
    images: raw.filter((r) => r.kind === 'image').length,
    videos: raw.filter((r) => r.kind === 'video').length,
  }

  const page = raw.slice(offset, offset + limit)
  const userMap = buildUserMap(page.map((r) => r.ownerUserId || 0))
  const dramaMap = buildDramaMap(page.map((r) => r.dramaId || 0))

  const items = page.map((row) => {
    const credit = resolveCreditInfo(row.creditTransactionId, creditMaps)
    const owner = row.ownerUserId ? userMap.get(row.ownerUserId) : null
    const status = String(row.status || 'pending')
    const clientSource = row.clientSource || null
    const sourceLabel = clientSource === 'infinite_canvas' ? '无限画布' : null
    return toSnakeCase({
      kind: row.kind,
      id: row.id,
      status,
      provider: row.provider,
      model: row.model,
      prompt: truncatePrompt(row.prompt),
      errorMsg: row.errorMsg
        ? sanitizeUserFacingProviderError(row.errorMsg)
        : null,
      dramaId: row.dramaId,
      dramaTitle: row.dramaId ? (dramaMap.get(row.dramaId) || null) : null,
      operatorId: row.ownerUserId,
      operatorName: owner?.displayName || owner?.username || null,
      username: owner?.username || null,
      createdAt: row.createdAt,
      completedAt: row.completedAt,
      creditTransactionId: credit.chargeId,
      creditCost: credit.chargeAmount,
      creditAction: credit.chargeAction,
      creditRefunded: credit.refunded,
      creditRefundAmount: credit.refundAmount,
      creditRefundReason: credit.refundReason,
      clientSource,
      sourceLabel,
      imageType: row.imageType,
      detailPath: clientSource === 'infinite_canvas'
        ? '/go-canvas.html'
        : (row.kind === 'image'
          ? `/images?focus=${row.id}`
          : `/videos?focus=${row.id}`),
    })
  })

  return {
    items,
    stats,
    pagination: {
      limit,
      offset,
      total: stats.total,
      has_more: offset + limit < stats.total,
    },
    scope: query.scope.mode,
    team_id: query.scope.teamId ?? null,
  }
}
